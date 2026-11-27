import { randomBytes } from "node:crypto";
import { and, count, eq, gt, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { Router, type IRouter, type Response } from "express";
import {
  AccessAppStatusBody,
  AccessAppStatusResponse,
  CheckAppRequestEligibilityBody,
  CheckAppRequestEligibilityResponse,
  CompleteBuildUploadBody,
  CreateAppRequestBody,
  CreateAppRequestResponse,
  GetCurrentAppStatusResponse,
  RegisterPlayStoreBuildRunBody,
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import {
  appRequestsTable,
  appSessionsTable,
  playStoreSigningVaultTable,
  requestPinGeneratorTable,
  requestPinRegistryTable,
  uploadTicketsTable,
} from "@workspace/db/schema";
import {
  APP_COOKIE_NAME,
  APP_SESSION_MS,
  getAppForRequest,
  readCookie,
} from "../lib/auth";
import { estimateQueueWaitMinutes } from "../lib/build-estimate";
import {
  getApkBuildEstimate,
  getApkWorkflowProgress,
  getWorkflowFailedSteps,
  publicUrl,
  requestPlayStoreWorkflowCancellation,
} from "../lib/builds";
import {
  APK_MIME,
  BUILD_UPLOAD_LIMIT,
  processApkBuildQueue,
} from "../lib/apk-build-queue";
import { finalizePlayStoreBuildCancellation } from "../lib/playstore-build-cancellation";
import { generateNextID } from "../lib/request-id";
import {
  REQUEST_PIN_PHASES,
  reserveUniqueRequestPin,
  type RequestPinPhase,
} from "../lib/request-pin-generation";
import {
  isAppDownloadUnlocked,
  isDownloadFeeRequired,
} from "../lib/download-access";
import { logger } from "../lib/logger";
import { persistSystemLog } from "../lib/system-logs";
import { failedAppDataExpiresAt } from "../lib/failed-app-retention";
import {
  allowRequest,
  clientAddress,
  getOrCreateRequestDeviceId,
  tokenDigest,
  verifyCaptcha,
  sessionCookieOptions,
} from "../lib/security";
import { incrementPublicMetric } from "../lib/public-metrics";
import {
  getAppRequestEligibility,
  getAppRequestLimitSettings,
  releaseAppRequestCooldown,
  reserveAppRequestCooldown,
} from "../lib/app-request-limit";
import {
  createObjectKey,
  createUploadUrl,
  deleteStoredObject,
  getStoredObjectSize,
  isValidObjectKey,
  readStoredObject,
  readStoredObjectBuffer,
  replaceStoredObject,
  storedObjectExists,
  verifyStoredObject,
  verifyStoredObjectSignature,
  type UploadMime,
} from "../lib/storage";
import {
  decryptSigningVaultBundle,
  encryptSigningVaultBundle,
  isSigningBundleZip,
  normalizeCertificateSha256,
  requestPinHash,
  signingVaultPinHash,
} from "../lib/play-store-signing-vault";
import {
  createUploadTicketWithCapacity,
  StorageCapacityError,
} from "../lib/storage-capacity";
import { countryCodeFromRequest, maskAppName } from "../lib/request-country";

const router: IRouter = Router();
const PLAY_STORE_SIGNING_SOURCE_LIMIT = 12 * 1024 * 1024;
const APP_LIFETIME_MS = 73 * 60 * 60 * 1000;
const APP_DOWNLOAD_RETENTION_MS = 2 * 60 * 60 * 1000;
const PLAY_STORE_PROFILE_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
const PLAY_STORE_PACKAGE_LIMIT = 350 * 1024 * 1024;
const PLAY_STORE_PACKAGE_MIME: UploadMime = "application/zip";
const EXPIRED_PIN_MESSAGE =
  "This PIN has expired. It can no longer access the app and will not be reassigned.";
const allowedLanguages = new Set([
  "en", "de", "fr", "es", "it", "nl", "pt", "pl", "tr", "ar", "ur", "ru", "zh", "ja", "ko",
]);

async function refreshAppRetentionAfterDownload(appRequestId: number): Promise<void> {
  const expiresAt = new Date(Date.now() + APP_DOWNLOAD_RETENTION_MS);
  const downloadedAt = new Date();
  let updated = false;
  await db.transaction(async (tx) => {
    const [app] = await tx
      .select({ id: appRequestsTable.id })
      .from(appRequestsTable)
      .where(
        and(
          eq(appRequestsTable.id, appRequestId),
          gt(appRequestsTable.expiresAt, new Date()),
        ),
      )
      .for("update")
      .limit(1);
    if (!app) return;
    updated = true;

    await tx
      .update(appRequestsTable)
      .set({
        expiresAt,
        lastSuccessfulDownloadAt: downloadedAt,
        successfulDownloadCount: sql`${appRequestsTable.successfulDownloadCount} + 1`,
      })
      .where(eq(appRequestsTable.id, appRequestId));
    const [request] = await tx
      .select({
        pin: appRequestsTable.pin,
        appName: appRequestsTable.appName,
        countryCode: appRequestsTable.countryCode,
      })
      .from(appRequestsTable)
      .where(eq(appRequestsTable.id, appRequestId))
      .limit(1);
    if (request) {
      await tx
        .insert(requestPinRegistryTable)
        .values({
          pinHash: requestPinHash(request.pin),
          countryCode: request.countryCode,
          buildState: "ready",
          downloadedAt,
          maskedAppName: maskAppName(request.appName),
        })
        .onConflictDoUpdate({
          target: requestPinRegistryTable.pinHash,
          set: {
            countryCode: request.countryCode,
            buildState: "ready",
            downloadedAt,
            maskedAppName: maskAppName(request.appName),
          },
        });
    }
    await tx
      .update(appSessionsTable)
      .set({ expiresAt })
      .where(eq(appSessionsTable.appRequestId, appRequestId));
  });
  if (!updated) return;
  await incrementPublicMetric("apkDownloads");
  logger.info(
    { appRequestId, expiresAt: expiresAt.toISOString() },
    "Successful APK download refreshed app retention",
  );
}

function validWebsiteUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      return false;
    }
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
      return false;
    }
    // Website URLs are stored for the generated Android WebView; the API does not fetch them.
    // This intentionally permits private IPv4 addresses for apps used on the same local network.
    return true;
  } catch {
    return false;
  }
}

