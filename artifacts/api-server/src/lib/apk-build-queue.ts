import { randomBytes } from "node:crypto";
import { and, asc, count, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { appRequestsTable, uploadTicketsTable } from "@workspace/db/schema";
import { createUploadUrl, deleteStoredObject, isValidObjectKey } from "./storage";
import {
  dispatchBuild,
  findMatchingApkWorkflowRun,
  getWorkflowFailedSteps,
  getApkWorkflowRun,
  listApkWorkflowRuns,
  publicUrl,
  type ApkWorkflowRun,
} from "./builds";
import { logger } from "./logger";
import { persistSystemLog } from "./system-logs";
import { tokenDigest } from "./security";
import { failedAppDataExpiresAt } from "./failed-app-retention";

const BUILD_QUEUE_LOCK_NAMESPACE = 73_002;
const BUILD_QUEUE_LOCK_ID = 1;
const BUILD_QUEUE_INTERVAL_MS = 5_000;
export const APK_MIME = "application/vnd.android.package-archive";
export const BUILD_UPLOAD_LIMIT = 120 * 1024 * 1024;
const RUN_RECONCILE_INTERVAL_MS = 60_000;
const NO_RUN_START_TIMEOUT_MS = 10 * 60_000;
let lastRunReconcileAt = 0;

export function apkBuildConcurrencyLimit(): number {
  const value = Number(process.env.GITHUB_APK_BUILD_CONCURRENCY ?? 2);
  return Number.isInteger(value) && value >= 1 && value <= 4 ? value : 2;
}

async function dispatchNextQueuedBuild(): Promise<boolean> {
  const reservation = await db.transaction(async (tx) => {
    const [app] = await tx
      .select()
      .from(appRequestsTable)
      .where(
        and(
          eq(appRequestsTable.status, "queued"),
          isNull(appRequestsTable.githubBuildDispatchedAt),
          gt(appRequestsTable.expiresAt, new Date()),
        ),
      )
      .orderBy(asc(appRequestsTable.buildQueueEnteredAt), asc(appRequestsTable.id))
      .for("update", { skipLocked: true })
      .limit(1);
    if (!app) return null;
    if (!app.buildUploadObjectKey) {
      await tx
        .update(appRequestsTable)
        .set({
          status: "failed",
          failedDataExpiresAt: failedAppDataExpiresAt(),
          buildError: "Build storage could not be reserved. Please retry the request.",
        })
        .where(eq(appRequestsTable.id, app.id));
      return { missingTicket: true as const };
    }
    const [ticket] = await tx
      .select()
      .from(uploadTicketsTable)
      .where(
        and(
          eq(uploadTicketsTable.objectKey, app.buildUploadObjectKey),
          eq(uploadTicketsTable.purpose, "apk_build"),
          gt(uploadTicketsTable.expiresAt, new Date()),
        ),
      )
      .for("update")
      .limit(1);
    if (!ticket) {
      await tx
        .update(appRequestsTable)
        .set({
          status: "failed",
          failedDataExpiresAt: failedAppDataExpiresAt(),
          buildError: "Build storage reservation expired before a runner was available. Please retry.",
        })
        .where(eq(appRequestsTable.id, app.id));
      return { missingTicket: true as const };
    }
    const uploadToken = randomBytes(32).toString("hex");
    const now = new Date();
    await tx
      .update(uploadTicketsTable)
      .set({
        tokenHash: tokenDigest(uploadToken),
        expiresAt: app.expiresAt,
      })
      .where(eq(uploadTicketsTable.tokenHash, ticket.tokenHash));
    await tx
      .update(appRequestsTable)
      .set({
        githubBuildDispatchedAt: now,
        githubBuildStartedAt: null,
        githubRunId: null,
        buildError: null,
      })
      .where(
        and(
          eq(appRequestsTable.id, app.id),
          eq(appRequestsTable.status, "queued"),
          isNull(appRequestsTable.githubBuildDispatchedAt),
        ),
      );
    return { app, uploadToken, objectKey: app.buildUploadObjectKey };
  });
  if (!reservation) return false;
  if ("missingTicket" in reservation) return true;

  const { app, uploadToken, objectKey } = reservation;
  let dispatchStage: "upload_reservation" | "github_dispatch" =
    "upload_reservation";
  try {
    const uploadUrl = await createUploadUrl({
      objectKey,
      contentType: APK_MIME,
      token: uploadToken,
    });
    dispatchStage = "github_dispatch";
    await dispatchBuild({
      pin: app.pin,
      buildRequestedAt: app.buildQueueEnteredAt.toISOString(),
      app: {
        appName: app.appName,
        websiteUrl: app.websiteUrl,
        themeColor: app.themeColor,
        applicationId:
          app.playStoreApplicationId ??
          `com.webtoappcloud.app.p${app.pin.toLowerCase()}`,
        logoUrl: app.logoObjectKey
          ? publicUrl(`/api/files/${app.logoObjectKey}`)
          : null,
        selectedLanguages: app.selectedLanguages,
        defaultLanguage: app.defaultLanguage,
        enablePullToRefresh: app.enablePullToRefresh,
        enableBackToTop: app.enableBackToTop,
      },
      callbacks: {
        artifactUploadUrl: publicUrl(uploadUrl),
        startedUrl: publicUrl(
          `/api/internal/builds/${app.pin}/started?token=${encodeURIComponent(uploadToken)}`,
        ),
        completeUrl: publicUrl(
          `/api/internal/builds/${app.pin}/complete?token=${encodeURIComponent(uploadToken)}`,
        ),
        failedUrl: publicUrl(
          `/api/internal/builds/${app.pin}/failed?token=${encodeURIComponent(uploadToken)}`,
        ),
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown build dispatch error";
    const statusMatch = errorMessage.match(/\bHTTP\s+(\d{3})\b/i);
    const httpStatus = statusMatch ? Number(statusMatch[1]) : null;
    const category =
      dispatchStage === "upload_reservation"
        ? "upload_reservation"
        : httpStatus === null
          ? "github_transport"
          : `github_http_${httpStatus}`;
    logger.error(
      { err: error, appRequestId: app.id, category, httpStatus },
      "Queued APK build could not be dispatched",
    );
    await persistSystemLog({
      level: "error",
      message: "Queued APK build could not be dispatched.",
      stack: null,
      meta: {
        appRequestId: app.id,
        category,
        httpStatus,
      },
    });
    await db
      .update(appRequestsTable)
      .set({
        status: "failed",
        failedDataExpiresAt: failedAppDataExpiresAt(),
        buildError:
          error instanceof Error && error.message.includes("PUBLIC_BASE_URL")
            ? "Build service setup is incomplete. Please contact support."
            : "GitHub could not start this build. Please retry or contact support.",
      })
      .where(
        and(
          eq(appRequestsTable.id, app.id),
          inArray(appRequestsTable.status, ["queued", "building"]),
        ),
      );
    await db
      .delete(uploadTicketsTable)
      .where(
        and(
          eq(uploadTicketsTable.objectKey, objectKey),
          eq(uploadTicketsTable.purpose, "apk_build"),
        ),
      );
  }
  return true;
}

async function markBuildFailed(
  app: typeof appRequestsTable.$inferSelect,
  message: string,
  runId?: string,
): Promise<void> {
  const failedSteps = runId
    ? await getWorkflowFailedSteps(runId).catch(() => [])
    : [];
  await persistSystemLog({
    level: "error",
    message: "GitHub APK workflow did not reach a ready build.",
    stack: null,
    meta: {
      source: "github_actions",
      workflow: "build.yml",
      appRequestId: app.id,
      runId: runId ?? app.githubRunId,
      failureMessage: message,
      failedSteps,
    },
  });
  await db
    .update(appRequestsTable)
    .set({
      status: "failed",
      failedDataExpiresAt: failedAppDataExpiresAt(),
      githubRunId: runId ?? app.githubRunId,
      buildError: message.slice(0, 250),
    })
    .where(
      and(
        eq(appRequestsTable.id, app.id),
        inArray(appRequestsTable.status, ["queued", "building"]),
      ),
    );
  if (app.buildUploadObjectKey) {
    await db
      .delete(uploadTicketsTable)
      .where(
        and(
          eq(uploadTicketsTable.objectKey, app.buildUploadObjectKey),
          eq(uploadTicketsTable.purpose, "apk_build"),
        ),
      );
    if (isValidObjectKey(app.buildUploadObjectKey)) {
      await deleteStoredObject(app.buildUploadObjectKey).catch((error) =>
        logger.warn(
          { err: error, pin: app.pin },
          "Could not remove a partial APK after a stale GitHub run",
        ),
      );
    }
  }
}

async function reconcileDispatchedBuilds(): Promise<void> {
  if (Date.now() - lastRunReconcileAt < RUN_RECONCILE_INTERVAL_MS) return;
  lastRunReconcileAt = Date.now();
  try {
    const activeApps = await db
      .select()
      .from(appRequestsTable)
      .where(
        and(
          inArray(appRequestsTable.status, ["queued", "building"]),
          sql`${appRequestsTable.githubBuildDispatchedAt} IS NOT NULL`,
          gt(appRequestsTable.expiresAt, new Date()),
        ),
      )
      .orderBy(asc(appRequestsTable.buildQueueEnteredAt), asc(appRequestsTable.id))
      .limit(100);
    if (!activeApps.length) return;
    const runs = await listApkWorkflowRuns();
    for (const app of activeApps) {
      const dispatchAge =
        Date.now() - (app.githubBuildDispatchedAt?.getTime() ?? Date.now());
      if (dispatchAge < 90_000) continue;
      let run = findMatchingApkWorkflowRun(runs, {
        pin: app.pin,
        runId: app.githubRunId,
        dispatchedAt: app.githubBuildDispatchedAt?.getTime(),
        requestedAt: app.buildQueueEnteredAt.getTime(),
      });
      if (app.githubRunId && !run) {
        run = await getApkWorkflowRun(app.githubRunId).catch(() => null);
      }
      if (!run) {
        if (dispatchAge >= NO_RUN_START_TIMEOUT_MS) {
          await markBuildFailed(
            app,
            "GitHub did not create or start this workflow within 10 minutes. Please retry the build.",
          );
        }
        continue;
      }
      if (run.status === "queued") {
        if (app.githubRunId !== run.id) {
          await db
            .update(appRequestsTable)
            .set({ githubRunId: run.id })
            .where(eq(appRequestsTable.id, app.id));
        }
        continue;
      }
      if (run.status === "in_progress") {
        await db
          .update(appRequestsTable)
          .set({
            status: "building",
            githubRunId: run.id,
            githubBuildStartedAt: run.startedAt
              ? new Date(run.startedAt)
              : app.githubBuildStartedAt,
          })
          .where(
            and(
              eq(appRequestsTable.id, app.id),
              inArray(appRequestsTable.status, ["queued", "building"]),
            ),
          );
        continue;
      }
      if (run.status === "completed") {
        const result =
          run.conclusion === "success"
            ? "GitHub finished the build, but WebToApp Cloud did not confirm the APK upload. Please check the run log and retry."
            : `GitHub stopped this build (${run.conclusion ?? "unknown result"}) before completion. Please check the run log and retry.`;
        await markBuildFailed(app, result, run.id);
      }
    }
  } catch (error) {
    logger.warn({ err: error }, "Could not reconcile dispatched APK builds with GitHub Actions");
  }
}

export async function processApkBuildQueue(): Promise<void> {
  try {
    const client = await pool.connect();
    let lockAcquired = false;
    try {
      const lockResult = await client.query<{ locked: boolean }>(
        "SELECT pg_try_advisory_lock($1, $2) AS locked",
        [BUILD_QUEUE_LOCK_NAMESPACE, BUILD_QUEUE_LOCK_ID],
      );
      lockAcquired = lockResult.rows[0]?.locked === true;
      if (!lockAcquired) return;

      await reconcileDispatchedBuilds();
      const limit = apkBuildConcurrencyLimit();
      while (true) {
        const [active] = await db
          .select({ value: count() })
          .from(appRequestsTable)
          .where(
            or(
              eq(appRequestsTable.status, "building"),
              and(
                eq(appRequestsTable.status, "queued"),
                sql`${appRequestsTable.githubBuildDispatchedAt} IS NOT NULL`,
              ),
            ),
          );
        if (Number(active?.value ?? 0) >= limit) break;
        if (!(await dispatchNextQueuedBuild())) break;
      }
    } finally {
      if (lockAcquired) {
        await client
          .query("SELECT pg_advisory_unlock($1, $2)", [
            BUILD_QUEUE_LOCK_NAMESPACE,
            BUILD_QUEUE_LOCK_ID,
          ])
          .catch((error) => logger.warn({ err: error }, "Could not release APK build queue lock"));
      }
      client.release();
    }
  } catch (error) {
    logger.error(
      { err: error, retryInMs: BUILD_QUEUE_INTERVAL_MS },
      "APK build queue processing failed; it will retry on the next poll",
    );
  }
}

export function startApkBuildQueueWorker(): () => void {
  const runSafely = () => {
    void processApkBuildQueue().catch((error) => {
      logger.error({ err: error }, "APK build queue worker stopped unexpectedly");
    });
  };
  runSafely();
  const timer = setInterval(runSafely, BUILD_QUEUE_INTERVAL_MS);
  timer.unref();
  logger.info(
    {
      intervalMs: BUILD_QUEUE_INTERVAL_MS,
      maxParallelBuilds: apkBuildConcurrencyLimit(),
    },
    "APK build queue worker started",
  );
  return () => clearInterval(timer);
}

export async function runApkBuildQueueOnce(): Promise<void> {
  await processApkBuildQueue();
}
