import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { failedAppDataExpiresAt } from "../lib/failed-app-retention";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  AdminLoginBody,
  AdminLoginResponse,
  EnableAdminTotpBody,
  EnableAdminTotpResponse,
  GetAdminLoginOptionsResponse,
  CreateContactBody,
  CreateContactResponse,
  CreatePaymentMethodBody,
  CreatePaymentMethodResponse,
  DeleteAdminAppParams,
  DeleteContactResponse,
  DeletePaymentMethodResponse,
  ExtendAdminSessionResponse,
  GetAdminDashboardResponse,
  GetAdminGitHubActionsCapacityResponse,
  UpdateAdminGitHubActionsCapacityBody,
  GetAdminSessionResponse,
  GetAdminTotpSecurityResponse,
  ListAdminAppsQueryParams,
  ListAdminAppsResponse,
  ListAdminSystemLogsQueryParams,
  ListAdminSystemLogsResponse,
  ListContactsResponse,
  ListPaymentMethodsResponse,
  GetAdminStorageUsageResponse,
  GenerateAdminPlayStorePackageBody,
  GenerateAdminPlayStorePackageResponse,
  VerifyAdminPlayStoreSigningKeyResponse,
  RequestAdminPlayStoreSigningSourceUploadBody,
  RequestAdminPlayStoreSigningSourceUploadResponse,
  CompleteAdminPlayStoreSigningSourceUploadBody,
  CompleteAdminPlayStoreSigningSourceUploadResponse,
  ListAdminPlayStoreRequestsQueryParams,
  ListAdminPlayStoreRequestsResponse,
  CheckAdminPlayStorePackageNameBody,
  CheckAdminPlayStorePackageNameParams,
  CheckAdminPlayStorePackageNameResponse,
  ReleaseAdminPlayStorePackageNameBody,
  ReleaseAdminPlayStorePackageNameResponse,
  UpdateAdminAppBody,
  UpdateAdminAppParams,
  UpdateAdminAppResponse,
  UpdateAdminStorageLimitBody,
  UpdateAdminStorageLimitResponse,
  UpdateContactBody,
  UpdateContactParams,
  UpdateContactResponse,
  UpdatePaymentMethodBody,
  UpdatePaymentMethodParams,
  UpdatePaymentMethodResponse,
  ReplaceAdminTotpBody,
  ReplaceAdminTotpResponse,
  StartAdminTotpSetupBody,
  StartAdminTotpSetupResponse,
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import {
  adminUsersTable,
  adminSessionsTable,
  appRequestsTable,
  contactClicksTable,
  contactSettingsTable,
  paymentMethodsTable,
  playStorePackageNamesTable,
  playStorePackageVersionsTable,
  playStoreSigningVaultTable,
  requestPinRegistryTable,
  rateLimitsTable,
  systemLogsTable,
  uploadTicketsTable,
  visitorAnalyticsTable,
  publicDailyMetricsTable,
} from "@workspace/db/schema";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_IDLE_MS,
  ensureAdminSessionUser,
  readCookie,
  requireAdmin,
  requireAdminWithoutTouch,
} from "../lib/auth";
import { normalizeAdminSessionExpiry } from "../lib/admin-session-expiry";
import {
  allowRequest,
  clientAddress,
  keyedDigest,
  releaseOncePerWindow,
  sessionCookieOptions,
  tokenDigest,
  verifyCaptcha,
} from "../lib/security";
import { incrementPublicMetric } from "../lib/public-metrics";
import { suggestUniquePlayStorePackageName } from "../lib/play-store-package-names";
import { requestPinHash } from "../lib/play-store-signing-vault";
import {
  createTotpProvisioningUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  matchingTotpCounter,
} from "../lib/admin-totp";
import {
  isAppDownloadUnlocked,
  isDownloadFeeRequired,
} from "../lib/download-access";
import {
  createObjectKey,
  createUploadUrl,
  deleteStoredObject,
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
  compareVersionNames,
  decryptSigningVaultBundle,
  encryptSigningVaultBundle,
  isSigningBundleZip,
  normalizeCertificateSha256,
  signingVaultPinHash,
} from "../lib/play-store-signing-vault";
import { logger } from "../lib/logger";
import {
  dispatchPlayStoreBuild,
  getApkWorkflowRun,
  getGitHubActionsCapacity,
  findPlayStoreWorkflowRun,
  getPlayStoreWorkflowFailureStep,
  getPlayStoreWorkflowRun,
  listPlayStoreWorkflowRuns,
  publicUrl,
  publicUrlOrRelative,
  requestPlayStoreWorkflowCancellation,
  type PlayStoreWorkflowRun,
} from "../lib/builds";
import {
  getGitHubActionsIncludedMinutes,
  saveGitHubActionsIncludedMinutes,
} from "../lib/github-actions-settings";
import {
  APK_MIME,
  BUILD_UPLOAD_LIMIT,
  apkBuildConcurrencyLimit,
  processApkBuildQueue,
} from "../lib/apk-build-queue";
import { deleteBuildArtifact } from "../lib/github-artifacts";
import { finalizePlayStoreBuildCancellation } from "../lib/playstore-build-cancellation";
import {
  createUploadTicketWithCapacity,
  getStorageUsageSnapshot,
  StorageCapacityError,
  updateStorageLimitBytes,
  STORAGE_GB_BYTES,
} from "../lib/storage-capacity";

const router: IRouter = Router();
const queueAlias = sql.identifier("queue_requests");
const appsTableIdentifier = sql.identifier("web2app_app_requests");
const PLAY_STORE_PACKAGE_LIMIT = 350 * 1024 * 1024;
const PLAY_STORE_SIGNING_SOURCE_LIMIT = 12 * 1024 * 1024;
const PLAY_STORE_PROFILE_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
const PLAY_STORE_BUILD_UPLOAD_TTL_MS = 6 * 60 * 60 * 1000;
const PLAY_STORE_RUN_DISCOVERY_GRACE_MS = 10 * 60 * 1000;
const PLAY_STORE_MAX_BUILD_RUNTIME_MS = 90 * 60 * 1000;
const PLAY_STORE_PACKAGE_MIME: UploadMime = "application/zip";

function isUsableSigningBundle(encryptedBundle: Buffer): boolean {
  let bundle: Buffer | null = null;
  try {
    bundle = decryptSigningVaultBundle(encryptedBundle);
    return (
      bundle.length <= PLAY_STORE_SIGNING_SOURCE_LIMIT &&
      isSigningBundleZip(bundle)
    );
  } catch {
    return false;
  } finally {
    bundle?.fill(0);
  }
}

router.get("/admin/login-options", async (req, res) => {
  const [admin] = await db
    .select({ totpEnabled: adminUsersTable.totpEnabled })
    .from(adminUsersTable)
    .orderBy(asc(adminUsersTable.id))
    .limit(1);
  const [limits] = await db
    .select({ attempts: rateLimitsTable.attempts })
    .from(rateLimitsTable)
    .where(eq(rateLimitsTable.keyHash, keyedDigest(`admin-login:${clientAddress(req)}`)))
    .limit(1);
  res.setHeader("Cache-Control", "no-store");
  res.json(
    GetAdminLoginOptionsResponse.parse({
      totpEnabled: admin?.totpEnabled ?? false,
      captchaRequired: !admin?.totpEnabled || (limits?.attempts ?? 0) >= 3,
    }),
  );
});

async function consumeAdminTotpCounter(adminId: number, counter: number): Promise<boolean> {
  const updated = await db
    .update(adminUsersTable)
    .set({ totpLastCounter: counter })
    .where(
      and(
        eq(adminUsersTable.id, adminId),
        sql`(${adminUsersTable.totpLastCounter} IS NULL OR ${adminUsersTable.totpLastCounter} < ${counter})`,
      ),
    )
    .returning({ id: adminUsersTable.id });
  return updated.length === 1;
}

async function consumeAdminRecoveryCode(adminId: number, code: string): Promise<boolean> {
  const digest = hashRecoveryCode(code);
  if (!digest) return false;
  const updated = await db
    .update(adminUsersTable)
    .set({
      totpRecoveryCodeHashes: sql`array_remove(${adminUsersTable.totpRecoveryCodeHashes}, ${digest})`,
    })
    .where(
      and(
        eq(adminUsersTable.id, adminId),
        sql`${digest} = ANY(${adminUsersTable.totpRecoveryCodeHashes})`,
      ),
    )
    .returning({ id: adminUsersTable.id });
  return updated.length === 1;
}

async function verifyAdminTotpOrRecovery(
  adminId: number,
  encryptedSecret: string,
  code: string,
): Promise<boolean> {
  let counter: number | null = null;
  try {
    counter = matchingTotpCounter(decryptTotpSecret(encryptedSecret), code);
  } catch {
    return false;
  }
  if (counter !== null) return consumeAdminTotpCounter(adminId, counter);
  return consumeAdminRecoveryCode(adminId, code);
}

router.post("/admin/login", async (req, res) => {
  const input = AdminLoginBody.parse(req.body);
  const limiterKey = `admin-login:${clientAddress(req)}`;
  const rate = await allowRequest(limiterKey, 8, 15 * 60 * 1000, 15 * 60 * 1000);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds ?? 900));
    res.status(429).json({ message: "Too many sign-in attempts. Please wait and try again." });
    return;
  }

  const configuredLoginId = process.env.ADMIN_LOGIN_ID;
  if (!configuredLoginId) {
    res.status(503).json({
      message: "Admin sign-in is not configured. Please contact the site administrator.",
    });
    return;
  }
  const suppliedDigest = createHash("sha256").update(input.loginId).digest();
  const configuredDigest = createHash("sha256").update(configuredLoginId).digest();
  const loginIdMatches = timingSafeEqual(suppliedDigest, configuredDigest);

  const [storedAdmin] = await db
    .select({
      id: adminUsersTable.id,
      username: adminUsersTable.username,
      totpEnabled: adminUsersTable.totpEnabled,
      totpSecretEncrypted: adminUsersTable.totpSecretEncrypted,
    })
    .from(adminUsersTable)
    .orderBy(asc(adminUsersTable.id))
    .limit(1);
  const totpEnabled = storedAdmin?.totpEnabled ?? false;
  const captchaRequired = !totpEnabled || (rate.attempts ?? 0) >= 4;
  if (
    captchaRequired &&
    (!input.captchaId ||
      !input.captchaAnswer ||
      !(await verifyCaptcha(input.captchaId, input.captchaAnswer, true)))
  ) {
    res.status(401).json({ message: "Login ID or verification code is invalid." });
    return;
  }
  if (!loginIdMatches) {
    res.status(401).json({ message: "Login ID or verification code is invalid." });
    return;
  }

  const user = storedAdmin ?? await ensureAdminSessionUser();
  if (totpEnabled) {
    if (
      !input.authenticatorCode ||
      !storedAdmin?.totpSecretEncrypted ||
      !(await verifyAdminTotpOrRecovery(user.id, storedAdmin.totpSecretEncrypted, input.authenticatorCode))
    ) {
      res.status(401).json({ message: "Login ID or verification code is invalid." });
      return;
    }
  }

  await releaseOncePerWindow(limiterKey);
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + ADMIN_IDLE_MS);
  await db.insert(adminSessionsTable).values({
    tokenHash: tokenDigest(token),
    adminUserId: user.id,
    lastActivityAt: new Date(),
    expiresAt,
  });
  res.cookie(ADMIN_COOKIE_NAME, token, sessionCookieOptions(ADMIN_IDLE_MS));
  res.json(
    AdminLoginResponse.parse({
      authenticated: true,
      username: user.username,
      expiresAt,
    }),
  );
});

router.get("/admin/totp/security", requireAdmin, async (_req, res) => {
  const admin = res.locals.admin as { id: number };
  const [user] = await db
    .select({ enabled: adminUsersTable.totpEnabled })
    .from(adminUsersTable)
    .where(eq(adminUsersTable.id, admin.id))
    .limit(1);
  res.json(GetAdminTotpSecurityResponse.parse({ enabled: user?.enabled ?? false }));
});

router.post("/admin/totp/setup", requireAdmin, async (req, res) => {
  const input = StartAdminTotpSetupBody.parse(req.body ?? {});
  const admin = res.locals.admin as { id: number };
  const [user] = await db
    .select({
      username: adminUsersTable.username,
      totpEnabled: adminUsersTable.totpEnabled,
      totpSecretEncrypted: adminUsersTable.totpSecretEncrypted,
    })
    .from(adminUsersTable)
    .where(eq(adminUsersTable.id, admin.id))
    .limit(1);
  if (!user) {
    res.status(401).json({ message: "Admin sign-in required." });
    return;
  }
  if (user.totpEnabled) {
    if (!input.currentCode || !user.totpSecretEncrypted) {
      res.status(401).json({ message: "Enter your current authenticator or recovery code." });
      return;
    }
    if (!(await verifyAdminTotpOrRecovery(admin.id, user.totpSecretEncrypted, input.currentCode))) {
      res.status(401).json({ message: "The current authenticator or recovery code is invalid." });
      return;
    }
  }

  const secret = generateTotpSecret();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await db
    .update(adminUsersTable)
    .set({
      totpPendingSecretEncrypted: encryptTotpSecret(secret),
      totpPendingExpiresAt: expiresAt,
    })
    .where(eq(adminUsersTable.id, admin.id));
  res.setHeader("Cache-Control", "no-store");
  res.json(
    StartAdminTotpSetupResponse.parse({
      secret,
      otpauthUri: createTotpProvisioningUri(secret, user.username),
      expiresAt,
    }),
  );
});