async function attachUploadedLogo(objectKey: string | null | undefined): Promise<boolean> {
  if (!objectKey) return true;
  if (!isValidObjectKey(objectKey)) return false;
  const [ticket] = await db
    .select()
    .from(uploadTicketsTable)
    .where(
      and(
        eq(uploadTicketsTable.objectKey, objectKey),
        eq(uploadTicketsTable.purpose, "app_logo"),
        gt(uploadTicketsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!ticket) return false;
  if (ticket.uploadedAt) return true;
  const stored = await verifyStoredObject(objectKey, ticket.sizeBytes);
  if (!stored) return false;
  await db
    .update(uploadTicketsTable)
    .set({ uploadedAt: new Date() })
    .where(eq(uploadTicketsTable.tokenHash, ticket.tokenHash));
  return true;
}

async function getRequestPinPhase(): Promise<RequestPinPhase> {
  await db
    .insert(requestPinGeneratorTable)
    .values({ id: 1, phase: "digits" })
    .onConflictDoNothing();
  const [generator] = await db
    .select({ phase: requestPinGeneratorTable.phase })
    .from(requestPinGeneratorTable)
    .where(eq(requestPinGeneratorTable.id, 1))
    .limit(1);
  if (
    !generator ||
    !REQUEST_PIN_PHASES.includes(generator.phase as RequestPinPhase)
  ) {
    throw new Error("The request PIN generator is missing or has an invalid phase.");
  }
  return generator.phase as RequestPinPhase;
}

async function advanceRequestPinPhase(phase: RequestPinPhase): Promise<void> {
  const phaseIndex = REQUEST_PIN_PHASES.indexOf(phase);
  const nextPhase = REQUEST_PIN_PHASES[phaseIndex + 1];
  if (!nextPhase) return;
  await db
    .update(requestPinGeneratorTable)
    .set({ phase: nextPhase })
    .where(
      and(
        eq(requestPinGeneratorTable.id, 1),
        eq(requestPinGeneratorTable.phase, phase),
      ),
    );
}

async function getQueueNumber(app: typeof appRequestsTable.$inferSelect): Promise<number> {
  const now = new Date();
  const [result] = await db
    .select({ value: count() })
    .from(appRequestsTable)
    .where(
      and(
        inArray(appRequestsTable.status, ["queued", "building"]),
        gt(appRequestsTable.expiresAt, now),
        or(
          lt(appRequestsTable.buildQueueEnteredAt, app.buildQueueEnteredAt),
          and(
            eq(appRequestsTable.buildQueueEnteredAt, app.buildQueueEnteredAt),
            lte(appRequestsTable.id, app.id),
          ),
        ),
      ),
    );
  return Math.max(1, Number(result?.value ?? 0));
}

async function appStatus(app: typeof appRequestsTable.$inferSelect) {
  const downloadFeeRequired = await isDownloadFeeRequired();
  const isActive = app.status === "queued" || app.status === "building";
  const queueNumber =
    app.status === "queued" ? await getQueueNumber(app) : null;
  const buildEstimate = await getApkBuildEstimate();
  const estimatedWaitMinutes =
    app.status === "building"
      ? buildEstimate.minutes
      : queueNumber === null
        ? null
        : estimateQueueWaitMinutes(queueNumber, buildEstimate.minutes);
  const readyAt =
    app.status === "building"
      ? app.githubBuildStartedAt
        ? app.githubBuildStartedAt.getTime() + buildEstimate.minutes * 60_000
        : null
      : queueNumber === null
        ? null
        : app.buildQueueEnteredAt.getTime() + estimatedWaitMinutes! * 60_000;
  const estimatedReadyAt =
    readyAt === null
      ? null
      : new Date(readyAt).toISOString();
  const githubProgress =
    isActive && app.githubRunId
      ? await getApkWorkflowProgress(app.githubRunId).catch(() => null)
      : null;
  return GetCurrentAppStatusResponse.parse({
    pin: app.pin,
    appName: app.appName,
    websiteUrl: app.websiteUrl,
    status: app.status,
    isUnlocked: isAppDownloadUnlocked(app.isUnlocked, downloadFeeRequired),
    expiresAt: app.expiresAt.toISOString(),
    createdAt: app.createdAt.toISOString(),
    buildQueueEnteredAt: app.buildQueueEnteredAt.toISOString(),
    queueNumber,
    estimatedWaitMinutes,
    estimatedReadyAt,
    githubProgress,
    githubBuildStartedAt: app.githubBuildStartedAt?.toISOString() ?? null,
    downloadCount: app.successfulDownloadCount,
    errorMessage: app.buildError,
  });
}

function retryDurationLabel(seconds: number): string {
  const totalMinutes = Math.max(1, Math.ceil(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours && minutes) return `${hours} hour${hours === 1 ? "" : "s"} and ${minutes} minute${minutes === 1 ? "" : "s"}`;
  if (hours) return `${hours} hour${hours === 1 ? "" : "s"}`;
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function requestLimitMessage(result: {
  reason: "cooldown" | "security_throttle" | null;
  retryAfterSeconds: number;
}): string {
  return result.reason === "cooldown"
    ? `You can start another app build in about ${retryDurationLabel(result.retryAfterSeconds)}.`
    : `To protect the service, please wait about ${retryDurationLabel(result.retryAfterSeconds)} before trying again.`;
}

function sendRequestLimitResponse(
  res: Response,
  result: {
    reason: "cooldown" | "security_throttle" | null;
    retryAfterSeconds: number;
  },
): void {
  res.setHeader("Retry-After", String(result.retryAfterSeconds));
  res.status(429).json({ message: requestLimitMessage(result) });
}

router.post("/apps/request-eligibility", async (req, res) => {
  const input = CheckAppRequestEligibilityBody.parse(req.body);
  const deviceId = getOrCreateRequestDeviceId(req, res);
  const settings = await getAppRequestLimitSettings();
  const eligibility = await getAppRequestEligibility(
    {
      ip: clientAddress(req),
      deviceId,
      fingerprint: input.deviceFingerprint,
    },
    settings,
  );
  res.setHeader("Cache-Control", "private, no-store");
  res.json(CheckAppRequestEligibilityResponse.parse(eligibility));
});

router.post("/apps", async (req, res) => {
  const input = CreateAppRequestBody.parse(req.body);
  const ip = clientAddress(req);
  const deviceId = getOrCreateRequestDeviceId(req, res);
  const identity = {
    ip,
    deviceId,
    fingerprint: input.deviceFingerprint,
  };
  const initialLimitSettings = await getAppRequestLimitSettings();
  const currentEligibility = await getAppRequestEligibility(
    identity,
    initialLimitSettings,
  );
  if (!currentEligibility.allowed) {
    sendRequestLimitResponse(res, currentEligibility);
    return;
  }
  const rate = await allowRequest(`app-create:${ip}`, 4, 60 * 60 * 1000, 60 * 60 * 1000);
  if (!rate.allowed) {
    sendRequestLimitResponse(res, {
      retryAfterSeconds: rate.retryAfterSeconds ?? 3600,
      reason: "security_throttle",
    });
    return;
  }
  const appName = input.appName.trim();
  const websiteUrl = input.websiteUrl.trim();
  if (!validWebsiteUrl(websiteUrl)) {
    res.status(400).json({ message: "Enter a valid HTTP or HTTPS website address. Localhost and .local/.internal hostnames are not supported." });
    return;
  }
  if (
    input.selectedLanguages.some((language) => !allowedLanguages.has(language)) ||
    !input.selectedLanguages.includes(input.defaultLanguage)
  ) {
    res.status(400).json({ message: "Choose a supported language and include the default language in the list." });
    return;
  }
  if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer))) {
    res.status(400).json({ message: "The verification code is invalid or expired." });
    return;
  }
  if (!(await attachUploadedLogo(input.logoObjectKey))) {
    res.status(400).json({ message: "The uploaded logo is missing or expired. Please upload it again." });
    return;
  }
  const currentLimitSettings = await getAppRequestLimitSettings();
  let cooldownReserved = false;
  if (currentLimitSettings.enabled) {
    const cooldown = await reserveAppRequestCooldown(
      identity,
      currentLimitSettings.hours,
    );
    if (!cooldown.allowed) {
      sendRequestLimitResponse(res, cooldown);
      return;
    }
    cooldownReserved = true;
  }
  if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer, true))) {
    if (cooldownReserved) {
      await releaseAppRequestCooldown(identity);
    }
    res.status(400).json({ message: "The verification code was already used. Please request a new one." });
    return;
  }

  const expiresAt = new Date(Date.now() + APP_LIFETIME_MS);
  const countryCode = countryCodeFromRequest(req);
  const playStoreProfileExpiresAt = new Date(
    Date.now() + PLAY_STORE_PROFILE_RETENTION_MS,
  );
  const sequenceId = await generateNextID();
  const initialPinPhase = await getRequestPinPhase();
  const created = await reserveUniqueRequestPin({
    initialPhase: initialPinPhase,
    reserveCandidate: async (pin) => {
      try {
        return await db.transaction(async (tx) => {
          const [reservation] = await tx
            .insert(requestPinRegistryTable)
            .values({
              pinHash: requestPinHash(pin),
              countryCode,
              buildState: "queued",
              maskedAppName: maskAppName(appName),
            })
            .onConflictDoNothing()
            .returning({ pinHash: requestPinRegistryTable.pinHash });
          if (!reservation) return undefined;
          const [existingRequest] = await tx
            .select({ id: appRequestsTable.id })
            .from(appRequestsTable)
            .where(eq(appRequestsTable.pin, pin))
            .limit(1);
          if (existingRequest) return undefined;
          const [inserted] = await tx
            .insert(appRequestsTable)
            .values({
              pin,
              sequenceId,
              appName,
              websiteUrl,
              themeColor: input.themeColor,
              logoRatio: input.logoRatio,
              countryCode,
              enablePullToRefresh: input.enablePullToRefresh,
              enableBackToTop: input.enableBackToTop,
              logoObjectKey: input.logoObjectKey ?? null,
              selectedLanguages: input.selectedLanguages,
              defaultLanguage: input.defaultLanguage,
              status: "queued",
              expiresAt,
              playStoreProfileExpiresAt,
            })
            .returning();
          return inserted;
        });
      } catch (error) {
        if ((error as { code?: string }).code === "23505") return undefined;
        throw error;
      }
    },
    advancePhase: advanceRequestPinPhase,
  });
  if (!created) {
    if (cooldownReserved) {
      await releaseAppRequestCooldown(identity);
    }
    res.status(503).json({ message: "A PIN could not be generated. Please retry shortly." });
    return;
  }

  const sessionToken = randomBytes(32).toString("hex");
  await db.insert(appSessionsTable).values({
    tokenHash: tokenDigest(sessionToken),
    appRequestId: created.id,
    expiresAt,
  });
  res.cookie(APP_COOKIE_NAME, sessionToken, sessionCookieOptions(APP_SESSION_MS));

  const uploadToken = randomBytes(32).toString("hex");
  const apkObjectKey = createObjectKey(APK_MIME);
  try {
    await createUploadTicketWithCapacity({
      tokenHash: tokenDigest(uploadToken),
      objectKey: apkObjectKey,
      contentType: APK_MIME,
      sizeBytes: BUILD_UPLOAD_LIMIT,
      purpose: "apk_build",
      expiresAt: created.expiresAt,
    });
  } catch (error) {
    await db.delete(appRequestsTable).where(eq(appRequestsTable.id, created.id));
    res.clearCookie(APP_COOKIE_NAME, sessionCookieOptions(0));
    if (cooldownReserved) {
      await releaseAppRequestCooldown(identity).catch((releaseError) =>
        logger.warn({ err: releaseError }, "Could not release the app request cooldown after a storage error"),
      );
    }
    if (error instanceof StorageCapacityError) {
      res.status(507).json({
        message:
          "Storage is full right now. Older APK files are being cleared; please try again shortly.",
      });
      return;
    }
    logger.error({ err: error }, "Could not reserve storage for a new APK build");
    res.status(503).json({
      message: "Storage is temporarily unavailable. Please try again shortly.",
    });
    return;
  }
  await db
    .update(appRequestsTable)
    .set({ buildUploadObjectKey: apkObjectKey })
    .where(eq(appRequestsTable.id, created.id));

  void processApkBuildQueue();
  const status = "queued";
  const queueNumber = await getQueueNumber(created);
  const buildEstimate = await getApkBuildEstimate();
  const estimatedWaitMinutes =
    queueNumber === null
      ? null
      : estimateQueueWaitMinutes(queueNumber, buildEstimate.minutes);
  const estimatedReadyAt =
    estimatedWaitMinutes === null
      ? null
        : new Date(
            created.buildQueueEnteredAt.getTime() + estimatedWaitMinutes * 60_000,
          ).toISOString();

  try {
    await incrementPublicMetric("appRequests");
  } catch (error) {
    logger.warn({ err: error, appRequestId: created.id }, "Could not update public request metrics");
  }

  res.status(201).json(
    CreateAppRequestResponse.parse({
      pin: created.pin,
      status,
      expiresAt: expiresAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
      queueNumber,
      estimatedWaitMinutes,
      estimatedReadyAt,
    }),
  );
});

