import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, count, desc, eq, gte, inArray, lt, lte, or, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  AdminLoginBody,
  AdminLoginResponse,
  CreateContactBody,
  CreateContactResponse,
  CreatePaymentMethodBody,
  CreatePaymentMethodResponse,
  DeleteContactResponse,
  DeletePaymentMethodResponse,
  GetAdminDashboardResponse,
  GetAdminSessionResponse,
  ListAdminAppsQueryParams,
  ListAdminAppsResponse,
  ListAdminSystemLogsQueryParams,
  ListAdminSystemLogsResponse,
  ListContactsResponse,
  ListPaymentMethodsResponse,
  GetAdminStorageUsageResponse,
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
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import {
  adminSessionsTable,
  appRequestsTable,
  contactClicksTable,
  contactSettingsTable,
  paymentMethodsTable,
  systemLogsTable,
  uploadTicketsTable,
  visitorAnalyticsTable,
} from "@workspace/db/schema";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_IDLE_MS,
  ensureAdminSessionUser,
  requireAdmin,
} from "../lib/auth";
import {
  allowRequest,
  clientAddress,
  sessionCookieOptions,
  tokenDigest,
  verifyCaptcha,
} from "../lib/security";
import { deleteStoredObject, verifyStoredObject } from "../lib/storage";
import { logger } from "../lib/logger";
import {
  getStorageUsageSnapshot,
  StorageCapacityError,
  updateStorageLimitBytes,
  STORAGE_GB_BYTES,
} from "../lib/storage-capacity";

const router: IRouter = Router();
const queueAlias = sql.identifier("queue_requests");
const appsTableIdentifier = sql.identifier("web2app_app_requests");

router.post("/admin/login", async (req, res) => {
  const input = AdminLoginBody.parse(req.body);
  const rate = await allowRequest(
    `admin-login:${clientAddress(req)}`,
    8,
    15 * 60 * 1000,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds ?? 900));
    res.status(429).json({ message: "Too many sign-in attempts. Please wait and try again." });
    return;
  }
  if (!(await verifyCaptcha(input.captchaId, input.captchaAnswer, true))) {
    res.status(401).json({ message: "Login ID or verification code is invalid." });
    return;
  }
  const configuredLoginId = process.env.ADMIN_LOGIN_ID;
  if (!configuredLoginId) {
    res.status(503).json({
      message: "Admin login is not configured. Set ADMIN_LOGIN_ID in Replit Secrets.",
    });
    return;
  }
  const suppliedDigest = createHash("sha256").update(input.loginId).digest();
  const configuredDigest = createHash("sha256").update(configuredLoginId).digest();
  if (!timingSafeEqual(suppliedDigest, configuredDigest)) {
    res.status(401).json({ message: "Login ID or verification code is invalid." });
    return;
  }
  const user = await ensureAdminSessionUser();
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + ADMIN_IDLE_MS);
  await db.insert(adminSessionsTable).values({
    tokenHash: tokenDigest(token),
    adminUserId: user.id,
    lastActivityAt: new Date(),
    expiresAt,
  });
  res.cookie(ADMIN_COOKIE_NAME, token, sessionCookieOptions(ADMIN_IDLE_MS));
  res.json(AdminLoginResponse.parse({ authenticated: true, username: user.username }));
});

router.get("/admin/session", requireAdmin, (_req, res) => {
  const admin = res.locals.admin as { username: string };
  res.json(GetAdminSessionResponse.parse({ authenticated: true, username: admin.username }));
});

router.post("/admin/logout", requireAdmin, async (_req, res) => {
  const admin = res.locals.admin as { tokenHash: string };
  await db.delete(adminSessionsTable).where(eq(adminSessionsTable.tokenHash, admin.tokenHash));
  res.clearCookie(ADMIN_COOKIE_NAME, sessionCookieOptions(0));
  res.json({ success: true });
});