async function finishAdminTotpEnrollment(
  adminId: number,
  code: string,
  replacing: boolean,
): Promise<string[] | null> {
  const now = new Date();
  const [user] = await db
    .select({
      totpEnabled: adminUsersTable.totpEnabled,
      pendingSecretEncrypted: adminUsersTable.totpPendingSecretEncrypted,
      pendingExpiresAt: adminUsersTable.totpPendingExpiresAt,
    })
    .from(adminUsersTable)
    .where(eq(adminUsersTable.id, adminId))
    .limit(1);
  if (
    !user ||
    user.totpEnabled !== replacing ||
    !user.pendingSecretEncrypted ||
    !user.pendingExpiresAt ||
    user.pendingExpiresAt <= now
  ) {
    return null;
  }
  let secret: string;
  try {
    secret = decryptTotpSecret(user.pendingSecretEncrypted);
  } catch {
    return null;
  }
  const counter = matchingTotpCounter(secret, code);
  if (counter === null) return null;

  const recoveryCodes = generateRecoveryCodes();
  const recoveryHashes = recoveryCodes.map(hashRecoveryCode);
  const saved = await db
    .update(adminUsersTable)
    .set({
      totpEnabled: true,
      totpSecretEncrypted: user.pendingSecretEncrypted,
      totpPendingSecretEncrypted: null,
      totpPendingExpiresAt: null,
      totpLastCounter: counter,
      totpRecoveryCodeHashes: recoveryHashes,
    })
    .where(
      and(
        eq(adminUsersTable.id, adminId),
        eq(adminUsersTable.totpEnabled, replacing),
        eq(adminUsersTable.totpPendingSecretEncrypted, user.pendingSecretEncrypted),
        gt(adminUsersTable.totpPendingExpiresAt, now),
      ),
    )
    .returning({ id: adminUsersTable.id });
  return saved.length === 1 ? recoveryCodes : null;
}

async function respondWithTotpEnrollment(
  req: Request,
  res: Response,
  replacing: boolean,
) {
  const bodySchema = replacing ? ReplaceAdminTotpBody : EnableAdminTotpBody;
  const input = bodySchema.parse(req.body);
  const admin = res.locals.admin as { id: number; tokenHash: string };
  const recoveryCodes = await finishAdminTotpEnrollment(admin.id, input.code, replacing);
  if (!recoveryCodes) {
    res.status(400).json({
      message: "That code could not be verified. Check the app time and try again.",
    });
    return;
  }
  await db
    .delete(adminSessionsTable)
    .where(and(eq(adminSessionsTable.adminUserId, admin.id), ne(adminSessionsTable.tokenHash, admin.tokenHash)));
  res.setHeader("Cache-Control", "no-store");
  const responseSchema = replacing ? ReplaceAdminTotpResponse : EnableAdminTotpResponse;
  res.json(responseSchema.parse({ enabled: true, recoveryCodes }));
}

router.post("/admin/totp/enable", requireAdmin, async (req, res) => {
  await respondWithTotpEnrollment(req, res, false);
});

router.post("/admin/totp/replace", requireAdmin, async (req, res) => {
  await respondWithTotpEnrollment(req, res, true);
});

router.get("/admin/session", requireAdmin, (_req, res) => {
  const admin = res.locals.admin as {
    username: string;
    expiresAt: Date;
  };
  res.setHeader("Cache-Control", "no-store");
  res.json(
    GetAdminSessionResponse.parse({
      authenticated: true,
      username: admin.username,
      expiresAt: admin.expiresAt,
    }),
  );
});

router.post(
  "/admin/session/extend",
  requireAdminWithoutTouch,
  async (req, res): Promise<void> => {
    const admin = res.locals.admin as {
      username: string;
      tokenHash: string;
    };
    const now = new Date();
    const [session] = await db
      .update(adminSessionsTable)
      .set({
        lastActivityAt: now,
        expiresAt: sql`${adminSessionsTable.expiresAt} + interval '15 minutes'`,
      })
      .where(
        and(
          eq(adminSessionsTable.tokenHash, admin.tokenHash),
          gt(adminSessionsTable.expiresAt, now),
        ),
      )
      .returning({ expiresAt: adminSessionsTable.expiresAt });
    const token = readCookie(req, ADMIN_COOKIE_NAME);
    if (!session || !token) {
      res.clearCookie(ADMIN_COOKIE_NAME, sessionCookieOptions(0));
      res.status(401).json({ message: "Admin session expired." });
      return;
    }
    const expiresAt = normalizeAdminSessionExpiry(session.expiresAt);
    res.cookie(
      ADMIN_COOKIE_NAME,
      token,
      sessionCookieOptions(Math.max(0, expiresAt.getTime() - Date.now())),
    );
    res.setHeader("Cache-Control", "no-store");
    res.json(
      ExtendAdminSessionResponse.parse({
        authenticated: true,
        username: admin.username,
        expiresAt,
      }),
    );
  },
);

router.post("/admin/logout", requireAdmin, async (_req, res) => {
  const admin = res.locals.admin as { tokenHash: string };
  await db.delete(adminSessionsTable).where(eq(adminSessionsTable.tokenHash, admin.tokenHash));
  res.clearCookie(ADMIN_COOKIE_NAME, sessionCookieOptions(0));
  res.json({ success: true });
});

router.get("/admin/dashboard", requireAdmin, async (_req, res) => {
  const now = new Date();
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(startOfDay);
    day.setUTCDate(day.getUTCDate() - (6 - index));
    return day.toISOString().slice(0, 10);
  });
  const [
    visitors,
    returning,
    apps,
    building,
    ready,
    unlocked,
    playStore,
    activityRows,
  ] = await Promise.all([
    db
      .select({ value: sql<number>`count(distinct ${visitorAnalyticsTable.ipHash})` })
      .from(visitorAnalyticsTable)
      .where(gte(visitorAnalyticsTable.visitedAt, startOfDay)),
    db
      .select({ value: sql<number>`count(distinct ${visitorAnalyticsTable.ipHash})` })
      .from(visitorAnalyticsTable)
      .where(
        and(
          gte(visitorAnalyticsTable.visitedAt, startOfDay),
          eq(visitorAnalyticsTable.isReturning, true),
        ),
      ),
    db.select({ value: count() }).from(appRequestsTable),
    db
      .select({ value: count() })
      .from(appRequestsTable)
      .where(sql`${appRequestsTable.status} in ('queued', 'building')`),
    db
      .select({ value: count() })
      .from(appRequestsTable)
      .where(eq(appRequestsTable.status, "ready")),
    db
      .select({ value: count() })
      .from(appRequestsTable)
      .where(eq(appRequestsTable.isUnlocked, true)),
    db
      .select({ value: count() })
      .from(contactClicksTable)
      .where(eq(contactClicksTable.category, "playstore_publishing")),
    db
      .select({
        day: publicDailyMetricsTable.day,
        appRequests: publicDailyMetricsTable.appRequests,
        successfulBuilds: publicDailyMetricsTable.successfulBuilds,
        apkDownloads: publicDailyMetricsTable.apkDownloads,
      })
      .from(publicDailyMetricsTable)
      .where(
        and(
          gte(publicDailyMetricsTable.day, activityDays[0]),
          lte(publicDailyMetricsTable.day, activityDays[activityDays.length - 1]),
        ),
      )
      .orderBy(asc(publicDailyMetricsTable.day)),
  ]);
  const activityByDay = new Map(activityRows.map((row) => [row.day, row]));
  res.json(
    GetAdminDashboardResponse.parse({
      dailyVisitors: Number(visitors[0]?.value ?? 0),
      returningVisitors: Number(returning[0]?.value ?? 0),
      totalApps: Number(apps[0]?.value ?? 0),
      buildsInProgress: Number(building[0]?.value ?? 0),
      readyApps: Number(ready[0]?.value ?? 0),
      unlockedApps: Number(unlocked[0]?.value ?? 0),
      playStoreInquiries: Number(playStore[0]?.value ?? 0),
      activity: activityDays.map((day) => {
        const totals = activityByDay.get(day);
        return {
          day,
          appRequests: Number(totals?.appRequests ?? 0),
          successfulBuilds: Number(totals?.successfulBuilds ?? 0),
          apkDownloads: Number(totals?.apkDownloads ?? 0),
        };
      }),
    }),
  );
});

async function adminGitHubActionsCapacityPayload() {
  const configuredIncludedMinutes = await getGitHubActionsIncludedMinutes();
  const [capacity, queuedBuilds, waitingForRunner, runningBuilds] =
    await Promise.all([
      getGitHubActionsCapacity(configuredIncludedMinutes),
      db
        .select({ value: count() })
        .from(appRequestsTable)
        .where(
          and(
            eq(appRequestsTable.status, "queued"),
            isNull(appRequestsTable.githubBuildDispatchedAt),
          ),
        ),
      db
        .select({ value: count() })
        .from(appRequestsTable)
        .where(
          and(
            eq(appRequestsTable.status, "queued"),
            sql`${appRequestsTable.githubBuildDispatchedAt} IS NOT NULL`,
          ),
        ),
      db
        .select({ value: count() })
        .from(appRequestsTable)
        .where(eq(appRequestsTable.status, "building")),
    ]);
  return GetAdminGitHubActionsCapacityResponse.parse({
    ...capacity,
    queuedBuilds: Number(queuedBuilds[0]?.value ?? 0),
    waitingForRunner: Number(waitingForRunner[0]?.value ?? 0),
    runningBuilds: Number(runningBuilds[0]?.value ?? 0),
  });
}

router.get("/admin/github-actions-capacity", requireAdmin, async (_req, res) => {
  res.json(await adminGitHubActionsCapacityPayload());
});

router.put("/admin/github-actions-capacity", requireAdmin, async (req, res) => {
  const input = UpdateAdminGitHubActionsCapacityBody.parse(req.body);
  await saveGitHubActionsIncludedMinutes(input.includedMinutes);
  res.json(await adminGitHubActionsCapacityPayload());
});

function adminStorageUsagePayload(snapshot: Awaited<ReturnType<typeof getStorageUsageSnapshot>>) {
  return {
    limitBytes: snapshot.limitBytes,
    usedBytes: snapshot.usedBytes,
    reservedBytes: snapshot.reservedBytes,
    availableBytes: snapshot.availableBytes,
    isOverLimit: snapshot.isOverLimit,
    checkedAt: snapshot.checkedAt,
    lastError: snapshot.lastError,
    evictedApps: snapshot.evictedApps,
  };
}

router.get("/admin/storage", requireAdmin, async (_req, res) => {
  try {
    const snapshot = await getStorageUsageSnapshot();
    res.json(GetAdminStorageUsageResponse.parse(adminStorageUsagePayload(snapshot)));
  } catch (error) {
    logger.error({ err: error }, "Admin could not read object storage usage");
    res.status(503).json({
      message:
        error instanceof StorageCapacityError
          ? error.message
          : "Storage usage is temporarily unavailable.",
    });
  }
});

router.put("/admin/storage", requireAdmin, async (req, res) => {
  const input = UpdateAdminStorageLimitBody.parse(req.body);
  try {
    const snapshot = await updateStorageLimitBytes(
      Math.round(input.limitGb * STORAGE_GB_BYTES),
    );
    res.json(
      UpdateAdminStorageLimitResponse.parse(adminStorageUsagePayload(snapshot)),
    );
  } catch (error) {
    logger.error({ err: error }, "Admin could not update the storage limit");
    res.status(503).json({
      message:
        error instanceof StorageCapacityError
          ? error.message
          : "Storage limit could not be updated right now.",
    });
  }
});