router.post("/apps/access", async (req, res) => {
  const input = AccessAppStatusBody.parse(req.body);
  const rate = await allowRequest(
    `app-access:${clientAddress(req)}`,
    10,
    15 * 60 * 1000,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds ?? 900));
    res.status(429).json({ message: "Too many PIN attempts. Please wait before trying again." });
    return;
  }
  if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer))) {
    res.status(401).json({ message: "The PIN or verification code is invalid." });
    return;
  }
  const [app] = await db
    .select()
    .from(appRequestsTable)
    .where(eq(appRequestsTable.pin, input.pin))
    .limit(1);
  if (!app) {
    const [expiredPin] = await db
      .select({ pinHash: requestPinRegistryTable.pinHash })
      .from(requestPinRegistryTable)
      .where(
        eq(requestPinRegistryTable.pinHash, requestPinHash(input.pin)),
      )
      .limit(1);
    if (expiredPin) {
      if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer, true))) {
        res.status(401).json({ message: "The PIN or verification code is invalid." });
        return;
      }
      res.status(410).json({
        status: "expired",
        message: EXPIRED_PIN_MESSAGE,
      });
      return;
    }
    res.status(401).json({ message: "The PIN or verification code is invalid." });
    return;
  }
  if (app.expiresAt <= new Date()) {
    if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer, true))) {
      res.status(401).json({ message: "The PIN or verification code is invalid." });
      return;
    }
    const pinHash = requestPinHash(app.pin);
    await db
      .insert(requestPinRegistryTable)
      .values({ pinHash })
      .onConflictDoNothing();
    res.status(410).json({
      status: "expired",
      message: EXPIRED_PIN_MESSAGE,
    });
    return;
  }
  if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer, true))) {
    res.status(401).json({ message: "The PIN or verification code is invalid." });
    return;
  }
  const sessionToken = randomBytes(32).toString("hex");
  await db.insert(appSessionsTable).values({
    tokenHash: tokenDigest(sessionToken),
    appRequestId: app.id,
    expiresAt: app.expiresAt,
  });
  res.cookie(
    APP_COOKIE_NAME,
    sessionToken,
    sessionCookieOptions(Math.max(0, app.expiresAt.getTime() - Date.now())),
  );
  res.json(AccessAppStatusResponse.parse(await appStatus(app)));
});