router.get("/admin/dashboard", requireAdmin, async (_req, res) => {
  const now = new Date();
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [
    visitors,
    returning,
    apps,
    building,
    ready,
    unlocked,
    playStore,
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
  ]);
  res.json(
    GetAdminDashboardResponse.parse({
      dailyVisitors: Number(visitors[0]?.value ?? 0),
      returningVisitors: Number(returning[0]?.value ?? 0),
      totalApps: Number(apps[0]?.value ?? 0),
      buildsInProgress: Number(building[0]?.value ?? 0),
      readyApps: Number(ready[0]?.value ?? 0),
      unlockedApps: Number(unlocked[0]?.value ?? 0),
      playStoreInquiries: Number(playStore[0]?.value ?? 0),
    }),
  );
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
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize ?? 20)));
  const filters = and(
    params.queueOnly
      ? inArray(appRequestsTable.status, ["queued", "building"])
      : undefined,
    params.status ? eq(appRequestsTable.status, params.status) : undefined,
    params.pin ? eq(appRequestsTable.pin, params.pin) : undefined,
  );
  const queueNumber = sql<number | null>`
    CASE
      WHEN ${appsTableIdentifier}.${sql.identifier("status")} IN ('queued', 'building') THEN (
        SELECT COUNT(*)::int
        FROM ${appRequestsTable} AS ${queueAlias}
        WHERE ${queueAlias}.${sql.identifier("status")} IN ('queued', 'building')
          AND (
            ${queueAlias}.${sql.identifier("created_at")} <
              ${appsTableIdentifier}.${sql.identifier("created_at")}
            OR (
              ${queueAlias}.${sql.identifier("created_at")} =
                ${appsTableIdentifier}.${sql.identifier("created_at")}
              AND ${queueAlias}.${sql.identifier("id")} <=
                ${appsTableIdentifier}.${sql.identifier("id")}
            )
          )
      )
      ELSE NULL
    END
  `;
  const ordering = params.queueOnly
    ? [asc(appRequestsTable.createdAt), asc(appRequestsTable.id)]
    : [desc(appRequestsTable.createdAt), desc(appRequestsTable.id)];
  const [rows, totalRows] = await Promise.all([
    db
      .select({
        pin: appRequestsTable.pin,
        appName: appRequestsTable.appName,
        websiteUrl: appRequestsTable.websiteUrl,
        status: appRequestsTable.status,
        isUnlocked: appRequestsTable.isUnlocked,
        createdAt: appRequestsTable.createdAt,
        expiresAt: appRequestsTable.expiresAt,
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
        status: app.status,
        createdAt: app.createdAt.toISOString(),
        expiresAt: app.expiresAt.toISOString(),
      })),
      page,
      pageSize,
      total: Number(totalRows[0]?.value ?? 0),
    }),
  );
});

router.get("/admin/logs", requireAdmin, async (req, res) => {
  const params = ListAdminSystemLogsQueryParams.parse(req.query);
  const page = params.page;
  const pageSize = params.pageSize;
  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(systemLogsTable)
      .orderBy(desc(systemLogsTable.createdAt), desc(systemLogsTable.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(systemLogsTable),
  ]);

  res.json(
    ListAdminSystemLogsResponse.parse({
      items: rows.map((log) => ({
        ...log,
        createdAt: log.createdAt.toISOString(),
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
  const [app] = await db
    .update(appRequestsTable)
    .set({ isUnlocked: input.isUnlocked })
    .where(eq(appRequestsTable.pin, params.pin))
    .returning({
      pin: appRequestsTable.pin,
      appName: appRequestsTable.appName,
      websiteUrl: appRequestsTable.websiteUrl,
      status: appRequestsTable.status,
      isUnlocked: appRequestsTable.isUnlocked,
      createdAt: appRequestsTable.createdAt,
      expiresAt: appRequestsTable.expiresAt,
    });
  if (!app) {
    res.status(404).json({ message: "App request not found." });
    return;
  }
  res.json(
    UpdateAdminAppResponse.parse({
      ...app,
      createdAt: app.createdAt.toISOString(),
      expiresAt: app.expiresAt.toISOString(),
    }),
  );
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