router.get("/admin/apps", requireAdmin, async (req, res) => {
  const params = ListAdminAppsQueryParams.parse(req.query);
  const downloadFeeRequired = await isDownloadFeeRequired();
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize ?? 20)));
  const now = new Date();
  const filters = and(
    params.queueOnly
      ? and(
          inArray(appRequestsTable.status, ["queued", "building"]),
          gt(appRequestsTable.expiresAt, now),
        )
      : undefined,
    params.status === "expired"
      ? lte(appRequestsTable.expiresAt, now)
      : params.status
        ? and(
            eq(appRequestsTable.status, params.status),
            gt(appRequestsTable.expiresAt, now),
          )
        : undefined,
    params.pin ? eq(appRequestsTable.pin, params.pin) : undefined,
  );
  const queueNumber = sql<number | null>`
    CASE
      WHEN ${appsTableIdentifier}.${sql.identifier("status")} IN ('queued', 'building') THEN (
        SELECT COUNT(*)::int
        FROM ${appRequestsTable} AS ${queueAlias}
        WHERE ${queueAlias}.${sql.identifier("status")} IN ('queued', 'building')
          AND ${queueAlias}.${sql.identifier("expires_at")} > ${now}
          AND (
            ${queueAlias}.${sql.identifier("build_queue_entered_at")} <
              ${appsTableIdentifier}.${sql.identifier("build_queue_entered_at")}
            OR (
              ${queueAlias}.${sql.identifier("build_queue_entered_at")} =
                ${appsTableIdentifier}.${sql.identifier("build_queue_entered_at")}
              AND ${queueAlias}.${sql.identifier("id")} <=
                ${appsTableIdentifier}.${sql.identifier("id")}
            )
          )
      )
      ELSE NULL
    END
  `;
  const ordering = params.queueOnly
    ? [asc(appRequestsTable.buildQueueEnteredAt), asc(appRequestsTable.id)]
    : [desc(appRequestsTable.createdAt), desc(appRequestsTable.id)];
  const [rows, totalRows] = await Promise.all([
    db
      .select({
        pin: appRequestsTable.pin,
        appName: appRequestsTable.appName,
        websiteUrl: appRequestsTable.websiteUrl,
        countryCode: appRequestsTable.countryCode,
        status: appRequestsTable.status,
        isUnlocked: appRequestsTable.isUnlocked,
        createdAt: appRequestsTable.createdAt,
        buildQueueEnteredAt: appRequestsTable.buildQueueEnteredAt,
        buildError: appRequestsTable.buildError,
        githubBuildDispatchedAt: appRequestsTable.githubBuildDispatchedAt,
        githubBuildStartedAt: appRequestsTable.githubBuildStartedAt,
        downloadCount: appRequestsTable.successfulDownloadCount,
        expiresAt: appRequestsTable.expiresAt,
        profileExpiresAt: sql<Date>`COALESCE(
          ${appRequestsTable.playStoreProfileExpiresAt},
          ${appRequestsTable.createdAt} + INTERVAL '14 days'
        )`,
        playStoreStatus: appRequestsTable.playStoreStatus,
        playStorePackageGeneratedAt: appRequestsTable.playStorePackageGeneratedAt,
        signingSourceAvailable: sql<boolean>`(
          ${appRequestsTable.playStoreSigningSourceObjectKey} IS NOT NULL
          OR ${appRequestsTable.playStorePackageObjectKey} IS NOT NULL
          OR EXISTS (
            SELECT 1
            FROM ${playStoreSigningVaultTable}
            WHERE ${playStoreSigningVaultTable.appRequestId} = ${appRequestsTable.id}
          )
        )`,
        queueNumber,
      })
      .from(appRequestsTable)
      .where(filters)
      .orderBy(...ordering)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(appRequestsTable).where(filters),
  ]);
  res.json(
    ListAdminAppsResponse.parse({
      items: rows.map((app) => ({
        ...app,
        isUnlocked: isAppDownloadUnlocked(app.isUnlocked, downloadFeeRequired),
        status: app.expiresAt <= now ? "expired" : app.status,
        createdAt: toIsoTimestamp(app.createdAt),
        buildQueueEnteredAt: toIsoTimestamp(app.buildQueueEnteredAt),
        expiresAt: toIsoTimestamp(app.expiresAt),
        profileExpiresAt: toIsoTimestamp(app.profileExpiresAt),
        githubBuildDispatchedAt: app.githubBuildDispatchedAt
          ? toIsoTimestamp(app.githubBuildDispatchedAt)
          : null,
        githubBuildStartedAt: app.githubBuildStartedAt
          ? toIsoTimestamp(app.githubBuildStartedAt)
          : null,
        playStorePackageGeneratedAt: app.playStorePackageGeneratedAt
          ? toIsoTimestamp(app.playStorePackageGeneratedAt)
          : null,
      })),
      page,
      pageSize,
      total: Number(totalRows[0]?.value ?? 0),
      apkConcurrencyLimit: apkBuildConcurrencyLimit(),
    }),
  );
});

router.post("/admin/apps/:pin/restart", requireAdmin, async (req, res): Promise<void> => {
  const params = DeleteAdminAppParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ message: "The app request PIN is invalid." });
    return;
  }

  const [app] = await db
    .select()
    .from(appRequestsTable)
    .where(eq(appRequestsTable.pin, params.data.pin))
    .limit(1);
  if (!app) {
    res.status(404).json({ message: "App request not found." });
    return;
  }

  const now = new Date();
  if (app.expiresAt <= now) {
    res.status(410).json({
      message: "This PIN has expired and cannot be restarted.",
    });
    return;
  }
  if (app.status !== "failed") {
    res.status(409).json({
      message: "Only a failed APK build can be restarted.",
    });
    return;
  }
  if (app.failedDataExpiresAt && app.failedDataExpiresAt <= now) {
    res.status(410).json({
      message: "The 48-hour restart window has passed; this failed request is being cleaned up.",
    });
    return;
  }

  if (app.githubRunId) {
    let previousRun;
    try {
      previousRun = await getApkWorkflowRun(app.githubRunId);
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: app.id, runId: app.githubRunId },
        "Could not verify the previous APK workflow before restart",
      );
      res.status(503).json({
        message:
          "GitHub could not confirm the previous build status. Refresh and try again.",
      });
      return;
    }
    if (
      previousRun?.status === "queued" ||
      previousRun?.status === "in_progress"
    ) {
      res.status(409).json({
        message:
          "The previous GitHub build is still active. Refresh the request before restarting.",
      });
      return;
    }
  }

  if (app.logoObjectKey) {
    let logoExists = false;
    try {
      logoExists =
        isValidObjectKey(app.logoObjectKey) &&
        (await storedObjectExists(app.logoObjectKey));
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: app.id },
        "Could not verify the saved app logo before APK restart",
      );
      res.status(503).json({
        message:
          "Saved app files could not be checked right now. No build was started.",
      });
      return;
    }
    if (!logoExists) {
      res.status(409).json({
        message:
          "The saved logo is no longer available, so this request cannot be restarted without uploading it again.",
      });
      return;
    }
  }

  if (app.buildUploadObjectKey && isValidObjectKey(app.buildUploadObjectKey)) {
    try {
      await deleteStoredObject(app.buildUploadObjectKey);
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: app.id },
        "Could not remove the previous partial APK before restart",
      );
      res.status(503).json({
        message: "The previous partial build file could not be cleared. No restart was started; try again shortly.",
      });
      return;
    }
  }

  const objectKey = createObjectKey(APK_MIME);
  const placeholderToken = randomBytes(32).toString("hex");
  try {
    await createUploadTicketWithCapacity({
      tokenHash: tokenDigest(placeholderToken),
      objectKey,
      contentType: APK_MIME,
      sizeBytes: BUILD_UPLOAD_LIMIT,
      purpose: "apk_build",
      expiresAt: app.expiresAt,
    });
  } catch (error) {
    logger.error(
      { err: error, appRequestId: app.id },
      "Could not reserve storage for an admin APK restart",
    );
    res.status(error instanceof StorageCapacityError ? 507 : 503).json({
      message:
        error instanceof StorageCapacityError
          ? error.message
          : "Storage is temporarily unavailable. No build was started.",
    });
    return;
  }

  let requeued = false;
  try {
    const [updated] = await db
      .update(appRequestsTable)
      .set({
        status: "queued",
        failedDataExpiresAt: null,
        buildQueueEnteredAt: now,
        buildUploadObjectKey: objectKey,
        githubRunId: null,
        githubBuildDispatchedAt: null,
        githubBuildStartedAt: null,
        githubArtifactId: null,
        apkObjectKey: null,
        buildError: null,
      })
      .where(
        and(
          eq(appRequestsTable.pin, params.data.pin),
          eq(appRequestsTable.status, "failed"),
          gt(appRequestsTable.expiresAt, now),
        ),
      )
      .returning({ id: appRequestsTable.id });
    requeued = Boolean(updated);
    if (updated) {
      await db
        .update(requestPinRegistryTable)
        .set({ buildState: "queued" })
        .where(
          eq(
            requestPinRegistryTable.pinHash,
            requestPinHash(params.data.pin),
          ),
        );
    }
  } catch (error) {
    logger.error(
      { err: error, appRequestId: app.id },
      "Could not requeue the failed APK request",
    );
  }

  if (!requeued) {
    await db
      .delete(uploadTicketsTable)
      .where(eq(uploadTicketsTable.objectKey, objectKey))
      .catch((error) =>
        logger.warn(
          { err: error, appRequestId: app.id },
          "Could not release an unused APK restart reservation",
        ),
      );
    res.status(409).json({
      message:
        "This request changed while it was being restarted. Refresh the app request and try again.",
    });
    return;
  }

  logger.info(
    { appRequestId: app.id, pin: app.pin },
    "Admin restarted a failed APK build using its saved request data",
  );
  void processApkBuildQueue().catch((error) =>
    logger.warn(
      { err: error, appRequestId: app.id },
      "APK restart was queued, but immediate queue processing failed",
    ),
  );
  res.json({ success: true });
});

function playStoreProfileExpiry(
  createdAt: Date,
  storedExpiry: Date | null,
): Date {
  return storedExpiry ?? new Date(createdAt.getTime() + 14 * 24 * 60 * 60 * 1000);
}

function toIsoTimestamp(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) {
    throw new Error("The database returned an invalid app request timestamp.");
  }
  return date.toISOString();
}

function adminPlayStoreRequestPayload(
  app: {
  id: number;
  pin: string;
  appName: string;
  websiteUrl: string;
  themeColor: string;
  logoRatio: string;
  logoObjectKey: string | null;
  selectedLanguages: string[];
  defaultLanguage: string;
  status: string;
  expiresAt: Date;
  createdAt: Date;
  playStoreProfileExpiresAt: Date | null;
  playStoreStatus: string;
  playStoreApplicationId: string | null;
  playStorePackageObjectKey: string | null;
  playStoreSigningSourceObjectKey: string | null;
  playStorePackageError: string | null;
  playStorePackageGeneratedAt: Date | null;
  playStorePackageFirstDownloadAt: Date | null;
  playStorePackageRemovedEarlyAt: Date | null;
  playStoreVersionName: string | null;
  playStoreVersionCode: number | null;
  playStoreCancelRequestedAt: Date | null;
},
  keyVaultAvailable = false,
) {
  const packageExpiresAt =
    app.playStoreStatus === "ready" || app.playStoreStatus === "expired"
      ? new Date(
          (app.playStorePackageFirstDownloadAt ??
            app.playStorePackageGeneratedAt ??
            app.createdAt).getTime() +
            (app.playStorePackageFirstDownloadAt
              ? 2 * 60 * 60 * 1000
              : 3 * 24 * 60 * 60 * 1000),
        ).toISOString()
      : null;
  return {
    pin: app.pin,
    appName: app.appName,
    websiteUrl: app.websiteUrl,
    themeColor: app.themeColor,
    logoRatio: app.logoRatio,
    logoUrl: app.logoObjectKey
      ? publicUrlOrRelative(`/api/admin/playstore-requests/${app.pin}/logo`)
      : null,
    selectedLanguages: app.selectedLanguages,
    defaultLanguage: app.defaultLanguage,
    status: app.status,
    customerExpiresAt: app.expiresAt.toISOString(),
    profileExpiresAt: playStoreProfileExpiry(
      app.createdAt,
      app.playStoreProfileExpiresAt,
    ).toISOString(),
    packageStatus: app.playStoreStatus,
    applicationId: app.playStoreApplicationId ?? "",
    signingSourceAvailable: Boolean(
      app.playStoreSigningSourceObjectKey || app.playStorePackageObjectKey || keyVaultAvailable,
    ),
    keyVaultAvailable,
    versionName: app.playStoreVersionName,
    versionCode: app.playStoreVersionCode,
    packageError: app.playStorePackageError,
    packageGeneratedAt: app.playStorePackageGeneratedAt?.toISOString() ?? null,
    packageExpiresAt,
    packageRemovedEarlyAt: app.playStorePackageRemovedEarlyAt?.toISOString() ?? null,
    cancellationRequested: Boolean(app.playStoreCancelRequestedAt),
  };
}

async function hasSavedPlayStoreVault(
  pin: string,
  expectedAppRequestId?: number,
): Promise<boolean> {
  try {
    const pinHash = signingVaultPinHash(pin);
    const [vault] = await db
      .select({
        pinHash: playStoreSigningVaultTable.pinHash,
        appRequestId: playStoreSigningVaultTable.appRequestId,
        objectKey: playStoreSigningVaultTable.objectKey,
      })
      .from(playStoreSigningVaultTable)
      .where(eq(playStoreSigningVaultTable.pinHash, pinHash))
      .limit(1);
    if (!vault || (expectedAppRequestId !== undefined && vault.appRequestId !== expectedAppRequestId)) {
      return false;
    }
    if (!(await storedObjectExists(vault.objectKey))) return false;
    const encryptedBundle = await readStoredObjectBuffer(
      vault.objectKey,
      PLAY_STORE_SIGNING_SOURCE_LIMIT + 128,
    );
    return isUsableSigningBundle(encryptedBundle);
  } catch (error) {
    logger.warn(
      { err: error, ...(expectedAppRequestId === undefined ? {} : { appRequestId: expectedAppRequestId }) },
      "Could not verify saved Play Store signing-key availability",
    );
    return false;
  }
}

const retainedPlayStoreProfile = sql`COALESCE(
  ${appRequestsTable.playStoreProfileExpiresAt},
  ${appRequestsTable.createdAt} + INTERVAL '14 days'
) > CURRENT_TIMESTAMP`;