router.post("/apps/logout", async (req, res): Promise<void> => {
  const sessionToken = readCookie(req, APP_COOKIE_NAME);
  if (sessionToken) {
    await db
      .delete(appSessionsTable)
      .where(eq(appSessionsTable.tokenHash, tokenDigest(sessionToken)));
  }
  res.clearCookie(APP_COOKIE_NAME, sessionCookieOptions(0));
  res.status(204).end();
});

router.get("/apps/current", async (req, res) => {
  const app = await getAppForRequest(req);
  if (!app) {
    res.clearCookie(APP_COOKIE_NAME, sessionCookieOptions(0));
    res.status(401).json({ message: "App PIN session expired. Enter your PIN again." });
    return;
  }
  res.json(await appStatus(app));
});

router.get(
  "/apps/current/download/availability",
  async (req, res): Promise<void> => {
    const app = await getAppForRequest(req);
    if (!app) {
      res.clearCookie(APP_COOKIE_NAME, sessionCookieOptions(0));
      res.status(401).json({ message: "Your PIN session has ended. Enter your PIN again." });
      return;
    }
    if (!isAppDownloadUnlocked(app.isUnlocked, await isDownloadFeeRequired())) {
      res.status(403).json({ message: "This download is not available yet." });
      return;
    }
    if (app.status !== "ready" || !app.apkObjectKey) {
      res.status(409).json({ message: "Your APK is still being prepared. Please check again shortly." });
      return;
    }

    try {
      const available = await storedObjectExists(app.apkObjectKey);
      if (!available) {
        res.status(404).json({
          message: "We couldn't find your APK file right now. Please contact support and share your PIN.",
        });
        return;
      }
      res.json({ available: true });
    } catch (error) {
      logger.error(
        { err: error, appRequestId: app.id },
        "Could not check APK availability in storage",
      );
      res.status(503).json({
        message: "We couldn't check your APK file right now. Please try again shortly.",
      });
    }
  },
);

router.get("/apps/current/download", async (req, res) => {
  const app = await getAppForRequest(req);
  if (!app) {
    res.status(401).json({ message: "App PIN session expired. Enter your PIN again." });
    return;
  }
  if (!isAppDownloadUnlocked(app.isUnlocked, await isDownloadFeeRequired())) {
    res.status(403).json({ message: "This download is still locked." });
    return;
  }
  if (app.status !== "ready" || !app.apkObjectKey) {
    res.status(409).json({ message: "The APK is not ready yet." });
    return;
  }
  try {
    const object = await readStoredObject(app.apkObjectKey);
    res.setHeader("Content-Type", APK_MIME);
    if (object.contentLength !== undefined && Number.isFinite(object.contentLength)) {
      res.setHeader("Content-Length", String(object.contentLength));
    }
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${app.appName.replace(/[^a-zA-Z0-9_-]/g, "_")}.apk"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Accel-Buffering", "no");
    object.body.on("error", (error) => {
      res.locals.systemLogCaptured = true;
      logger.error({ err: error, pin: app.pin }, "APK download stream failed");
      if (!res.headersSent) res.status(500).end();
      else res.destroy(error);
    });
    res.once("finish", () => {
      if (res.statusCode !== 200) return;
      void refreshAppRetentionAfterDownload(app.id).catch((error) => {
        logger.error(
          { err: error, appRequestId: app.id },
          "Could not start the post-download retention period",
        );
      });
    });
    object.body.pipe(res);
  } catch (error) {
    const failure = error as { code?: unknown; name?: unknown; $metadata?: { httpStatusCode?: unknown } };
    const missing =
      failure.code === "ENOENT" ||
      failure.name === "NoSuchKey" ||
      failure.name === "NotFound" ||
      failure.$metadata?.httpStatusCode === 404;
    if (missing) {
      res.status(404).json({
        message: "We couldn't find your APK file right now. Please contact support and share your PIN.",
      });
      return;
    }
    res.locals.systemLogCaptured = true;
    logger.error({ err: error, pin: app.pin }, "Could not retrieve the APK from storage");
    res.status(503).json({ message: "The APK is ready, but storage could not serve it. Please try again shortly." });
  }
});

