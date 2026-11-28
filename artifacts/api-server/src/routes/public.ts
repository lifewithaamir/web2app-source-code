import { randomBytes } from "node:crypto";
import {
  isRuntimeLogSinkAuthorized,
  parseRuntimeLogBatch,
} from "../lib/runtime-log-sink";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  CreateCaptchaResponse,
  GetPublicConfigResponse,
  GetPublicImpactStatsResponse,
  ReportClientErrorBody,
  ReportClientErrorResponse,
  RecordContactClickBody,
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import {
  appRequestsTable,
  adUnitsTable,
  contactSettingsTable,
  contactClicksTable,
  paymentMethodsTable,
  siteSettingsTable,
  uploadTicketsTable,
  visitorAnalyticsTable,
} from "@workspace/db/schema";
import { requireAdmin } from "../lib/auth";
import { publicUrlOrRelative, getApkBuildEstimate } from "../lib/builds";
import { logger } from "../lib/logger";
import { persistSystemLog } from "../lib/system-logs";
import { siteUrl } from "../lib/marketing";
import { getPublicImpactStats } from "../lib/public-metrics";
import {
  allowRequest,
  clientAddress,
  createCaptcha,
  keyedDigest,
  tokenDigest,
} from "../lib/security";
import {
  createObjectKey,
  isSupportedMime,
  readStoredObject,
  writeStoredImage,
  writeStoredPlayStoreSigningSource,
  writeLocalUploadStream,
  type UploadMime,
  type UploadPurpose,
} from "../lib/storage";
import {
  createUploadTicketWithCapacity,
  StorageCapacityError,
} from "../lib/storage-capacity";

const router: IRouter = Router();
const LOGO_LIMIT = 5 * 1024 * 1024;
const APK_LIMIT = 120 * 1024 * 1024;
const PLAY_STORE_PACKAGE_LIMIT = 350 * 1024 * 1024;
const PLAY_STORE_SIGNING_SOURCE_LIMIT = 12 * 1024 * 1024;

function feeFromEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  const value = raw === undefined ? fallback : Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${key} must be a non-negative number.`);
  }
  return value;
}

async function recordVisitor(req: Request): Promise<void> {
  const ipHash = keyedDigest(`visitor:${clientAddress(req)}`);
  const recent = await db
    .select({ id: visitorAnalyticsTable.id })
    .from(visitorAnalyticsTable)
    .where(
      and(
        eq(visitorAnalyticsTable.ipHash, ipHash),
        gt(
          visitorAnalyticsTable.visitedAt,
          new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
        ),
      ),
    )
    .limit(1);
  await db.insert(visitorAnalyticsTable).values({
    ipHash,
    userAgent: String(req.headers["user-agent"] ?? "").slice(0, 512),
    isReturning: recent.length > 0,
  });
}

router.get("/public/config", async (req, res) => {
  void recordVisitor(req).catch((error) => {
    logger.warn({ err: error }, "Public visitor analytics could not be recorded");
  });
  const [contacts, paymentMethods, siteSettings, activeAds] = await Promise.all([
    db
    .select({
      category: contactSettingsTable.category,
      labelName: contactSettingsTable.labelName,
      phoneNumber: contactSettingsTable.phoneNumber,
      messageTemplate: contactSettingsTable.messageTemplate,
    })
    .from(contactSettingsTable)
    .where(eq(contactSettingsTable.isActive, true))
    .orderBy(desc(contactSettingsTable.id)),
    db
    .select({
      currencyName: paymentMethodsTable.currencyName,
      extraDetails: paymentMethodsTable.extraDetails,
      qrObjectKey: paymentMethodsTable.qrObjectKey,
    })
    .from(paymentMethodsTable)
    .where(eq(paymentMethodsTable.isActive, true))
    .orderBy(desc(paymentMethodsTable.id)),
    db.select().from(siteSettingsTable).where(eq(siteSettingsTable.id, 1)).limit(1),
    db
      .select({
        id: adUnitsTable.id,
        name: adUnitsTable.name,
        placement: adUnitsTable.placement,
        clientId: adUnitsTable.clientId,
        slotId: adUnitsTable.slotId,
        format: adUnitsTable.format,
        responsive: adUnitsTable.responsive,
      })
      .from(adUnitsTable)
      .where(eq(adUnitsTable.isActive, true))
      .orderBy(desc(adUnitsTable.id)),
  ]);
  const settings = siteSettings[0];
  const buildEstimate = await getApkBuildEstimate();
  const data = GetPublicConfigResponse.parse({
    brandName: process.env.BRAND_NAME ?? "WebToApp Cloud",
    slogan: process.env.BRAND_SLOGAN ?? "Build, convert, launch.",
    downloadFeeUsd: feeFromEnv("DOWNLOAD_FEE_USD", 5),
    downloadFeeRequired: settings?.downloadFeeRequired ?? false,
    playStoreOfferUsd: Number(settings?.playStoreOfferUsd ?? 0),
    buildEstimateMinutes: buildEstimate.minutes,
    buildEstimateSampleCount: buildEstimate.sampleCount,
    buildEstimateSource: buildEstimate.source,
    siteUrl: siteUrl(),
    demoVideoTitle: settings?.demoVideoTitle ?? "How to Create & Download Your App",
    demoVideoEmbedUrl: settings?.demoVideoUrl ?? null,
    googleTagId: settings?.googleTagId ?? null,
    activeAds,
    paymentMethods: paymentMethods.map((method) => ({
      currencyName: method.currencyName,
      extraDetails: method.extraDetails,
      qrUrl: method.qrObjectKey
        ? publicUrlOrRelative(`/api/files/${method.qrObjectKey}`)
        : null,
    })),
    contacts,
  });
  res.json(data);
});

router.get("/public/impact-stats", async (_req, res) => {
  try {
    const stats = await getPublicImpactStats();
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(GetPublicImpactStatsResponse.parse(stats));
  } catch (error) {
    logger.error({ err: error }, "Public impact statistics could not be loaded");
    res.status(503).json({ message: "Public activity statistics are temporarily unavailable." });
  }
});

router.post("/telemetry/client-errors", async (req, res): Promise<void> => {
  const input = ReportClientErrorBody.parse(req.body);
  const rate = await allowRequest(
    `client-error:${clientAddress(req)}`,
    20,
    10 * 60 * 1000,
    10 * 60 * 1000,
  );
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds ?? 60));
    res.status(429).json({ message: "Too many error reports." });
    return;
  }

  const redactPin = (value: string) =>
    value.replace(/\bpin(?:\s*(?:number|code))?\s*[:#-]?\s*\d{6,8}\b/gi, "PIN [redacted]");
  const route = redactPin((input.route ?? "/").split("?")[0]).slice(0, 256);
  await persistSystemLog({
    level: "error",
    message: `Browser ${input.kind}: ${redactPin(input.message)}`,
    stack: input.stack ?? null,
    meta: {
      source: input.source,
      kind: input.kind,
      route,
      componentStack: input.componentStack ?? null,
    },
  });
  res.status(202).json(ReportClientErrorResponse.parse({ success: true }));
});

const receiveRuntimeLogs = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const configuredToken =
    process.env.RUNTIME_LOG_SINK_TOKEN?.trim() ||
    process.env.NORTHFLANK_LOG_SINK_TOKEN?.trim();
  if (!configuredToken || configuredToken.length < 32) {
    res.status(503).json({ message: "Runtime log forwarding is not configured." });
    return;
  }
  if (!isRuntimeLogSinkAuthorized(req.headers.authorization, configuredToken)) {
    res.status(401).json({ message: "Runtime log sink authorization failed." });
    return;
  }

  const parsed = parseRuntimeLogBatch(req.body);
  if (!parsed.ok) {
    res.status(parsed.reason === "too_many" ? 413 : 400).json({
      message: parsed.reason === "too_many"
        ? "The log batch contains too many entries."
        : "The log batch must be a JSON object or array of objects.",
    });
    return;
  }

  for (let index = 0; index < parsed.logs.length; index += 10) {
    await Promise.all(parsed.logs.slice(index, index + 10).map((entry) => persistSystemLog(entry)));
  }
  res.status(202).json({
    accepted: parsed.received,
    recorded: parsed.logs.length,
    ignored: parsed.received - parsed.logs.length,
  });
};

router.post("/telemetry/runtime", receiveRuntimeLogs);
// Keep the previous host-specific URL as a compatibility alias during migration.
router.post("/telemetry/northflank", receiveRuntimeLogs);

router.post("/security/captcha", async (req, res) => {
  const rate = await allowRequest(
    `captcha:${clientAddress(req)}`,
    20,
    10 * 60 * 1000,
    5 * 60 * 1000,
  );
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds ?? 60));
    res.status(429).json({ message: "Please wait before requesting another challenge." });
    return;
  }
  const data = CreateCaptchaResponse.parse(await createCaptcha());
  res.status(201).json(data);
});

router.post("/analytics/contact-click", async (req, res) => {
  const input = RecordContactClickBody.parse(req.body);
  const ip = clientAddress(req);
  const rate = await allowRequest(
    `contact-click:${ip}:${input.category}`,
    30,
    15 * 60 * 1000,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    res.status(429).json({ message: "Too many support-link clicks." });
    return;
  }
  await db.insert(contactClicksTable).values({
    category: input.category,
    ipHash: keyedDigest(`contact:${ip}`),
  });
  res.json({ success: true });
});

router.post(
  "/uploads/request-url",
  async (req, res, next) => {
    const parsed = RequestUploadUrlBody.safeParse(req.body);
    if (parsed.success && parsed.data.purpose === "payment_qr") {
      return requireAdmin(req, res, next);
    }
    next();
  },
  async (req, res) => {
    const input = RequestUploadUrlBody.parse(req.body);
    const rate = await allowRequest(
      `upload:${clientAddress(req)}:${input.purpose}`,
      input.purpose === "app_logo" ? 8 : 15,
      10 * 60 * 1000,
      10 * 60 * 1000,
    );
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds ?? 60));
      res.status(429).json({ message: "Too many upload requests. Please wait and try again." });
      return;
    }
    if (!isSupportedMime(input.contentType) || input.sizeBytes > LOGO_LIMIT) {
      res.status(400).json({ message: "Choose a PNG, JPG, or WebP image no larger than 5 MB." });
      return;
    }
    const objectKey = createObjectKey(input.contentType as UploadMime);
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    let result: ReturnType<typeof RequestUploadUrlResponse.parse>;
    try {
      const uploadUrl = `/api/uploads/proxy?token=${encodeURIComponent(token)}`;
      result = RequestUploadUrlResponse.parse({
        uploadUrl,
        objectKey,
        publicUrl: publicUrlOrRelative(`/api/files/${objectKey}`),
      });
    } catch (error) {
      res.locals.systemLogCaptured = true;
      logger.error({ err: error, purpose: input.purpose }, "Could not prepare an upload URL");
      res.status(503).json({
        message: "Image storage is temporarily unavailable. Please try again later.",
      });
      return;
    }
    try {
      await createUploadTicketWithCapacity({
        tokenHash: tokenDigest(token),
        objectKey,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        purpose: input.purpose as UploadPurpose,
        expiresAt,
      });
    } catch (error) {
      if (error instanceof StorageCapacityError) {
        res.status(507).json({
          message:
            "Storage is full right now. Please try again shortly while older APK files are cleared.",
        });
        return;
      }
      res.locals.systemLogCaptured = true;
      logger.error({ err: error, purpose: input.purpose }, "Could not create an upload ticket");
      res.status(503).json({
        message: "The upload request could not be saved. Please try again later.",
      });
      return;
    }
    res.json(result);
  },
);

router.put("/uploads/proxy", async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  if (token.length < 32 || token.length > 128) {
    res.status(401).json({ message: "Upload token is invalid." });
    return;
  }
  const tokenHash = tokenDigest(token);
  const [ticket] = await db
    .select()
    .from(uploadTicketsTable)
    .where(
      and(
        eq(uploadTicketsTable.tokenHash, tokenHash),
        gt(uploadTicketsTable.expiresAt, new Date()),
        isNull(uploadTicketsTable.uploadedAt),
      ),
    )
    .limit(1);
  const isSigningSource =
    ticket?.purpose === "play_store_source" ||
    ticket?.purpose === "play_store_vault";
  const isImageUpload =
    ticket?.purpose === "app_logo" || ticket?.purpose === "payment_qr";
  if (!ticket || (!isImageUpload && !isSigningSource)) {
    res.status(401).json({ message: "Upload token expired or has an invalid purpose." });
    return;
  }
  const requiresExactTicketSize = ticket.purpose !== "play_store_vault";
  const uploadLimit = isSigningSource ? PLAY_STORE_SIGNING_SOURCE_LIMIT : LOGO_LIMIT;

  const contentType = String(req.headers["content-type"] ?? "").split(";")[0] as UploadMime;
  if (
    contentType !== ticket.contentType ||
    !isSupportedMime(contentType) ||
    (isSigningSource && contentType !== "application/zip")
  ) {
    res.status(400).json({ message: "The uploaded file type does not match the request." });
    return;
  }

  const declaredLength = Number(req.headers["content-length"]);
  if (!Number.isSafeInteger(declaredLength) || declaredLength <= 0) {
    logger.warn(
      { purpose: ticket.purpose, declaredLength },
      "Rejected upload with an invalid Content-Length",
    );
    res.status(400).json({ message: "A valid upload size is required." });
    return;
  }
  if (declaredLength > uploadLimit) {
    logger.warn(
      {
        purpose: ticket.purpose,
        declaredLength,
        uploadLimit,
      },
      "Rejected upload above its configured size limit",
    );
    res.status(413).json({
      message: `Upload size ${declaredLength} bytes exceeds the ${uploadLimit}-byte limit.`,
    });
    return;
  }
  if (requiresExactTicketSize && declaredLength !== ticket.sizeBytes) {
    logger.warn(
      {
        purpose: ticket.purpose,
        declaredLength,
        ticketSizeBytes: ticket.sizeBytes,
      },
      "Rejected upload whose size does not match its fixed ticket",
    );
    res.status(400).json({
      message: `Upload size ${declaredLength} bytes does not match the ${ticket.sizeBytes}-byte reservation.`,
    });
    return;
  }

  const rate = await allowRequest(
    `upload-token:${tokenHash}`,
    3,
    30 * 60 * 1000,
    30 * 60 * 1000,
  );
  if (!rate.allowed) {
    res.status(429).json({ message: "Upload token has been temporarily rate limited." });
    return;
  }

  const chunks: Buffer[] = [];
  let sizeBytes = 0;
  try {
    for await (const chunk of req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      sizeBytes += bytes.length;
      if (sizeBytes > uploadLimit) {
        logger.warn(
          { purpose: ticket.purpose, uploadedBytes: sizeBytes, uploadLimit },
          "Rejected streamed upload above its configured size limit",
        );
        res.status(413).json({
          message: `Upload size exceeds the ${uploadLimit}-byte limit.`,
        });
        return;
      }
      chunks.push(bytes);
    }
  } catch (error) {
    res.locals.systemLogCaptured = true;
    logger.error({ err: error, purpose: ticket.purpose }, "Could not read uploaded file");
    res.status(400).json({
      message: isSigningSource
        ? "The signing-key bundle could not be read."
        : "The uploaded image could not be read.",
    });
    return;
  }
  if (
    sizeBytes !== declaredLength ||
    (requiresExactTicketSize && sizeBytes !== ticket.sizeBytes)
  ) {
    res.status(400).json({ message: "Uploaded file size does not match the request." });
    return;
  }

  try {
    const fileBytes = Buffer.concat(chunks, sizeBytes);
    if (isSigningSource) {
      await writeStoredPlayStoreSigningSource(ticket.objectKey, fileBytes);
    } else {
      await writeStoredImage(ticket.objectKey, contentType, fileBytes);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("content does not match") || error.message.includes("valid ZIP"))
    ) {
      res.status(400).json({
        message: isSigningSource
          ? "The signing-key bundle is not a valid ZIP archive."
          : "The uploaded image is not a valid image of that type.",
      });
      return;
    }
    res.locals.systemLogCaptured = true;
    logger.error({ err: error, purpose: ticket.purpose }, "Could not store uploaded file");
    res.status(503).json({
      message: isSigningSource
        ? "Signing-key storage is temporarily unavailable. Please try again."
        : "Image storage is temporarily unavailable. Please try again.",
    });
    return;
  }

  await db
    .update(uploadTicketsTable)
    .set({ sizeBytes, uploadedAt: new Date() })
    .where(eq(uploadTicketsTable.tokenHash, tokenHash));
  res.json({ success: true });
});

router.put("/uploads/local", async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  if (token.length < 32 || token.length > 128) {
    res.status(401).json({ message: "Upload token is invalid." });
    return;
  }
  const tokenHash = tokenDigest(token);
  const [ticket] = await db
    .select()
    .from(uploadTicketsTable)
    .where(
      and(
        eq(uploadTicketsTable.tokenHash, tokenHash),
        gt(uploadTicketsTable.expiresAt, new Date()),
        isNull(uploadTicketsTable.uploadedAt),
      ),
    )
    .limit(1);
  if (!ticket) {
    res.status(401).json({ message: "Upload token expired or already used." });
    return;
  }
  const contentType = String(req.headers["content-type"] ?? "").split(";")[0] as UploadMime;
  if (contentType !== ticket.contentType || !isSupportedMime(contentType)) {
    res.status(400).json({ message: "The uploaded file type does not match the request." });
    return;
  }
  const isApk = ticket.purpose === "apk_build";
  const isPlayStorePackage = ticket.purpose === "play_store_package";
  const isPlayStoreSigningSource = ticket.purpose === "play_store_source";
  const isPlayStoreVault = ticket.purpose === "play_store_vault";
  const expectsFixedTicketSize =
    !isApk && !isPlayStorePackage && !isPlayStoreVault;
  const verifiesDeclaredLength =
    isApk || isPlayStorePackage || isPlayStoreSigningSource || isPlayStoreVault;
  const maxBytes = isApk
    ? APK_LIMIT
    : isPlayStorePackage
      ? PLAY_STORE_PACKAGE_LIMIT
      : isPlayStoreSigningSource || isPlayStoreVault
        ? PLAY_STORE_SIGNING_SOURCE_LIMIT
      : LOGO_LIMIT;
  const declaredLength = Number(req.headers["content-length"]);
  if (
    !Number.isSafeInteger(declaredLength) ||
    declaredLength <= 0 ||
    declaredLength > maxBytes ||
    (expectsFixedTicketSize && declaredLength !== ticket.sizeBytes)
  ) {
    res.status(413).json({ message: "The uploaded file is larger than allowed." });
    return;
  }
  const rate = await allowRequest(`upload-token:${tokenHash}`, 3, 30 * 60 * 1000, 30 * 60 * 1000);
  if (!rate.allowed) {
    res.status(429).json({ message: "Upload token has been temporarily rate limited." });
    return;
  }
  let sizeBytes: number;
  try {
    sizeBytes = await writeLocalUploadStream(
      ticket.objectKey,
      contentType,
      req,
      maxBytes,
    );
  } catch (error) {
    const tooLarge =
      error instanceof Error && error.message.includes("Upload exceeds");
    res.status(tooLarge ? 413 : 400).json({
      message: tooLarge
        ? "The uploaded file is larger than allowed."
        : "The uploaded file is invalid or could not be stored.",
    });
    return;
  }
  if (
    (expectsFixedTicketSize && sizeBytes !== ticket.sizeBytes) ||
    (verifiesDeclaredLength && sizeBytes !== declaredLength)
  ) {
    res.status(400).json({ message: "Uploaded file size does not match the request." });
    return;
  }
  await db
    .update(uploadTicketsTable)
    .set({ sizeBytes, uploadedAt: new Date() })
    .where(eq(uploadTicketsTable.tokenHash, tokenHash));
  res.json({ success: true });
});

router.get("/files/:objectKey", async (req, res) => {
  const objectKey = String(req.params.objectKey);
  const [logo] = await db
    .select({ objectKey: appRequestsTable.logoObjectKey })
    .from(appRequestsTable)
    .where(
      and(
        eq(appRequestsTable.logoObjectKey, objectKey),
        gt(appRequestsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const [qr] = await db
    .select({ objectKey: paymentMethodsTable.qrObjectKey })
    .from(paymentMethodsTable)
    .where(and(eq(paymentMethodsTable.qrObjectKey, objectKey), eq(paymentMethodsTable.isActive, true)))
    .limit(1);
  if (!logo && !qr) {
    res.status(404).json({ message: "File not found." });
    return;
  }
  try {
    const object = await readStoredObject(objectKey);
    res.setHeader("Content-Type", object.contentType);
    res.setHeader("Content-Length", String(object.contentLength ?? ""));
    res.setHeader("Cache-Control", "public, max-age=3600, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    object.body.pipe(res);
  } catch {
    res.status(404).json({ message: "File not found." });
  }
});

export default router;