function playStoreWorkflowOutcomeMessage(
  conclusion: string | null,
  failedStep: string | null,
): string {
  const stepText = failedStep ? ` during "${failedStep}"` : "";
  let outcomeText: string;
  switch (conclusion) {
    case "failure":
      outcomeText = `GitHub Actions reports that the build failed${stepText}`;
      break;
    case "cancelled":
      outcomeText = "GitHub Actions reports that the build was cancelled";
      break;
    case "timed_out":
      outcomeText = `GitHub Actions reports that the build timed out${stepText}`;
      break;
    case "action_required":
      outcomeText = "GitHub Actions stopped because a required action is pending";
      break;
    case "skipped":
      outcomeText = "GitHub Actions skipped this build";
      break;
    case "neutral":
      outcomeText = "GitHub Actions finished this build without a success result";
      break;
    case "stale":
      outcomeText = "GitHub Actions marked this build as stale";
      break;
    default:
      outcomeText = `GitHub Actions ended this build with outcome "${conclusion ?? "unknown"}"`;
  }
  return `${outcomeText}. Any previous ready ZIP and saved signing key were kept. You can retry the build.`;
}

async function currentPlayStoreApp(
  app: typeof appRequestsTable.$inferSelect,
): Promise<typeof appRequestsTable.$inferSelect> {
  const [current] = await db
    .select()
    .from(appRequestsTable)
    .where(eq(appRequestsTable.id, app.id))
    .limit(1);
  return current ?? app;
}

async function finalizeUnsuccessfulPlayStoreBuild(
  app: typeof appRequestsTable.$inferSelect,
  buildTokenHash: string,
  packageError: string,
): Promise<typeof appRequestsTable.$inferSelect> {
  const finalized = await finalizePlayStoreBuildCancellation({
    appRequestId: app.id,
    buildTokenHash,
    packageError,
  });
  return finalized.app ?? currentPlayStoreApp(app);
}

async function reconcilePlayStoreBuild(
  initialApp: typeof appRequestsTable.$inferSelect,
  workflowRuns: PlayStoreWorkflowRun[],
): Promise<typeof appRequestsTable.$inferSelect> {
  const buildTokenHash = initialApp.playStoreBuildTokenHash;
  if (
    initialApp.playStoreStatus !== "building" ||
    !buildTokenHash
  ) {
    return initialApp;
  }

  let app = initialApp;
  let run = app.playStoreGithubRunId
    ? workflowRuns.find((item) => item.id === app.playStoreGithubRunId) ?? null
    : null;
  if (!run && app.playStoreGithubRunId) {
    run = await getPlayStoreWorkflowRun(app.playStoreGithubRunId);
  }
  if (!run && app.playStoreBuildAttemptId) {
    const expectedTitle = `Prepare Play Store package ${app.playStoreBuildAttemptId}`;
    run = workflowRuns.find((item) => item.displayTitle === expectedTitle) ?? null;
  }
  if (!run) {
    const [ticket] = await db
      .select({ createdAt: uploadTicketsTable.createdAt })
      .from(uploadTicketsTable)
      .where(
        and(
          eq(uploadTicketsTable.tokenHash, buildTokenHash),
          eq(uploadTicketsTable.purpose, "play_store_package"),
        ),
      )
      .limit(1);
    if (
      ticket &&
      Date.now() - ticket.createdAt.getTime() >=
        PLAY_STORE_RUN_DISCOVERY_GRACE_MS
    ) {
      return finalizeUnsuccessfulPlayStoreBuild(
        app,
        buildTokenHash,
        "GitHub did not create a matching Play Store run within 10 minutes. The stale build state was cleared; check repository_dispatch permissions and workflow availability. Any previous ready ZIP and saved signing key were kept.",
      );
    }
    return app;
  }

  if (!app.playStoreGithubRunId && app.playStoreBuildAttemptId) {
    const [registered] = await db
      .update(appRequestsTable)
      .set({ playStoreGithubRunId: run.id })
      .where(
        and(
          eq(appRequestsTable.id, app.id),
          eq(appRequestsTable.playStoreStatus, "building"),
          eq(
            appRequestsTable.playStoreBuildAttemptId,
            app.playStoreBuildAttemptId,
          ),
          eq(
            appRequestsTable.playStoreBuildTokenHash,
            buildTokenHash,
          ),
        ),
      )
      .returning();
    if (registered) {
      app = registered;
    } else {
      app = await currentPlayStoreApp(app);
    }
  }

  if (app.playStoreStatus !== "building") return app;

  const startedAtMs = Date.parse(run.createdAt);
  const runAgeMs = Date.now() - startedAtMs;
  const exceededRuntime =
    Number.isFinite(startedAtMs) &&
    runAgeMs >= PLAY_STORE_MAX_BUILD_RUNTIME_MS;

  if (run.status !== "completed") {
    if (
      run.status === "queued" &&
      !app.playStoreCancelRequestedAt &&
      app.playStorePackageError !==
        "GitHub Actions has queued this build; it has not started yet and will be checked automatically."
    ) {
      const [updated] = await db
        .update(appRequestsTable)
        .set({
          playStorePackageError:
            "GitHub Actions has queued this build; it has not started yet and will be checked automatically.",
        })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreStatus, "building"),
            eq(appRequestsTable.playStoreBuildTokenHash, buildTokenHash),
          ),
        )
        .returning();
      app = updated ?? (await currentPlayStoreApp(app));
    }
    if (
      run.status === "in_progress" &&
      app.playStorePackageError ===
        "GitHub Actions has queued this build; it has not started yet and will be checked automatically."
    ) {
      const [updated] = await db
        .update(appRequestsTable)
        .set({ playStorePackageError: null })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreStatus, "building"),
            eq(appRequestsTable.playStoreBuildTokenHash, buildTokenHash),
          ),
        )
        .returning();
      if (updated) app = updated;
    }
    if (
      !exceededRuntime ||
      app.playStoreCancelRequestedAt ||
      app.playStorePackageError?.startsWith(
        "Automatic stop could not be confirmed after the 90-minute limit.",
      )
    ) {
      return app;
    }

    try {
      const cancellation = await requestPlayStoreWorkflowCancellation(run.id);
      if (cancellation.kind === "requested") {
        const [updated] = await db
          .update(appRequestsTable)
          .set({
            playStoreCancelRequestedAt: new Date(),
            playStorePackageError:
              "Build exceeded the 90-minute safety limit. GitHub accepted an automatic stop request; waiting for its final status. The previous ZIP and saved signing key are untouched.",
          })
          .where(
            and(
              eq(appRequestsTable.id, app.id),
              eq(appRequestsTable.playStoreStatus, "building"),
              eq(appRequestsTable.playStoreBuildTokenHash, buildTokenHash),
            ),
          )
          .returning();
        return updated ?? currentPlayStoreApp(app);
      }
      run = cancellation.run;
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: app.id, runId: run.id },
        "Could not automatically stop a Play Store build that exceeded its time limit",
      );
      const [updated] = await db
        .update(appRequestsTable)
        .set({
          playStorePackageError:
            "Automatic stop could not be confirmed after the 90-minute limit. GitHub still reports the run as active; use Stop to retry. The previous ZIP and signing key are untouched.",
        })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreStatus, "building"),
            eq(appRequestsTable.playStoreBuildTokenHash, buildTokenHash),
          ),
        )
        .returning();
      return updated ?? currentPlayStoreApp(app);
    }
  }
  if (run.status !== "completed") return app;
  if (run.conclusion === "success") {
    return finalizeUnsuccessfulPlayStoreBuild(
      app,
      buildTokenHash,
      "GitHub Actions reported success, but the app never confirmed that the package and signing-key backup were saved. The unconfirmed ZIP was discarded; any previous ready ZIP and saved signing key were kept. Check the completion callback before retrying.",
    );
  }

  let failedStep: string | null = null;
  if (run.conclusion === "failure" || run.conclusion === "timed_out") {
    try {
      failedStep = await getPlayStoreWorkflowFailureStep(run.id);
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: app.id, runId: run.id },
        "Could not read failed Play Store workflow step details",
      );
    }
  }

  const automaticStopConfirmed =
    run.conclusion === "cancelled" &&
    (app.playStorePackageError?.startsWith(
      "Build exceeded the 90-minute safety limit.",
    ) ||
      (exceededRuntime && !app.playStoreCancelRequestedAt));
  const packageError =
    automaticStopConfirmed && run.conclusion === "cancelled"
      ? "GitHub confirmed cancellation after the 90-minute safety limit. Any previous ready ZIP and saved signing key were kept. You can retry the build."
      : playStoreWorkflowOutcomeMessage(run.conclusion, failedStep);
  return finalizeUnsuccessfulPlayStoreBuild(app, buildTokenHash, packageError);
}

router.get("/admin/playstore-requests", requireAdmin, async (req, res) => {
  const params = ListAdminPlayStoreRequestsQueryParams.parse(req.query);
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize ?? 20)));
  const filters = and(
    retainedPlayStoreProfile,
    sql`${appRequestsTable.playStoreStatus} <> 'available'`,
  );
  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(appRequestsTable)
      .where(filters)
      .orderBy(desc(appRequestsTable.createdAt), desc(appRequestsTable.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(appRequestsTable).where(filters),
  ]);
  let reconciledRows = rows;
  if (rows.some((row) => row.playStoreStatus === "building")) {
    try {
      const workflowRuns = await listPlayStoreWorkflowRuns();
      reconciledRows = await Promise.all(
        rows.map(async (row) => {
          if (row.playStoreStatus !== "building") return row;
          try {
            return await reconcilePlayStoreBuild(row, workflowRuns);
          } catch (error) {
            logger.warn(
              { err: error, appRequestId: row.id },
              "Could not reconcile Play Store build status with GitHub Actions",
            );
            return row;
          }
        }),
      );
    } catch (error) {
      logger.warn(
        { err: error },
        "Could not refresh active Play Store build statuses from GitHub Actions",
      );
    }
  }
  const vaultChecks = await Promise.all(
    reconciledRows.map(async (app) => ({
      appRequestId: app.id,
      available: await hasSavedPlayStoreVault(app.pin, app.id),
    })),
  );
  const vaultRequestIds = new Set(
    vaultChecks.filter((check) => check.available).map((check) => check.appRequestId),
  );
  res.json(
    ListAdminPlayStoreRequestsResponse.parse({
      items: reconciledRows.map((app) =>
        adminPlayStoreRequestPayload(app, vaultRequestIds.has(app.id)),
      ),
      page,
      pageSize,
      total: Number(totalRows[0]?.value ?? 0),
    }),
  );
});

async function getPlayStorePackageNameAvailability(
  applicationId: string,
  appRequestId: number,
): Promise<{
  applicationId: string;
  available: boolean;
  suggestedApplicationId: string | null;
}> {
  const [reservations, legacyAssignments] = await Promise.all([
    db
      .select({
        applicationId: playStorePackageNamesTable.applicationId,
        appRequestId: playStorePackageNamesTable.appRequestId,
      })
      .from(playStorePackageNamesTable)
      .where(
        sql`left(${playStorePackageNamesTable.applicationId}, ${applicationId.length}) = ${applicationId}`,
      ),
    db
      .select({
        id: appRequestsTable.id,
        applicationId: appRequestsTable.playStoreApplicationId,
      })
      .from(appRequestsTable)
      .where(
        sql`left(lower(${appRequestsTable.playStoreApplicationId}), ${applicationId.length}) = ${applicationId}`,
      ),
  ]);
  const takenNames = new Set<string>();
  for (const reservation of reservations) {
    if (reservation.appRequestId !== appRequestId) {
      takenNames.add(reservation.applicationId);
    }
  }
  for (const assignment of legacyAssignments) {
    if (assignment.id !== appRequestId && assignment.applicationId) {
      takenNames.add(assignment.applicationId.toLowerCase());
    }
  }

  const available = !takenNames.has(applicationId);
  return {
    applicationId,
    available,
    suggestedApplicationId: suggestUniquePlayStorePackageName(
      applicationId,
      takenNames,
    ),
  };
}

router.post(
  "/admin/playstore-package-names/release",
  requireAdmin,
  async (req, res): Promise<void> => {
    const input = ReleaseAdminPlayStorePackageNameBody.parse(req.body);
    const applicationId = input.applicationId.trim().toLowerCase();
    const result = await db.transaction(async (tx) => {
      const [assignedRequest] = await tx
        .select({ id: appRequestsTable.id })
        .from(appRequestsTable)
        .where(
          sql`lower(${appRequestsTable.playStoreApplicationId}) = ${applicationId}`,
        )
        .limit(1);
      if (assignedRequest) return "assigned" as const;

      const [reservation] = await tx
        .select({
          appRequestId: playStorePackageNamesTable.appRequestId,
        })
        .from(playStorePackageNamesTable)
        .where(eq(playStorePackageNamesTable.applicationId, applicationId))
        .limit(1)
        .for("update");
      if (!reservation) return "already_available" as const;
      if (reservation.appRequestId !== null) return "assigned" as const;

      const [released] = await tx
        .delete(playStorePackageNamesTable)
        .where(
          and(
            eq(playStorePackageNamesTable.applicationId, applicationId),
            isNull(playStorePackageNamesTable.appRequestId),
          ),
        )
        .returning({ applicationId: playStorePackageNamesTable.applicationId });
      return released ? ("released" as const) : ("assigned" as const);
    });

    if (result === "assigned") {
      res.status(409).json({
        message: "This package name is still linked to an app request and cannot be released.",
      });
      return;
    }

    res.json(
      ReleaseAdminPlayStorePackageNameResponse.parse({
        applicationId,
        status: result,
      }),
    );
  },
);