async function findBuildTicket(pin: string, token: string) {
  const tokenHash = tokenDigest(token);
  const [app] = await db
    .select()
    .from(appRequestsTable)
    .where(eq(appRequestsTable.pin, pin))
    .limit(1);
  if (!app || !app.buildUploadObjectKey) return null;
  const [ticket] = await db
    .select()
    .from(uploadTicketsTable)
    .where(
      and(
        eq(uploadTicketsTable.tokenHash, tokenHash),
        eq(uploadTicketsTable.objectKey, app.buildUploadObjectKey),
        eq(uploadTicketsTable.purpose, "apk_build"),
        gt(uploadTicketsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return ticket ? { app, ticket } : null;
}

router.post("/internal/builds/:pin/started", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const build = await findBuildTicket(pin, token);
  if (!build) {
    res.status(401).json({ message: "Build callback token is invalid or expired." });
    return;
  }
  const runId = typeof req.body?.runId === "string" ? req.body.runId : "";
  if (!/^\d{1,24}$/.test(runId)) {
    res.status(400).json({ message: "GitHub workflow run ID is invalid." });
    return;
  }
  await db
    .update(appRequestsTable)
    .set({
      status: "building",
      githubRunId: runId,
      githubBuildStartedAt: new Date(),
    })
    .where(
      and(
        eq(appRequestsTable.id, build.app.id),
        inArray(appRequestsTable.status, ["queued", "building"]),
      ),
    );
  await db
    .update(requestPinRegistryTable)
    .set({ buildState: "building" })
    .where(eq(requestPinRegistryTable.pinHash, requestPinHash(pin)));
  res.json({ success: true });
});

router.post("/internal/builds/:pin/complete", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const build = await findBuildTicket(pin, token);
  if (!build) {
    res.status(401).json({ message: "Build callback token is invalid or expired." });
    return;
  }
  const artifactMetadata = CompleteBuildUploadBody.parse(req.body ?? {});
  const actualSize = await getStoredObjectSize(build.ticket.objectKey);
  if (
    !actualSize ||
    actualSize > BUILD_UPLOAD_LIMIT ||
    !(await verifyStoredObject(build.ticket.objectKey, BUILD_UPLOAD_LIMIT, true)) ||
    !(await verifyStoredObjectSignature(build.ticket.objectKey, APK_MIME))
  ) {
    res.status(409).json({ message: "The uploaded APK could not be verified." });
    return;
  }
  let completedNow = false;
  await db.transaction(async (tx) => {
    await tx
      .update(uploadTicketsTable)
      .set({ sizeBytes: actualSize, uploadedAt: new Date() })
      .where(eq(uploadTicketsTable.tokenHash, build.ticket.tokenHash));
    const [completedApp] = await tx
      .update(appRequestsTable)
      .set({
        status: "ready",
        apkObjectKey: build.ticket.objectKey,
        buildUploadObjectKey: null,
        buildError: null,
        githubRunId: artifactMetadata.runId ?? build.app.githubRunId,
        githubArtifactId:
          artifactMetadata.artifactId ?? build.app.githubArtifactId,
      })
      .where(
        and(
          eq(appRequestsTable.id, build.app.id),
          ne(appRequestsTable.status, "ready"),
        ),
      )
      .returning({ id: appRequestsTable.id });
    if (completedApp) {
      await tx
        .update(requestPinRegistryTable)
        .set({ buildState: "ready" })
        .where(eq(requestPinRegistryTable.pinHash, requestPinHash(pin)));
    }
    completedNow = Boolean(completedApp);
  });
  if (completedNow) {
    try {
      await incrementPublicMetric("successfulBuilds");
    } catch (error) {
      logger.warn({ err: error, pin }, "Could not update public successful-build metrics");
    }
  }
  void processApkBuildQueue();
  res.json({ success: true });
});

router.post("/internal/builds/:pin/failed", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const build = await findBuildTicket(pin, token);
  if (!build) {
    res.status(401).json({ message: "Build callback token is invalid or expired." });
    return;
  }
  const message =
    typeof req.body?.errorMessage === "string"
      ? req.body.errorMessage.slice(0, 250)
      : "The Android build failed. Check the build log for details.";
  const reportedRunId =
    typeof req.body?.runId === "string" && /^\d{1,24}$/.test(req.body.runId)
      ? req.body.runId
      : null;
  const failureRunId = reportedRunId ?? build.app.githubRunId;
  const failedSteps = failureRunId
    ? await getWorkflowFailedSteps(failureRunId).catch(() => [])
    : [];
  const [failedApp] = await db
    .update(appRequestsTable)
    .set({
      status: "failed",
      failedDataExpiresAt: failedAppDataExpiresAt(),
      buildError: message,
      githubRunId: failureRunId,
    })
    .where(
      and(
        eq(appRequestsTable.id, build.app.id),
        inArray(appRequestsTable.status, ["queued", "building"]),
      ),
    )
    .returning({ id: appRequestsTable.id });
  if (!failedApp) {
    res.json({ success: true, alreadyFinalized: true });
    return;
  }
  await db
    .update(requestPinRegistryTable)
    .set({ buildState: "failed" })
    .where(eq(requestPinRegistryTable.pinHash, requestPinHash(pin)));
  await persistSystemLog({
    level: "error",
    message: "GitHub APK build workflow reported a failure.",
    stack: null,
    meta: {
      source: "github_actions",
      workflow: "build.yml",
      appRequestId: build.app.id,
      runId: failureRunId,
      failureMessage: message,
      failedSteps,
    },
  });
  await db
    .delete(uploadTicketsTable)
    .where(eq(uploadTicketsTable.tokenHash, build.ticket.tokenHash));
  if (
    build.app.buildUploadObjectKey &&
    isValidObjectKey(build.app.buildUploadObjectKey)
  ) {
    await deleteStoredObject(build.app.buildUploadObjectKey).catch((error) =>
      logger.warn(
        { err: error, pin: build.app.pin },
        "Could not remove a partial APK after a failed build callback",
      ),
    );
  }
  void processApkBuildQueue();
  res.json({ success: true });
});