router.post(
  "/admin/playstore-requests/:pin/package-name-check",
  requireAdmin,
  async (req, res): Promise<void> => {
    const params = CheckAdminPlayStorePackageNameParams.parse(req.params);
    const input = CheckAdminPlayStorePackageNameBody.parse(req.body);
    const [app] = await db
      .select({ id: appRequestsTable.id })
      .from(appRequestsTable)
      .where(
        and(
          eq(appRequestsTable.pin, params.pin),
          retainedPlayStoreProfile,
        ),
      )
      .limit(1);
    if (!app) {
      res.status(404).json({ message: "This app profile is no longer retained." });
      return;
    }

    const availability = await getPlayStorePackageNameAvailability(
      input.applicationId.toLowerCase(),
      app.id,
    );
    res.json(CheckAdminPlayStorePackageNameResponse.parse(availability));
  },
);

router.get("/admin/playstore-requests/:pin/logo", requireAdmin, async (req, res) => {
  const pin = String(req.params.pin);
  const [app] = await db
    .select({ logoObjectKey: appRequestsTable.logoObjectKey })
    .from(appRequestsTable)
    .where(and(eq(appRequestsTable.pin, pin), retainedPlayStoreProfile))
    .limit(1);
  if (!app?.logoObjectKey) {
    res.status(404).json({ message: "The retained app logo is no longer available." });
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
    res.status(404).json({ message: "The retained app logo is no longer available." });
  }
});

router.post(
  "/admin/playstore-requests/:pin/signing-source/upload-url",
  requireAdmin,
  async (req, res) => {
    const pin = String(req.params.pin);
    const input = RequestAdminPlayStoreSigningSourceUploadBody.parse(req.body);
    if (input.sizeBytes > PLAY_STORE_SIGNING_SOURCE_LIMIT) {
      res.status(413).json({ message: "The signing-key bundle is larger than allowed." });
      return;
    }
    const [app] = await db
      .select()
      .from(appRequestsTable)
      .where(and(eq(appRequestsTable.pin, pin), retainedPlayStoreProfile))
      .limit(1);
    if (!app) {
      res.status(404).json({ message: "This app profile is no longer retained." });
      return;
    }
    if (app.playStoreStatus === "building") {
      res.status(409).json({ message: "Wait for the current Play Store package build to finish." });
      return;
    }
    const token = randomBytes(32).toString("hex");
    const tokenHash = tokenDigest(token);
    const objectKey = createObjectKey(PLAY_STORE_PACKAGE_MIME);
    try {
      await createUploadTicketWithCapacity({
        tokenHash,
        objectKey,
        contentType: PLAY_STORE_PACKAGE_MIME,
        sizeBytes: input.sizeBytes,
        purpose: "play_store_source",
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      });
      const uploadUrl = await createUploadUrl({
        objectKey,
        contentType: PLAY_STORE_PACKAGE_MIME,
        token,
        purpose: "play_store_source",
      });
      res.json(
        RequestAdminPlayStoreSigningSourceUploadResponse.parse({
          uploadUrl: uploadUrl.startsWith("/")
            ? uploadUrl
            : publicUrlOrRelative(uploadUrl),
          objectKey,
        }),
      );
    } catch (error) {
      await db.delete(uploadTicketsTable).where(eq(uploadTicketsTable.tokenHash, tokenHash));
      if (error instanceof StorageCapacityError) {
        res.status(507).json({ message: "Object storage is full. Free space before uploading the signing key." });
        return;
      }
      logger.error({ err: error, pin }, "Could not create a private signing-key bundle upload");
      res.status(503).json({ message: "The signing-key upload is temporarily unavailable." });
    }
  },
);

router.post(
  "/admin/playstore-requests/:pin/signing-source/complete",
  requireAdmin,
  async (req, res) => {
    const pin = String(req.params.pin);
    const input = CompleteAdminPlayStoreSigningSourceUploadBody.parse(req.body);
    if (!isValidObjectKey(input.objectKey)) {
      res.status(400).json({ message: "The uploaded signing-key bundle is invalid." });
      return;
    }
    const [app] = await db
      .select()
      .from(appRequestsTable)
      .where(and(eq(appRequestsTable.pin, pin), retainedPlayStoreProfile))
      .limit(1);
    if (!app) {
      res.status(404).json({ message: "This app profile is no longer retained." });
      return;
    }
    if (app.playStoreStatus === "building") {
      res.status(409).json({ message: "Wait for the current Play Store package build to finish." });
      return;
    }
    const [ticket] = await db
      .select()
      .from(uploadTicketsTable)
      .where(
        and(
          eq(uploadTicketsTable.objectKey, input.objectKey),
          eq(uploadTicketsTable.purpose, "play_store_source"),
          eq(uploadTicketsTable.contentType, PLAY_STORE_PACKAGE_MIME),
          gt(uploadTicketsTable.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (
      !ticket ||
      !(await verifyStoredObject(input.objectKey, ticket.sizeBytes)) ||
      !(await verifyStoredObjectSignature(input.objectKey, PLAY_STORE_PACKAGE_MIME))
    ) {
      res.status(400).json({ message: "The uploaded signing-key bundle is missing, invalid, or expired." });
      return;
    }
    let encryptedSource: Buffer;
    try {
      const source = await readStoredObjectBuffer(
        input.objectKey,
        PLAY_STORE_SIGNING_SOURCE_LIMIT,
      );
      encryptedSource = encryptSigningVaultBundle(source);
    } catch (error) {
      await deleteStoredObject(input.objectKey).catch(() => undefined);
      await db.delete(uploadTicketsTable).where(eq(uploadTicketsTable.tokenHash, ticket.tokenHash));
      logger.error({ err: error }, "Could not encrypt an uploaded Play Store signing key");
      res.status(503).json({
        message: "The signing-key vault is not ready. Configure its encryption secret and upload the key again.",
      });
      return;
    }
    try {
      await replaceStoredObject(input.objectKey, "application/octet-stream", encryptedSource);
    } catch (error) {
      await deleteStoredObject(input.objectKey).catch(() => undefined);
      await db.delete(uploadTicketsTable).where(eq(uploadTicketsTable.tokenHash, ticket.tokenHash));
      logger.error({ err: error }, "Could not protect an uploaded Play Store signing key");
      res.status(503).json({ message: "The signing-key vault is temporarily unavailable." });
      return;
    }

    const profileExpiry = playStoreProfileExpiry(app.createdAt, app.playStoreProfileExpiresAt);
    const [updated] = await db
      .update(appRequestsTable)
      .set({
        playStoreSigningSourceObjectKey: input.objectKey,
        playStoreSigningSourceEncrypted: true,
        failedDataExpiresAt:
          app.status === "failed" ? failedAppDataExpiresAt() : null,
      })
      .where(
        and(
          eq(appRequestsTable.id, app.id),
          ne(appRequestsTable.playStoreStatus, "building"),
          retainedPlayStoreProfile,
        ),
      )
      .returning({ pin: appRequestsTable.pin });
    if (!updated) {
      res.status(409).json({ message: "The app profile changed. Refresh and upload again." });
      return;
    }
    await db
      .update(uploadTicketsTable)
      .set({ uploadedAt: new Date(), expiresAt: profileExpiry })
      .where(eq(uploadTicketsTable.tokenHash, ticket.tokenHash));

    if (
      app.playStoreSigningSourceObjectKey &&
      app.playStoreSigningSourceObjectKey !== input.objectKey &&
      app.playStoreSigningSourceObjectKey !== app.playStorePackageObjectKey
    ) {
      await deleteStoredObject(app.playStoreSigningSourceObjectKey).catch((error) =>
        logger.warn({ err: error, pin }, "Could not remove a replaced signing-source ZIP"),
      );
      await db
        .delete(uploadTicketsTable)
        .where(eq(uploadTicketsTable.objectKey, app.playStoreSigningSourceObjectKey));
    }
    res.json(CompleteAdminPlayStoreSigningSourceUploadResponse.parse({ success: true }));
  },
);

router.post(
  "/admin/playstore-requests/:pin/signing-key/verify",
  requireAdmin,
  async (req, res): Promise<void> => {
    const pin = String(req.params.pin);
    const [app] = await db
      .select({ id: appRequestsTable.id })
      .from(appRequestsTable)
      .where(and(eq(appRequestsTable.pin, pin), retainedPlayStoreProfile))
      .limit(1);
    if (!app) {
      res.status(404).json({ message: "This app profile is no longer retained." });
      return;
    }

    let pinHash: string;
    try {
      pinHash = signingVaultPinHash(pin);
    } catch (error) {
      req.log.error({ err: error, appRequestId: app.id }, "Play Store signing-key vault is not configured");
      res.status(503).json({
        message: "The saved signing-key vault is not configured. Upload the original .p12 or .pfx file to continue.",
      });
      return;
    }

    const [vault] = await db
      .select({ objectKey: playStoreSigningVaultTable.objectKey })
      .from(playStoreSigningVaultTable)
      .where(eq(playStoreSigningVaultTable.pinHash, pinHash))
      .limit(1);
    if (!vault) {
      res.status(409).json({
        message: "No saved signing key is stored for this app. Choose the original .p12 or .pfx file to continue.",
      });
      return;
    }

    res.setHeader("Cache-Control", "private, no-store");
    let encryptedBundle: Buffer;
    try {
      if (!(await storedObjectExists(vault.objectKey))) {
        res.status(409).json({
          message: "The saved signing-key record exists, but its private file is missing. Upload the original .p12 or .pfx file.",
        });
        return;
      }
      encryptedBundle = await readStoredObjectBuffer(
        vault.objectKey,
        PLAY_STORE_SIGNING_SOURCE_LIMIT + 128,
      );
    } catch (error) {
      req.log.warn({ err: error, appRequestId: app.id }, "Could not read the saved Play Store signing key");
      res.status(503).json({
        message: "Saved signing-key storage could not be reached. No build was started; retry or upload the original key.",
      });
      return;
    }

    if (!isUsableSigningBundle(encryptedBundle)) {
      req.log.warn({ appRequestId: app.id }, "Saved Play Store signing key could not be decrypted or validated");
      res.status(409).json({
        message: "The saved signing key could not be unlocked or verified. Check the vault configuration or upload the original .p12 or .pfx file.",
      });
      return;
    }

    res.json(VerifyAdminPlayStoreSigningKeyResponse.parse({ available: true }));
  },
);

router.post(
  "/admin/playstore-requests/:pin/generate",
  requireAdmin,
  async (req, res) => {
    const pin = String(req.params.pin);
    const input = GenerateAdminPlayStorePackageBody.parse(req.body);
    const [app] = await db
      .select()
      .from(appRequestsTable)
      .where(and(eq(appRequestsTable.pin, pin), retainedPlayStoreProfile))
      .limit(1);
    if (!app) {
      res.status(404).json({ message: "This app profile is no longer retained." });
      return;
    }
    if (app.playStoreStatus === "building") {
      res.status(409).json({ message: "This Play Store package is already being prepared." });
      return;
    }
    const applicationId = input.applicationId.trim().toLowerCase();
    const hadPreviousPackage = Boolean(
      app.playStorePackageGeneratedAt || app.playStoreVersionCode,
    );
    if (hadPreviousPackage && app.playStoreApplicationId !== applicationId) {
      res.status(409).json({
        message: "This app already has a Play Store package. Keep the same package name for updates.",
      });
      return;
    }
    const previousVersionName =
      app.playStoreVersionName ?? (app.playStorePackageGeneratedAt ? "1.0.0" : null);
    if (
      previousVersionName &&
      compareVersionNames(input.versionName, previousVersionName) !== 1
    ) {
      res.status(400).json({
        message: `Enter a version newer than ${previousVersionName}.`,
      });
      return;
    }
    let vaultPinHash: string;
    try {
      vaultPinHash = signingVaultPinHash(pin);
    } catch (error) {
      logger.error({ err: error }, "Play Store signing-key vault is not configured");
      res.status(503).json({
        message: "Signing-key recovery is not configured yet. Set the vault encryption secret before generating packages.",
      });
      return;
    }
    const [vault] = await db
      .select()
      .from(playStoreSigningVaultTable)
      .where(eq(playStoreSigningVaultTable.pinHash, vaultPinHash))
      .limit(1);
    let signingSourceObjectKey: string | null = null;
    let signingSourceEncrypted = false;
    let vaultBundleAvailable = false;
    try {
      if (app.logoObjectKey && !(await storedObjectExists(app.logoObjectKey))) {
        res.status(409).json({
          message: "The saved app logo is no longer available. No package build was started.",
        });
        return;
      }

      const sourceCandidates = [
        app.playStoreSigningSourceObjectKey
          ? {
              objectKey: app.playStoreSigningSourceObjectKey,
              encrypted: app.playStoreSigningSourceEncrypted,
              maxBytes: app.playStoreSigningSourceEncrypted
                ? PLAY_STORE_SIGNING_SOURCE_LIMIT + 128
                : app.playStoreSigningSourceObjectKey === app.playStorePackageObjectKey
                  ? PLAY_STORE_PACKAGE_LIMIT
                  : PLAY_STORE_SIGNING_SOURCE_LIMIT,
            }
          : null,
        app.playStorePackageObjectKey &&
        app.playStorePackageObjectKey !== app.playStoreSigningSourceObjectKey
          ? {
              objectKey: app.playStorePackageObjectKey,
              encrypted: false,
              maxBytes: PLAY_STORE_PACKAGE_LIMIT,
            }
          : null,
      ].filter(
        (
          candidate,
        ): candidate is {
          objectKey: string;
          encrypted: boolean;
          maxBytes: number;
        } => Boolean(candidate),
      );

      if (
        input.signingKeySource !== "uploaded" &&
        vault &&
        (await storedObjectExists(vault.objectKey))
      ) {
        const encrypted = await readStoredObjectBuffer(
          vault.objectKey,
          PLAY_STORE_SIGNING_SOURCE_LIMIT + 128,
        );
        vaultBundleAvailable = isUsableSigningBundle(encrypted);
      }

      if (input.signingKeySource === "uploaded") {
        const uploadedSource = app.playStoreSigningSourceObjectKey;
        if (
          !uploadedSource ||
          uploadedSource === app.playStorePackageObjectKey ||
          !app.playStoreSigningSourceEncrypted
        ) {
          res.status(409).json({
            message: "The uploaded signing key is unavailable. Choose the .p12 or .pfx file again; no package build was started.",
          });
          return;
        }
        if (!(await storedObjectExists(uploadedSource))) {
          res.status(409).json({
            message: "The uploaded signing-key file is missing from private storage. Choose the .p12 or .pfx file again.",
          });
          return;
        }
        const encrypted = await readStoredObjectBuffer(
          uploadedSource,
          PLAY_STORE_SIGNING_SOURCE_LIMIT + 128,
        );
        if (!isUsableSigningBundle(encrypted)) {
          res.status(409).json({
            message: "The uploaded signing-key bundle could not be verified. Choose the .p12 or .pfx file again.",
          });
          return;
        }
        signingSourceObjectKey = uploadedSource;
        signingSourceEncrypted = true;
      } else if (input.signingKeySource !== "vault" && !vaultBundleAvailable) {
        // Prefer a previous uploaded source or package ZIP only as a legacy
        // fallback when no usable permanent key-only vault copy exists.
        for (const candidate of sourceCandidates) {
          if (!(await storedObjectExists(candidate.objectKey))) continue;
          let usable = false;
          if (candidate.encrypted) {
            const encrypted = await readStoredObjectBuffer(
              candidate.objectKey,
              candidate.maxBytes,
            );
            usable = isUsableSigningBundle(encrypted);
          } else {
            usable =
              (await verifyStoredObject(candidate.objectKey, candidate.maxBytes, true)) &&
              (await verifyStoredObjectSignature(
                candidate.objectKey,
                PLAY_STORE_PACKAGE_MIME,
              ));
          }
          if (usable) {
            signingSourceObjectKey = candidate.objectKey;
            signingSourceEncrypted = candidate.encrypted;
            break;
          }
        }
      }
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: app.id },
        "Could not verify saved Play Store build files before dispatch",
      );
      res.status(503).json({
        message: "Saved app files could not be checked right now. No package build was started; retry shortly.",
      });
      return;
    }

    if (input.signingKeySource === "vault" && !vaultBundleAvailable) {
      res.status(409).json({
        message: "No usable saved signing key was found in the private vault. Upload the original .p12 or .pfx file to continue.",
      });
      return;
    }

    if (
      (hadPreviousPackage || app.playStoreSigningSourceObjectKey || vault) &&
      !signingSourceObjectKey &&
      !vaultBundleAvailable
    ) {
      res.status(409).json({
        message: "The saved signing key could not be verified. No package build was started. Upload the original .p12 or .pfx key used for this app.",
      });
      return;
    }

    const buildAttemptId = randomUUID();
    const buildToken = randomBytes(32).toString("hex");
    const tokenHash = tokenDigest(buildToken);
    const objectKey = createObjectKey(PLAY_STORE_PACKAGE_MIME);
    const vaultUploadToken = randomBytes(32).toString("hex");
    const vaultUploadTokenHash = tokenDigest(vaultUploadToken);
    const vaultUploadObjectKey = createObjectKey(PLAY_STORE_PACKAGE_MIME);
    const uploadExpiresAt = new Date(Date.now() + PLAY_STORE_BUILD_UPLOAD_TTL_MS);
    const renewedProfileExpiresAt = new Date(
      Date.now() + PLAY_STORE_PROFILE_RETENTION_MS,
    );
    const initialVersionCode = hadPreviousPackage ? 2 : 1;
    const startResult = await db.transaction(async (tx) => {
      const [insertedReservation] = await tx
        .insert(playStorePackageNamesTable)
        .values({ applicationId, appRequestId: app.id })
        .onConflictDoNothing({
          target: playStorePackageNamesTable.applicationId,
        })
        .returning({ applicationId: playStorePackageNamesTable.applicationId });
      if (!insertedReservation) {
        const [existingReservation] = await tx
          .select({ appRequestId: playStorePackageNamesTable.appRequestId })
          .from(playStorePackageNamesTable)
          .where(eq(playStorePackageNamesTable.applicationId, applicationId))
          .limit(1);
        if (existingReservation?.appRequestId !== app.id) {
          return { kind: "reserved" as const };
        }
      }

      const [version] = await tx
        .insert(playStorePackageVersionsTable)
        .values({ applicationId, latestVersionCode: initialVersionCode })
        .onConflictDoUpdate({
          target: playStorePackageVersionsTable.applicationId,
          set: {
            latestVersionCode: sql`${playStorePackageVersionsTable.latestVersionCode} + 1`,
            updatedAt: new Date(),
          },
        })
        .returning({ versionCode: playStorePackageVersionsTable.latestVersionCode });

      const [updated] = await tx
        .update(appRequestsTable)
        .set({
          playStoreStatus: "building",
          failedDataExpiresAt: null,
          playStoreApplicationId: applicationId,
          playStorePreviousPackageObjectKey: app.playStorePackageObjectKey,
          playStorePreviousApplicationId: app.playStoreApplicationId,
          playStoreSigningSourceObjectKey: signingSourceObjectKey,
          playStoreSigningSourceEncrypted: signingSourceEncrypted,
          playStoreSigningVaultUploadObjectKey: vaultUploadObjectKey,
          playStoreSigningVaultUploadTokenHash: vaultUploadTokenHash,
          playStorePackageObjectKey: objectKey,
          playStorePackageError: null,
          playStoreBuildTokenHash: tokenHash,
          playStoreBuildAttemptId: buildAttemptId,
          playStoreGithubRunId: null,
          playStoreCancelRequestedAt: null,
          playStoreBuildVersionName: input.versionName,
          playStoreBuildVersionCode: version?.versionCode ?? initialVersionCode,
          playStoreProfileExpiresAt: renewedProfileExpiresAt,
        })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreStatus, app.playStoreStatus),
            retainedPlayStoreProfile,
          ),
        )
        .returning();
      if (!updated) {
        if (insertedReservation) {
          await tx
            .delete(playStorePackageNamesTable)
            .where(eq(playStorePackageNamesTable.applicationId, applicationId));
        }
        return { kind: "changed" as const };
      }
      return { kind: "started" as const, updated };
    });
    if (startResult.kind === "reserved") {
      const availability = await getPlayStorePackageNameAvailability(
        applicationId,
        app.id,
      );
      res.status(409).json({
        message: availability.suggestedApplicationId
          ? `This package name is already assigned. Try ${availability.suggestedApplicationId}, after creating it in Google Play Console.`
          : "This package name is already assigned. Enter another package name.",
      });
      return;
    }
    if (startResult.kind === "changed") {
      res.status(409).json({ message: "This app profile changed. Refresh the list and try again." });
      return;
    }
    const updated = startResult.updated;

    try {
      await createUploadTicketWithCapacity({
        tokenHash,
        objectKey,
        contentType: PLAY_STORE_PACKAGE_MIME,
        sizeBytes: PLAY_STORE_PACKAGE_LIMIT,
        purpose: "play_store_package",
        expiresAt: uploadExpiresAt,
      });
      await createUploadTicketWithCapacity({
        tokenHash: vaultUploadTokenHash,
        objectKey: vaultUploadObjectKey,
        contentType: PLAY_STORE_PACKAGE_MIME,
        sizeBytes: PLAY_STORE_SIGNING_SOURCE_LIMIT,
        purpose: "play_store_vault",
        expiresAt: uploadExpiresAt,
      });
    } catch (error) {
      await db
        .update(appRequestsTable)
        .set({
          playStoreStatus: app.playStoreStatus,
          playStorePackageObjectKey: app.playStorePackageObjectKey,
          playStorePreviousPackageObjectKey: null,
          playStoreApplicationId: app.playStoreApplicationId,
          playStorePreviousApplicationId: null,
          playStoreSigningSourceObjectKey:
            signingSourceObjectKey === app.playStorePackageObjectKey
              ? null
              : app.playStoreSigningSourceObjectKey,
          playStoreSigningSourceEncrypted: app.playStoreSigningSourceEncrypted,
          playStoreSigningVaultUploadObjectKey: null,
          playStoreSigningVaultUploadTokenHash: null,
          playStorePackageError: app.playStorePackageError,
          playStoreBuildTokenHash: null,
          playStoreBuildAttemptId: null,
          playStoreGithubRunId: null,
          playStoreCancelRequestedAt: null,
          playStoreBuildVersionName: null,
          playStoreBuildVersionCode: null,
        })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreBuildTokenHash, tokenHash),
          ),
        );
      await db.delete(uploadTicketsTable).where(eq(uploadTicketsTable.tokenHash, tokenHash));
      await db
        .delete(uploadTicketsTable)
        .where(eq(uploadTicketsTable.tokenHash, vaultUploadTokenHash));
      if (error instanceof StorageCapacityError) {
        res.status(507).json({
          message: "Object storage is full. The existing Play Store ZIP and app request were preserved.",
        });
        return;
      }
      logger.error({ err: error, pin }, "Could not reserve storage for a Play Store package");
      res.status(503).json({ message: "Package storage is temporarily unavailable." });
      return;
    }

    try {
      const packageUploadUrl = await createUploadUrl({
        objectKey,
        contentType: PLAY_STORE_PACKAGE_MIME,
        token: buildToken,
      });
      const signingVaultUploadUrl = await createUploadUrl({
        objectKey: vaultUploadObjectKey,
        contentType: PLAY_STORE_PACKAGE_MIME,
        token: vaultUploadToken,
        purpose: "play_store_vault",
      });
      const logoUrl = app.logoObjectKey
        ? publicUrl(
            `/api/internal/playstore-requests/${encodeURIComponent(pin)}/logo?token=${encodeURIComponent(buildToken)}`,
          )
        : null;
      const signingSourceUrl = signingSourceObjectKey || vault
        ? publicUrl(
            `/api/internal/playstore-requests/${encodeURIComponent(pin)}/signing-source?token=${encodeURIComponent(buildToken)}`,
          )
        : null;
      await dispatchPlayStoreBuild({
        pin,
        buildRequestedAt: new Date().toISOString(),
        playStore: {
          buildAttemptId,
          appName: app.appName,
          websiteUrl: app.websiteUrl,
          themeColor: app.themeColor,
          logoRatio: app.logoRatio,
          logoUrl,
          selectedLanguages: app.selectedLanguages,
          defaultLanguage: app.defaultLanguage,
          enablePullToRefresh: app.enablePullToRefresh,
          enableBackToTop: app.enableBackToTop,
          applicationId,
          versionName: input.versionName,
          versionCode: updated.playStoreBuildVersionCode ?? initialVersionCode,
          expectedCertificateSha256: vault?.certificateSha256 ?? null,
        },
        callbacks: {
          packageUploadUrl: publicUrlOrRelative(packageUploadUrl),
          signingVaultUploadUrl: publicUrlOrRelative(signingVaultUploadUrl),
          startedUrl: publicUrl(
            `/api/internal/playstore-requests/${encodeURIComponent(pin)}/started?token=${encodeURIComponent(buildToken)}`,
          ),
          completeUrl: publicUrl(
            `/api/internal/playstore-requests/${encodeURIComponent(pin)}/complete?token=${encodeURIComponent(buildToken)}`,
          ),
          failedUrl: publicUrl(
            `/api/internal/playstore-requests/${encodeURIComponent(pin)}/failed?token=${encodeURIComponent(buildToken)}`,
          ),
          signingSourceUrl,
        },
      });
    } catch (error) {
      logger.error({ err: error, pin }, "Play Store package build could not be dispatched");
      await db
        .update(appRequestsTable)
        .set({
          playStoreStatus: app.playStorePackageObjectKey ? "ready" : "failed",
          failedDataExpiresAt:
            app.status === "failed" && !app.playStorePackageObjectKey
              ? failedAppDataExpiresAt()
              : null,
          playStorePackageObjectKey: app.playStorePackageObjectKey,
          playStorePreviousPackageObjectKey: null,
          playStoreApplicationId: app.playStoreApplicationId,
          playStorePreviousApplicationId: null,
          playStoreSigningSourceObjectKey:
            signingSourceObjectKey === app.playStorePackageObjectKey
              ? null
              : app.playStoreSigningSourceObjectKey,
          playStoreSigningSourceEncrypted: app.playStoreSigningSourceEncrypted,
          playStoreSigningVaultUploadObjectKey: null,
          playStoreSigningVaultUploadTokenHash: null,
          playStorePackageError: "The package build could not be started. Check the server and GitHub Actions settings.",
          playStoreBuildTokenHash: null,
          playStoreBuildAttemptId: null,
          playStoreGithubRunId: null,
          playStoreCancelRequestedAt: null,
          playStoreBuildVersionName: null,
          playStoreBuildVersionCode: null,
        })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreBuildTokenHash, tokenHash),
          ),
        );
      await db.delete(uploadTicketsTable).where(eq(uploadTicketsTable.tokenHash, tokenHash));
      await db
        .delete(uploadTicketsTable)
        .where(eq(uploadTicketsTable.tokenHash, vaultUploadTokenHash));
      await deleteStoredObject(vaultUploadObjectKey).catch(() => undefined);
      res.status(503).json({ message: "The Play Store package could not be started. Please retry shortly." });
      return;
    }

    res.json(
      GenerateAdminPlayStorePackageResponse.parse(
        adminPlayStoreRequestPayload(updated, Boolean(vault)),
      ),
    );
  },
);