async function findPlayStoreBuild(pin: string, token: string) {
  if (token.length < 32 || token.length > 128) return null;
  const tokenHash = tokenDigest(token);
  const [app] = await db
    .select()
    .from(appRequestsTable)
    .where(
      and(
        eq(appRequestsTable.pin, pin),
        eq(appRequestsTable.playStoreStatus, "building"),
        eq(appRequestsTable.playStoreBuildTokenHash, tokenHash),
        sql`COALESCE(
          ${appRequestsTable.playStoreProfileExpiresAt},
          ${appRequestsTable.createdAt} + INTERVAL '14 days'
        ) > CURRENT_TIMESTAMP`,
      ),
    )
    .limit(1);
  if (!app?.playStorePackageObjectKey) return null;
  const [ticket] = await db
    .select()
    .from(uploadTicketsTable)
    .where(
      and(
        eq(uploadTicketsTable.tokenHash, tokenHash),
        eq(uploadTicketsTable.objectKey, app.playStorePackageObjectKey),
        eq(uploadTicketsTable.purpose, "play_store_package"),
        gt(uploadTicketsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!ticket) return null;
  const [vaultTicket] = app.playStoreSigningVaultUploadTokenHash
    ? await db
        .select()
        .from(uploadTicketsTable)
        .where(
          and(
            eq(
              uploadTicketsTable.tokenHash,
              app.playStoreSigningVaultUploadTokenHash,
            ),
            eq(
              uploadTicketsTable.objectKey,
              app.playStoreSigningVaultUploadObjectKey ?? "",
            ),
            eq(uploadTicketsTable.purpose, "play_store_vault"),
            gt(uploadTicketsTable.expiresAt, new Date()),
          ),
        )
        .limit(1)
    : [];
  return vaultTicket ? { app, ticket, vaultTicket, tokenHash } : null;
}

router.get("/internal/playstore-requests/:pin/logo", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const tokenHash = tokenDigest(token);
  const [app] = await db
    .select({
      id: appRequestsTable.id,
      logoObjectKey: appRequestsTable.logoObjectKey,
    })
    .from(appRequestsTable)
    .where(
      and(
        eq(appRequestsTable.pin, pin),
        eq(appRequestsTable.playStoreStatus, "building"),
        eq(appRequestsTable.playStoreBuildTokenHash, tokenHash),
        sql`COALESCE(
          ${appRequestsTable.playStoreProfileExpiresAt},
          ${appRequestsTable.createdAt} + INTERVAL '14 days'
        ) > CURRENT_TIMESTAMP`,
      ),
    )
    .limit(1);
  if (!app || !app.logoObjectKey || token.length < 32) {
    res.status(401).json({ message: "The package build link is invalid or expired." });
    return;
  }
  try {
    const object = await readStoredObject(app.logoObjectKey);
    res.setHeader("Content-Type", object.contentType);
    if (object.contentLength !== undefined) {
      res.setHeader("Content-Length", String(object.contentLength));
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    object.body.pipe(res);
  } catch {
    res.status(404).json({ message: "The saved app logo is no longer available." });
  }
});

router.get("/internal/playstore-requests/:pin/signing-source", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const tokenHash = tokenDigest(token);
  const [sourceState] = await db
    .select({
      objectKey: appRequestsTable.playStoreSigningSourceObjectKey,
      encrypted: appRequestsTable.playStoreSigningSourceEncrypted,
    })
    .from(appRequestsTable)
    .where(
      and(
        eq(appRequestsTable.pin, pin),
        eq(appRequestsTable.playStoreStatus, "building"),
        eq(appRequestsTable.playStoreBuildTokenHash, tokenHash),
        sql`COALESCE(
          ${appRequestsTable.playStoreProfileExpiresAt},
          ${appRequestsTable.createdAt} + INTERVAL '14 days'
        ) > CURRENT_TIMESTAMP`,
      ),
    )
    .limit(1);
  if (!sourceState || token.length < 32) {
    res.status(401).json({ message: "The package build link is invalid or expired." });
    return;
  }
  try {
    if (sourceState?.objectKey) {
      if (sourceState.encrypted) {
        const encrypted = await readStoredObjectBuffer(
          sourceState.objectKey,
          12 * 1024 * 1024 + 128,
        );
        const bundle = decryptSigningVaultBundle(encrypted);
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Length", String(bundle.length));
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.send(bundle);
        return;
      }
      const object = await readStoredObject(sourceState.objectKey);
      res.setHeader("Content-Type", "application/zip");
      if (object.contentLength !== undefined) {
        res.setHeader("Content-Length", String(object.contentLength));
      }
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      object.body.pipe(res);
      return;
    }
    const vaultPinHash = signingVaultPinHash(pin);
    const [vault] = await db
      .select({ objectKey: playStoreSigningVaultTable.objectKey })
      .from(playStoreSigningVaultTable)
      .where(eq(playStoreSigningVaultTable.pinHash, vaultPinHash))
      .limit(1);
    if (!vault) {
      res.status(404).json({ message: "The saved signing-key bundle is no longer available." });
      return;
    }
    const encrypted = await readStoredObjectBuffer(vault.objectKey, 12 * 1024 * 1024 + 128);
    const bundle = decryptSigningVaultBundle(encrypted);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Length", String(bundle.length));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(bundle);
  } catch {
    res.status(404).json({ message: "The saved signing-key ZIP is no longer available." });
  }
});

router.post("/internal/playstore-requests/:pin/started", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const input = RegisterPlayStoreBuildRunBody.parse(req.body);
  const build = await findPlayStoreBuild(pin, token);
  if (!build) {
    res.status(401).json({ message: "The package build link is invalid or expired." });
    return;
  }
  if (build.app.playStoreBuildAttemptId !== input.buildAttemptId) {
    res.status(409).json({ message: "This callback belongs to an older Play Store build attempt." });
    return;
  }

  const [registered] = await db
    .update(appRequestsTable)
    .set({ playStoreGithubRunId: input.runId })
    .where(
      and(
        eq(appRequestsTable.id, build.app.id),
        eq(appRequestsTable.playStoreStatus, "building"),
        eq(appRequestsTable.playStoreBuildTokenHash, build.tokenHash),
        eq(appRequestsTable.playStoreBuildAttemptId, input.buildAttemptId),
      ),
    )
    .returning();
  if (!registered) {
    res.status(409).json({ message: "This Play Store build attempt is no longer active." });
    return;
  }
  if (!registered.playStoreCancelRequestedAt) {
    res.json({ success: true });
    return;
  }

  try {
    const cancellation = await requestPlayStoreWorkflowCancellation(input.runId);
    if (
      cancellation.kind === "completed" &&
      cancellation.run.conclusion === "success"
    ) {
      await db
        .update(appRequestsTable)
        .set({
          playStoreCancelRequestedAt: null,
          playStorePackageError:
            "GitHub reports this package build already succeeded. Refresh the package list before trying again.",
        })
        .where(
          and(
            eq(appRequestsTable.id, build.app.id),
            eq(appRequestsTable.playStoreBuildTokenHash, build.tokenHash),
          ),
        );
      res.json({ success: true });
      return;
    }
    await finalizePlayStoreBuildCancellation({
      appRequestId: build.app.id,
      buildTokenHash: build.tokenHash,
      packageError:
        "Build stopped by admin. Any previous ready ZIP and saved signing key were kept; you can generate again.",
    });
  } catch (error) {
    logger.warn(
      { err: error, appRequestId: build.app.id, runId: input.runId },
      "GitHub could not complete a requested Play Store cancellation",
    );
    await db
      .update(appRequestsTable)
      .set({
        playStoreCancelRequestedAt: null,
        playStorePackageError:
          "GitHub could not confirm the stop. The build is still running; retry Stop.",
      })
      .where(
        and(
          eq(appRequestsTable.id, build.app.id),
          eq(appRequestsTable.playStoreStatus, "building"),
          eq(appRequestsTable.playStoreBuildTokenHash, build.tokenHash),
        ),
      );
  }
  res.json({ success: true });
});