router.post(
  "/admin/playstore-requests/:pin/cancel",
  requireAdmin,
  async (req, res) => {
    const pin = String(req.params.pin);
    const [app] = await db
      .select()
      .from(appRequestsTable)
      .where(and(eq(appRequestsTable.pin, pin), retainedPlayStoreProfile))
      .limit(1);
    if (!app) {
      res.status(404).json({ message: "This app profile is no longer retained." });
      return;
    }
    if (app.playStoreStatus !== "building" || !app.playStoreBuildTokenHash) {
      res.status(409).json({ message: "There is no active Play Store build to stop." });
      return;
    }
    let ticketCreatedAt: Date | null = null;
    if (!app.playStoreGithubRunId && !app.playStoreBuildAttemptId) {
      const [ticket] = await db
        .select({ createdAt: uploadTicketsTable.createdAt })
        .from(uploadTicketsTable)
        .where(
          and(
            eq(uploadTicketsTable.tokenHash, app.playStoreBuildTokenHash),
            eq(uploadTicketsTable.purpose, "play_store_package"),
          ),
        )
        .limit(1);
      ticketCreatedAt = ticket?.createdAt ?? null;
    }

    let run;
    try {
      run = await findPlayStoreWorkflowRun({
        runId: app.playStoreGithubRunId,
        buildAttemptId: app.playStoreBuildAttemptId,
        ticketCreatedAt,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "GitHub could not identify the build.";
      if (/more than one|uniquely matched|safely matched/i.test(message)) {
        res.status(409).json({
          message: `${message} No build data was changed; stop the exact run in GitHub Actions.`,
        });
      } else {
        logger.warn({ err: error, appRequestId: app.id }, "Could not find the Play Store workflow run");
        res.status(502).json({
          message: "GitHub could not confirm which build belongs to this request. No build data was changed.",
        });
      }
      return;
    }

    if (!run) {
      if (!app.playStoreBuildAttemptId) {
        res.status(409).json({
          message:
            "This older build could not be matched safely to a GitHub run. No data was changed; stop the exact run in GitHub Actions, then refresh.",
        });
        return;
      }
      const [updated] = await db
        .update(appRequestsTable)
        .set({ playStoreCancelRequestedAt: new Date() })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreStatus, "building"),
            eq(appRequestsTable.playStoreBuildTokenHash, app.playStoreBuildTokenHash),
          ),
        )
        .returning();
      if (!updated) {
        res.status(409).json({
          message: "The build state changed. Refresh the package list and try again.",
        });
        return;
      }
      const keyVaultAvailable = await hasSavedPlayStoreVault(pin);
      res.json(
        GenerateAdminPlayStorePackageResponse.parse(
          adminPlayStoreRequestPayload(updated, keyVaultAvailable),
        ),
      );
      return;
    }

    const exactRunIdentity = Boolean(
      app.playStoreGithubRunId || app.playStoreBuildAttemptId,
    );
    if (!exactRunIdentity && run.status !== "completed") {
      res.status(409).json({
        message:
          "This older active run has no saved run ID, so it cannot be stopped safely from here. No data was changed; stop the exact run in GitHub Actions, then retry here to recover its status.",
      });
      return;
    }

    let cancellation: Awaited<
      ReturnType<typeof requestPlayStoreWorkflowCancellation>
    >;
    try {
      cancellation = exactRunIdentity
        ? await requestPlayStoreWorkflowCancellation(run.id)
        : { kind: "completed", run };
    } catch (error) {
      logger.warn(
        { err: error, appRequestId: app.id, runId: run.id },
        "GitHub did not confirm Play Store build cancellation",
      );
      res.status(502).json({
        message: "GitHub could not stop this build. It is still unchanged; retry after checking GitHub Actions.",
      });
      return;
    }
    if (
      cancellation.kind === "completed" &&
      cancellation.run.conclusion === "success"
    ) {
      res.status(409).json({
        message:
          "GitHub reports that this build already succeeded. No data was changed; refresh the package list before retrying.",
      });
      return;
    }

    if (cancellation.kind === "requested") {
      const [updated] = await db
        .update(appRequestsTable)
        .set({
          playStoreCancelRequestedAt: new Date(),
          playStorePackageError:
            "Admin requested a stop. GitHub accepted the request; waiting for confirmation before marking the build stopped. The previous ZIP and saved signing key are untouched.",
        })
        .where(
          and(
            eq(appRequestsTable.id, app.id),
            eq(appRequestsTable.playStoreStatus, "building"),
            eq(appRequestsTable.playStoreBuildTokenHash, app.playStoreBuildTokenHash),
          ),
        )
        .returning();
      if (!updated) {
        res.status(409).json({
          message: "The build state changed while stopping. Refresh the package list.",
        });
        return;
      }
      const keyVaultAvailable = await hasSavedPlayStoreVault(pin);
      res.json(
        GenerateAdminPlayStorePackageResponse.parse(
          adminPlayStoreRequestPayload(updated, keyVaultAvailable),
        ),
      );
      return;
    }

    if (cancellation.kind !== "completed") {
      res.status(409).json({
        message: "GitHub has not confirmed the stop yet. The build remains active; refresh shortly.",
      });
      return;
    }

    let packageError =
      "GitHub did not confirm a final build status. The previous ZIP and saved signing key were kept.";
    if (cancellation.kind === "completed") {
      let failedStep: string | null = null;
      if (
        cancellation.run.conclusion === "failure" ||
        cancellation.run.conclusion === "timed_out"
      ) {
        try {
          failedStep = await getPlayStoreWorkflowFailureStep(
            cancellation.run.id,
          );
        } catch (error) {
          logger.warn(
            { err: error, appRequestId: app.id, runId: cancellation.run.id },
            "Could not read the completed Play Store workflow result",
          );
        }
      }
      packageError = playStoreWorkflowOutcomeMessage(
        cancellation.run.conclusion,
        failedStep,
      );
    }
    const finalized = await finalizePlayStoreBuildCancellation({
      appRequestId: app.id,
      buildTokenHash: app.playStoreBuildTokenHash,
      packageError,
    });
    let current = finalized.app;
    if (!current) {
      [current] = await db
        .select()
        .from(appRequestsTable)
        .where(eq(appRequestsTable.id, app.id))
        .limit(1);
    }
    if (!current) {
      res.status(404).json({ message: "The app request no longer exists." });
      return;
    }
    const keyVaultAvailable = await hasSavedPlayStoreVault(pin);
    res.json(
      GenerateAdminPlayStorePackageResponse.parse(
        adminPlayStoreRequestPayload(current, keyVaultAvailable),
      ),
    );
  },
);

router.post(
  "/admin/playstore-signing-vault/download",
  requireAdmin,
  async (req, res) => {
    const pin = String(req.body?.pin ?? "").trim();
    if (!/^(?:[A-Za-z0-9_~-]{6}|[A-Z0-9]{12})$/.test(pin)) {
      res.status(404).json({ message: "No saved signing-key bundle was found for this PIN." });
      return;
    }
    let pinHash: string;
    try {
      pinHash = signingVaultPinHash(pin);
    } catch (error) {
      logger.error({ err: error }, "Signing-key vault recovery is not configured");
      res.status(503).json({ message: "Signing-key vault recovery is not configured." });
      return;
    }
    const [vault] = await db
      .select()
      .from(playStoreSigningVaultTable)
      .where(eq(playStoreSigningVaultTable.pinHash, pinHash))
      .limit(1);
    if (!vault) {
      res.status(404).json({ message: "No saved signing-key bundle was found for this PIN." });
      return;
    }
    try {
      const encrypted = await readStoredObjectBuffer(
        vault.objectKey,
        PLAY_STORE_SIGNING_SOURCE_LIMIT + 128,
      );
      const bundle = decryptSigningVaultBundle(encrypted);
      const safeAppName =
        vault.appName.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_{2,}/g, "_") || "app";
      const safeVersion = vault.versionName.replace(/[^0-9.]/g, "") || "key";
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="WebToAppCloud-${safeAppName}-v${safeVersion}-signing-key.zip"`,
      );
      res.setHeader("Content-Length", String(bundle.length));
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Content-Type-Options", "nosniff");
      logger.info(
        { appRequestId: vault.appRequestId },
        "Administrator downloaded a Play Store signing-key recovery bundle",
      );
      res.send(bundle);
    } catch (error) {
      logger.error(
        { err: error, appRequestId: vault.appRequestId },
        "Could not decrypt a Play Store signing-key recovery bundle",
      );
      res.status(503).json({
        message: "The saved signing-key bundle could not be opened. Check the vault encryption secret.",
      });
    }
  },
);

router.get(
  "/admin/playstore-requests/:pin/download",
  requireAdmin,
  async (req, res) => {
    const pin = String(req.params.pin);
    const [app] = await db
      .select({
        appName: appRequestsTable.appName,
        packageKey: appRequestsTable.playStorePackageObjectKey,
        status: appRequestsTable.playStoreStatus,
        packageGeneratedAt: appRequestsTable.playStorePackageGeneratedAt,
        versionName: appRequestsTable.playStoreVersionName,
        packageFirstDownloadAt: appRequestsTable.playStorePackageFirstDownloadAt,
        createdAt: appRequestsTable.createdAt,
      })
      .from(appRequestsTable)
      .where(and(eq(appRequestsTable.pin, pin), retainedPlayStoreProfile))
      .limit(1);
    if (
      !app ||
      app.status !== "ready" ||
      !app.packageKey ||
      !isValidObjectKey(app.packageKey)
    ) {
      res.status(404).json({ message: "The Play Store package is not available." });
      return;
    }
    const packageExpiresAt =
      (app.packageFirstDownloadAt ?? app.packageGeneratedAt ?? app.createdAt).getTime() +
      (app.packageFirstDownloadAt ? 2 * 60 * 60 * 1000 : 3 * 24 * 60 * 60 * 1000);
    if (Date.now() >= packageExpiresAt) {
      await db
        .update(appRequestsTable)
        .set({ playStoreStatus: "expired" })
        .where(
          and(
            eq(appRequestsTable.pin, pin),
            eq(appRequestsTable.playStoreStatus, "ready"),
            eq(appRequestsTable.playStorePackageObjectKey, app.packageKey),
          ),
        );
      res.status(410).json({ message: "This Play Store ZIP has expired." });
      return;
    }
    try {
      const object = await readStoredObject(app.packageKey);
      const [downloadable] = await db
        .update(appRequestsTable)
        .set({
          playStorePackageFirstDownloadAt: sql`COALESCE(${appRequestsTable.playStorePackageFirstDownloadAt}, CURRENT_TIMESTAMP)`,
        })
        .where(
          and(
            eq(appRequestsTable.pin, pin),
            eq(appRequestsTable.playStoreStatus, "ready"),
            eq(appRequestsTable.playStorePackageObjectKey, app.packageKey),
            retainedPlayStoreProfile,
          ),
        )
        .returning({ pin: appRequestsTable.pin });
      if (!downloadable) {
        res.status(410).json({ message: "This Play Store ZIP is no longer available." });
        return;
      }
      res.setHeader("Content-Type", "application/zip");
      if (object.contentLength !== undefined) {
        res.setHeader("Content-Length", String(object.contentLength));
      }
      const safeName = app.appName.replace(/[^a-zA-Z0-9_-]/g, "_") || "app";
      const safeVersion = app.versionName?.replace(/[^0-9.]/g, "") || "1.0.0";
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="WebToAppCloud-${safeName}-v${safeVersion}.zip"`,
      );
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.once("finish", () => {
        if (res.statusCode !== 200) return;
        void incrementPublicMetric("playStoreZipDownloads").catch((error) => {
          logger.warn({ err: error, pin }, "Could not update public Play Store ZIP download metrics");
        });
      });
      object.body.on("error", (error) => {
        logger.error({ err: error, pin }, "Play Store package download stream failed");
        if (!res.headersSent) res.status(500).end();
        else res.destroy(error);
      });
      object.body.pipe(res);
    } catch {
      res.status(404).json({ message: "The Play Store package is no longer available." });
    }
  },
);

router.get("/admin/logs", requireAdmin, async (req, res) => {
  const params = ListAdminSystemLogsQueryParams.parse(req.query);
  const page = params.page;
  const pageSize = params.pageSize;
  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(systemLogsTable)
      .orderBy(desc(systemLogsTable.lastSeenAt), desc(systemLogsTable.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(systemLogsTable),
  ]);

  res.json(
    ListAdminSystemLogsResponse.parse({
      items: rows.map((log) => ({
        ...log,
        createdAt: log.createdAt.toISOString(),
        lastSeenAt: log.lastSeenAt.toISOString(),
      })),
      page,
      pageSize,
      total: Number(totalRows[0]?.value ?? 0),
    }),
  );
});

router.patch("/admin/apps/:pin", requireAdmin, async (req, res) => {
  const params = UpdateAdminAppParams.parse(req.params);
  const input = UpdateAdminAppBody.parse(req.body);
  const now = new Date();
  const [app] = await db
    .update(appRequestsTable)
    .set({ isUnlocked: input.isUnlocked })
    .where(eq(appRequestsTable.pin, params.pin))
    .returning({
      pin: appRequestsTable.pin,
      appName: appRequestsTable.appName,
      websiteUrl: appRequestsTable.websiteUrl,
        countryCode: appRequestsTable.countryCode,
      status: appRequestsTable.status,
      isUnlocked: appRequestsTable.isUnlocked,
      createdAt: appRequestsTable.createdAt,
      buildQueueEnteredAt: appRequestsTable.buildQueueEnteredAt,
      buildError: appRequestsTable.buildError,
      githubBuildDispatchedAt: appRequestsTable.githubBuildDispatchedAt,
      githubBuildStartedAt: appRequestsTable.githubBuildStartedAt,
      downloadCount: appRequestsTable.successfulDownloadCount,
      expiresAt: appRequestsTable.expiresAt,
      profileExpiresAt: sql<Date>`COALESCE(
        ${appRequestsTable.playStoreProfileExpiresAt},
        ${appRequestsTable.createdAt} + INTERVAL '14 days'
      )`,
      playStoreStatus: appRequestsTable.playStoreStatus,
    });
  if (!app) {
    res.status(404).json({ message: "App request not found." });
    return;
  }
  res.json(
    UpdateAdminAppResponse.parse({
      ...app,
      status: app.expiresAt <= now ? "expired" : app.status,
      createdAt: app.createdAt.toISOString(),
      buildQueueEnteredAt: app.buildQueueEnteredAt.toISOString(),
      githubBuildDispatchedAt: app.githubBuildDispatchedAt?.toISOString() ?? null,
      githubBuildStartedAt: app.githubBuildStartedAt?.toISOString() ?? null,
      expiresAt: app.expiresAt.toISOString(),
      downloadCount: Number(app.downloadCount),
      profileExpiresAt: toIsoTimestamp(app.profileExpiresAt),
    }),
  );
});

router.delete("/admin/apps/:pin", requireAdmin, async (req, res) => {
  const params = DeleteAdminAppParams.parse(req.params);
  const [app] = await db
    .select()
    .from(appRequestsTable)
    .where(eq(appRequestsTable.pin, params.pin))
    .limit(1);
  if (!app) {
    res.status(404).json({ message: "App request not found." });
    return;
  }

  const requestObjectKeys = [
    app.logoObjectKey,
    app.apkObjectKey,
    app.buildUploadObjectKey,
    app.playStorePackageObjectKey,
    app.playStorePreviousPackageObjectKey,
    app.playStoreSigningSourceObjectKey,
  ].filter((key): key is string => Boolean(key));
  const ticketConditions = [
    requestObjectKeys.length
      ? inArray(uploadTicketsTable.objectKey, requestObjectKeys)
      : undefined,
    app.playStoreBuildTokenHash
      ? eq(uploadTicketsTable.tokenHash, app.playStoreBuildTokenHash)
      : undefined,
  ];
  const linkedTickets = ticketConditions.some(Boolean)
    ? await db
        .select({
          tokenHash: uploadTicketsTable.tokenHash,
          objectKey: uploadTicketsTable.objectKey,
        })
        .from(uploadTicketsTable)
        .where(or(...ticketConditions))
    : [];
  const objectKeys = [
    ...new Set([
      ...requestObjectKeys,
      ...linkedTickets.map((ticket) => ticket.objectKey),
    ]),
  ];
  if (objectKeys.some((key) => !isValidObjectKey(key))) {
    logger.error(
      { appRequestId: app.id },
      "App request contains an invalid stored object key; deletion was stopped",
    );
    res.status(503).json({
      message: "This request has a file reference that cannot be safely removed. The request was kept.",
    });
    return;
  }

  const referenceConditions = [
    inArray(appRequestsTable.logoObjectKey, objectKeys),
    inArray(appRequestsTable.apkObjectKey, objectKeys),
    inArray(appRequestsTable.buildUploadObjectKey, objectKeys),
    inArray(appRequestsTable.playStorePackageObjectKey, objectKeys),
    inArray(appRequestsTable.playStorePreviousPackageObjectKey, objectKeys),
    inArray(appRequestsTable.playStoreSigningSourceObjectKey, objectKeys),
  ];
  const otherReferences = objectKeys.length
    ? await db
        .select({
          logoObjectKey: appRequestsTable.logoObjectKey,
          apkObjectKey: appRequestsTable.apkObjectKey,
          buildUploadObjectKey: appRequestsTable.buildUploadObjectKey,
          playStorePackageObjectKey: appRequestsTable.playStorePackageObjectKey,
          playStorePreviousPackageObjectKey:
            appRequestsTable.playStorePreviousPackageObjectKey,
          playStoreSigningSourceObjectKey:
            appRequestsTable.playStoreSigningSourceObjectKey,
        })
        .from(appRequestsTable)
        .where(
          and(
            ne(appRequestsTable.id, app.id),
            or(...referenceConditions),
          ),
        )
    : [];
  const sharedObjectKeys = new Set(
    otherReferences
      .flatMap((row) => [
        row.logoObjectKey,
        row.apkObjectKey,
        row.buildUploadObjectKey,
        row.playStorePackageObjectKey,
        row.playStorePreviousPackageObjectKey,
        row.playStoreSigningSourceObjectKey,
      ])
      .filter((key): key is string => Boolean(key)),
  );
  const objectKeysToDelete = objectKeys.filter((key) => !sharedObjectKeys.has(key));
  const ticketHashesToDelete = linkedTickets
    .filter(
      (ticket) =>
        !sharedObjectKeys.has(ticket.objectKey) ||
        ticket.tokenHash === app.playStoreBuildTokenHash,
    )
    .map((ticket) => ticket.tokenHash);

  try {
    await deleteBuildArtifact({
      pin: app.pin,
      artifactId: app.githubArtifactId,
    });
    for (const objectKey of objectKeysToDelete) {
      await deleteStoredObject(objectKey);
    }

    await db.transaction(async (tx) => {
      const pinHash = requestPinHash(app.pin);
      await tx
        .insert(requestPinRegistryTable)
        .values({ pinHash })
        .onConflictDoNothing();
      const ticketDeleteConditions = [
        ticketHashesToDelete.length
          ? inArray(uploadTicketsTable.tokenHash, ticketHashesToDelete)
          : undefined,
        objectKeysToDelete.length
          ? inArray(uploadTicketsTable.objectKey, objectKeysToDelete)
          : undefined,
      ];
      if (ticketDeleteConditions.some(Boolean)) {
        await tx.delete(uploadTicketsTable).where(or(...ticketDeleteConditions));
      }
      const packageApplicationId =
        app.playStoreApplicationId?.trim().toLowerCase() || null;
      const [packageReservation] = packageApplicationId
        ? await tx
            .select({ appRequestId: playStorePackageNamesTable.appRequestId })
            .from(playStorePackageNamesTable)
            .where(
              eq(playStorePackageNamesTable.applicationId, packageApplicationId),
            )
            .limit(1)
        : [];
      const [otherPackageAssignment] = packageApplicationId
        ? await tx
            .select({ id: appRequestsTable.id })
            .from(appRequestsTable)
            .where(
              and(
                ne(appRequestsTable.id, app.id),
                sql`lower(${appRequestsTable.playStoreApplicationId}) = ${packageApplicationId}`,
              ),
            )
            .limit(1)
        : [];
      const reservationBelongsToAnotherRequest =
        packageReservation?.appRequestId != null &&
        packageReservation.appRequestId !== app.id;
      if (!otherPackageAssignment && !reservationBelongsToAnotherRequest) {
        const packageReservationConditions = [
          eq(playStorePackageNamesTable.appRequestId, app.id),
          packageApplicationId
            ? eq(playStorePackageNamesTable.applicationId, packageApplicationId)
            : undefined,
        ];
        await tx
          .delete(playStorePackageNamesTable)
          .where(or(...packageReservationConditions));
      }
      await tx
        .delete(systemLogsTable)
        .where(sql`(${systemLogsTable.meta}->>'appRequestId' = ${String(app.id)}
          OR ${systemLogsTable.meta}->>'pin' = ${app.pin})`);
      const [deleted] = await tx
        .delete(appRequestsTable)
        .where(eq(appRequestsTable.id, app.id))
        .returning({ id: appRequestsTable.id });
      if (!deleted) {
        throw new Error("App request changed while permanent deletion was in progress.");
      }
    });
  } catch (error) {
    logger.error(
      { err: error, appRequestId: app.id },
      "Could not completely remove an app request and its stored files",
    );
    res.status(503).json({
      message:
        "Some related files could not be removed, so the request was kept. Please retry after storage and GitHub are available.",
    });
    return;
  }

  res.json({ success: true });
});

async function ensurePaymentImage(objectKey: string | null | undefined): Promise<boolean> {
  if (!objectKey) return true;
  const [ticket] = await db
    .select()
    .from(uploadTicketsTable)
    .where(
      and(
        eq(uploadTicketsTable.objectKey, objectKey),
        eq(uploadTicketsTable.purpose, "payment_qr"),
        gte(uploadTicketsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!ticket) return false;
  if (ticket.uploadedAt) return true;
  if (!(await verifyStoredObject(objectKey, ticket.sizeBytes))) return false;
  await db
    .update(uploadTicketsTable)
    .set({ uploadedAt: new Date() })
    .where(eq(uploadTicketsTable.tokenHash, ticket.tokenHash));
  return true;
}

router.get("/admin/payment-methods", requireAdmin, async (_req, res) => {
  const rows = await db.select().from(paymentMethodsTable).orderBy(desc(paymentMethodsTable.id));
  res.json(ListPaymentMethodsResponse.parse(rows));
});

router.post("/admin/payment-methods", requireAdmin, async (req, res) => {
  const input = CreatePaymentMethodBody.parse(req.body);
  if (!(await ensurePaymentImage(input.qrObjectKey))) {
    res.status(400).json({ message: "The QR image is missing or expired." });
    return;
  }
  const [row] = await db
    .insert(paymentMethodsTable)
    .values(input)
    .returning();
  res.status(201).json(CreatePaymentMethodResponse.parse(row));
});

router.put("/admin/payment-methods/:id", requireAdmin, async (req, res) => {
  const { id } = UpdatePaymentMethodParams.parse(req.params);
  const input = UpdatePaymentMethodBody.parse(req.body);
  if (!(await ensurePaymentImage(input.qrObjectKey))) {
    res.status(400).json({ message: "The QR image is missing or expired." });
    return;
  }
  const [row] = await db
    .update(paymentMethodsTable)
    .set(input)
    .where(eq(paymentMethodsTable.id, id))
    .returning();
  if (!row) {
    res.status(404).json({ message: "Payment method not found." });
    return;
  }
  res.json(UpdatePaymentMethodResponse.parse(row));
});

router.delete("/admin/payment-methods/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const parsed = Number(id);
  if (!Number.isInteger(parsed) || parsed < 1) {
    res.status(400).json({ message: "Invalid payment method ID." });
    return;
  }
  const [row] = await db
    .delete(paymentMethodsTable)
    .where(eq(paymentMethodsTable.id, parsed))
    .returning({ qrObjectKey: paymentMethodsTable.qrObjectKey });
  if (!row) {
    res.status(404).json({ message: "Payment method not found." });
    return;
  }
  if (row.qrObjectKey) {
    const [stillUsed] = await db
      .select({ id: paymentMethodsTable.id })
      .from(paymentMethodsTable)
      .where(eq(paymentMethodsTable.qrObjectKey, row.qrObjectKey))
      .limit(1);
    if (!stillUsed) {
      await deleteStoredObject(row.qrObjectKey).catch((error) =>
        logger.warn({ err: error }, "Could not remove unused payment image"),
      );
    }
  }
  res.json(DeletePaymentMethodResponse.parse({ success: true }));
});

router.get("/admin/contacts", requireAdmin, async (_req, res) => {
  const rows = await db.select().from(contactSettingsTable).orderBy(desc(contactSettingsTable.id));
  res.json(ListContactsResponse.parse(rows));
});

router.post("/admin/contacts", requireAdmin, async (req, res) => {
  const input = CreateContactBody.parse(req.body);
  const [row] = await db.insert(contactSettingsTable).values(input).returning();
  res.status(201).json(CreateContactResponse.parse(row));
});

router.put("/admin/contacts/:id", requireAdmin, async (req, res) => {
  const { id } = UpdateContactParams.parse(req.params);
  const input = UpdateContactBody.parse(req.body);
  const [row] = await db
    .update(contactSettingsTable)
    .set(input)
    .where(eq(contactSettingsTable.id, id))
    .returning();
  if (!row) {
    res.status(404).json({ message: "Support contact not found." });
    return;
  }
  res.json(UpdateContactResponse.parse(row));
});

router.delete("/admin/contacts/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const parsed = Number(id);
  if (!Number.isInteger(parsed) || parsed < 1) {
    res.status(400).json({ message: "Invalid contact ID." });
    return;
  }
  const [row] = await db
    .delete(contactSettingsTable)
    .where(eq(contactSettingsTable.id, parsed))
    .returning({ id: contactSettingsTable.id });
  if (!row) {
    res.status(404).json({ message: "Support contact not found." });
    return;
  }
  res.json(DeleteContactResponse.parse({ success: true }));
});

export default router;