router.post("/internal/playstore-requests/:pin/complete", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const build = await findPlayStoreBuild(pin, token);
  if (!build) {
    res.status(401).json({ message: "The package build link is invalid or expired." });
    return;
  }
  const actualSize = await getStoredObjectSize(build.ticket.objectKey);
  if (
    !actualSize ||
    actualSize > PLAY_STORE_PACKAGE_LIMIT ||
    !(await verifyStoredObject(build.ticket.objectKey, PLAY_STORE_PACKAGE_LIMIT, true)) ||
    !(await verifyStoredObjectSignature(build.ticket.objectKey, PLAY_STORE_PACKAGE_MIME))
  ) {
    res.status(409).json({ message: "The uploaded Play Store package could not be verified." });
    return;
  }
  const certificateSha256 = normalizeCertificateSha256(
    typeof req.body?.certificateSha256 === "string"
      ? req.body.certificateSha256
      : "",
  );
  if (!certificateSha256 || !build.app.playStoreBuildVersionName ||
      !build.app.playStoreBuildVersionCode) {
    res.status(400).json({ message: "The signing certificate or package version is missing." });
    return;
  }
  if (
    !build.vaultTicket.objectKey ||
    !(await verifyStoredObject(
      build.vaultTicket.objectKey,
      PLAY_STORE_SIGNING_SOURCE_LIMIT,
      true,
    )) ||
    !(await verifyStoredObjectSignature(
      build.vaultTicket.objectKey,
      PLAY_STORE_PACKAGE_MIME,
    ))
  ) {
    res.status(409).json({ message: "The signing-key recovery bundle could not be verified." });
    return;
  }

  let vaultPinHash: string;
  let encryptedKeyBundle: Buffer | null = null;
  let permanentVaultObjectKey = build.vaultTicket.objectKey;
  try {
    vaultPinHash = signingVaultPinHash(pin);
    const [existingVault] = await db
      .select({
        objectKey: playStoreSigningVaultTable.objectKey,
        certificateSha256: playStoreSigningVaultTable.certificateSha256,
      })
      .from(playStoreSigningVaultTable)
      .where(eq(playStoreSigningVaultTable.pinHash, vaultPinHash))
      .limit(1);
    if (
      existingVault &&
      existingVault.certificateSha256 !== certificateSha256
    ) {
      res.status(409).json({
        message: "The uploaded signing key does not match the saved key for this Play Store app.",
      });
      return;
    }
    let existingVaultUsable = false;
    if (existingVault && (await storedObjectExists(existingVault.objectKey))) {
      const savedEncryptedBundle = await readStoredObjectBuffer(
        existingVault.objectKey,
        PLAY_STORE_SIGNING_SOURCE_LIMIT + 128,
      );
      try {
        const savedBundle = decryptSigningVaultBundle(savedEncryptedBundle);
        existingVaultUsable =
          savedBundle.length <= PLAY_STORE_SIGNING_SOURCE_LIMIT &&
          isSigningBundleZip(savedBundle);
      } catch {
        existingVaultUsable = false;
      }
    }
    if (!existingVaultUsable) {
      const plainKeyBundle = await readStoredObjectBuffer(
        build.vaultTicket.objectKey,
        PLAY_STORE_SIGNING_SOURCE_LIMIT,
      );
      encryptedKeyBundle = encryptSigningVaultBundle(plainKeyBundle);
      await replaceStoredObject(
        existingVault?.objectKey ?? build.vaultTicket.objectKey,
        "application/octet-stream",
        encryptedKeyBundle,
      );
      if (existingVault) permanentVaultObjectKey = existingVault.objectKey;
    }
  } catch (error) {
    logger.error({ err: error, appRequestId: build.app.id }, "Could not protect the Play Store signing-key bundle");
    res.status(503).json({
      message: "The signing-key vault could not save this key. The existing package was kept unchanged.",
    });
    return;
  }

  let completedNow = false;
  try {
    await db.transaction(async (tx) => {
      const [activeBuild] = await tx
        .select({ id: appRequestsTable.id })
        .from(appRequestsTable)
        .where(
          and(
            eq(appRequestsTable.id, build.app.id),
            eq(appRequestsTable.playStoreStatus, "building"),
            eq(appRequestsTable.playStoreBuildTokenHash, build.tokenHash),
          ),
        )
        .for("update")
        .limit(1);
      if (!activeBuild) {
        throw new Error("The Play Store build was stopped before finalization.");
      }

      const [existingVault] = await tx
        .select()
        .from(playStoreSigningVaultTable)
        .where(eq(playStoreSigningVaultTable.pinHash, vaultPinHash))
        .limit(1)
        .for("update");
      if (
        existingVault &&
        existingVault.certificateSha256 !== certificateSha256
      ) {
        throw new Error("Signing-key certificate does not match the existing vault entry.");
      }
      if (existingVault) {
        permanentVaultObjectKey = existingVault.objectKey;
        await tx
          .update(playStoreSigningVaultTable)
          .set({
            appRequestId: build.app.id,
            appName: build.app.appName,
            applicationId: build.app.playStoreApplicationId ?? "",
            versionName: build.app.playStoreBuildVersionName!,
            updatedAt: new Date(),
          })
          .where(eq(playStoreSigningVaultTable.pinHash, vaultPinHash));
      } else {
        await tx.insert(playStoreSigningVaultTable).values({
          pinHash: vaultPinHash,
          appRequestId: build.app.id,
          objectKey: build.vaultTicket.objectKey,
          appName: build.app.appName,
          applicationId: build.app.playStoreApplicationId ?? "",
          versionName: build.app.playStoreBuildVersionName!,
          certificateSha256,
        });
      }

      await tx
        .update(uploadTicketsTable)
        .set({ sizeBytes: actualSize, uploadedAt: new Date() })
        .where(eq(uploadTicketsTable.tokenHash, build.ticket.tokenHash));
      const [completedApp] = await tx
        .update(appRequestsTable)
        .set({
          playStoreStatus: "ready",
        failedDataExpiresAt: null,
          playStorePackageError: null,
          playStorePackageGeneratedAt: new Date(),
          playStorePackageFirstDownloadAt: null,
          playStorePackageRemovedEarlyAt: null,
          playStoreBuildTokenHash: null,
          playStoreBuildAttemptId: null,
          playStoreGithubRunId: null,
          playStoreCancelRequestedAt: null,
          playStorePreviousPackageObjectKey: null,
          playStorePreviousApplicationId: null,
          playStoreSigningSourceObjectKey: null,
          playStoreSigningSourceEncrypted: false,
          playStoreSigningVaultUploadObjectKey: null,
          playStoreSigningVaultUploadTokenHash: null,
          playStoreVersionName: build.app.playStoreBuildVersionName,
          playStoreVersionCode: build.app.playStoreBuildVersionCode,
          playStoreBuildVersionName: null,
          playStoreBuildVersionCode: null,
        })
        .where(
          and(
            eq(appRequestsTable.id, build.app.id),
            eq(appRequestsTable.playStoreBuildTokenHash, build.tokenHash),
            eq(appRequestsTable.playStoreStatus, "building"),
          ),
        )
        .returning({ id: appRequestsTable.id });
      completedNow = Boolean(completedApp);
    });
  } catch (error) {
    logger.error({ err: error, appRequestId: build.app.id }, "Could not finalize the Play Store build");
    res.status(409).json({ message: "The Play Store package could not be finalized." });
    return;
  }
  if (!completedNow) {
    res.json({ success: true });
    return;
  }
  await db
    .delete(uploadTicketsTable)
    .where(eq(uploadTicketsTable.tokenHash, build.vaultTicket.tokenHash));
  if (permanentVaultObjectKey !== build.vaultTicket.objectKey) {
    await deleteStoredObject(build.vaultTicket.objectKey).catch((error) =>
      logger.warn({ err: error, appRequestId: build.app.id }, "Could not remove temporary signing-key upload"),
    );
  }
  const obsoleteObjects = new Set([
    build.app.playStorePreviousPackageObjectKey,
    build.app.playStoreSigningSourceObjectKey,
  ]);
  obsoleteObjects.delete(build.ticket.objectKey);
  obsoleteObjects.delete(permanentVaultObjectKey);
  for (const objectKey of obsoleteObjects) {
    if (!objectKey) continue;
    await deleteStoredObject(objectKey).catch((error) =>
      logger.warn({ err: error, pin }, "Could not remove an old Play Store signing ZIP"),
    );
    await db.delete(uploadTicketsTable).where(eq(uploadTicketsTable.objectKey, objectKey));
  }
  res.json({ success: true });
});

router.post("/internal/playstore-requests/:pin/failed", async (req, res) => {
  const pin = String(req.params.pin);
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const build = await findPlayStoreBuild(pin, token);
  if (!build) {
    res.status(401).json({ message: "The package build link is invalid or expired." });
    return;
  }
  try {
    await deleteStoredObject(build.ticket.objectKey);
  } catch (error) {
    logger.warn({ err: error, pin }, "Could not remove a failed Play Store package upload");
  }
  await deleteStoredObject(build.vaultTicket.objectKey).catch((error) =>
    logger.warn(
      { err: error, appRequestId: build.app.id },
      "Could not remove a failed signing-key recovery upload",
    ),
  );
  const reportedError = req.body?.errorMessage;
  const safeValidationErrors = new Set([
    "Play Store package details are missing or invalid.",
    "The Play Store package name is missing.",
    "The Play Store package name is invalid.",
    "The Play Store version name is missing or invalid.",
    "The Play Store version code is missing or invalid.",
  ]);
  const safeVaultUploadError =
    typeof reportedError === "string" &&
    /^Signing-key recovery ZIP \(\d{1,12} bytes\) (?:exceeded the 12 MiB upload limit \(HTTP 413\)|was rejected with HTTP 413: Upload size \d{1,12} bytes exceeds the \d{1,12}-byte limit\.|was rejected with HTTP 413 despite being under the 12 MiB configured limit; check upload ticket\/proxy settings|upload failed with HTTP [1-5]\d{2}|upload did not receive an HTTP response \(curl exit \d+\))\.$/.test(
      reportedError,
    );
  const packageError =
    typeof reportedError === "string" &&
    (safeValidationErrors.has(reportedError) ||
      safeVaultUploadError ||
      /^Play Store package preparation failed during [A-Za-z0-9 _/-]+\. Check the private Actions run\.$/.test(
        reportedError,
      ))
      ? reportedError
      : "The package could not be prepared. Check the private GitHub Actions run for details.";
  const failedSteps = build.app.playStoreGithubRunId
    ? await getWorkflowFailedSteps(build.app.playStoreGithubRunId).catch(() => [])
    : [];
  await persistSystemLog({
    level: "error",
    message: "GitHub Play Store package workflow reported a failure.",
    stack: null,
    meta: {
      source: "github_actions",
      workflow: "playstore-package.yml",
      appRequestId: build.app.id,
      runId: build.app.playStoreGithubRunId,
      failureMessage: packageError,
      failedSteps,
    },
  });
  await db
    .update(appRequestsTable)
    .set({
      playStoreStatus: build.app.playStorePreviousPackageObjectKey ? "ready" : "failed",
      failedDataExpiresAt:
        build.app.status === "failed" &&
        !build.app.playStorePreviousPackageObjectKey
          ? failedAppDataExpiresAt()
          : null,
      playStorePackageObjectKey: build.app.playStorePreviousPackageObjectKey,
      playStoreApplicationId:
        build.app.playStoreApplicationId ??
        build.app.playStorePreviousApplicationId,
      playStorePreviousPackageObjectKey: null,
      playStorePreviousApplicationId: null,
      playStoreSigningSourceObjectKey:
        build.app.playStoreSigningSourceObjectKey ===
        build.app.playStorePreviousPackageObjectKey
          ? null
          : build.app.playStoreSigningSourceObjectKey,
      playStorePackageError: packageError,
      playStoreBuildTokenHash: null,
      playStoreBuildAttemptId: null,
      playStoreGithubRunId: null,
      playStoreCancelRequestedAt: null,
      playStoreSigningVaultUploadObjectKey: null,
      playStoreSigningVaultUploadTokenHash: null,
      playStoreBuildVersionName: null,
      playStoreBuildVersionCode: null,
    })
    .where(
      and(
        eq(appRequestsTable.id, build.app.id),
        eq(appRequestsTable.playStoreBuildTokenHash, build.tokenHash),
      ),
    );
  await db
    .delete(uploadTicketsTable)
    .where(eq(uploadTicketsTable.tokenHash, build.ticket.tokenHash));
  await db
    .delete(uploadTicketsTable)
    .where(eq(uploadTicketsTable.tokenHash, build.vaultTicket.tokenHash));
  res.json({ success: true });
});

export default router;
