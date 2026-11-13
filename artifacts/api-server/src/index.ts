import { existsSync } from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import {
  flushSystemLogWrites,
  logger,
  registerSystemLogSink,
} from "./lib/logger";

const envFile =
  process.env.ENV_FILE ??
  [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../../.env"),
  ].find(existsSync);
loadEnv(envFile ? { path: envFile } : {});

const { persistSystemLog, startSystemLogCleanupWorker } = await import(
  "./lib/system-logs"
);
registerSystemLogSink(persistSystemLog);

const { ensureExternalDatabaseSchema } = await import("./lib/database-bootstrap");
if (!(await ensureExternalDatabaseSchema())) {
  throw new Error("Database schema initialization failed; API startup was stopped.");
}

let fatalErrorHandled = false;
const handleFatalProcessError = (error: unknown, origin: string) => {
  if (fatalErrorHandled) {
    process.exit(1);
    return;
  }
  fatalErrorHandled = true;
  const fatalError =
    error instanceof Error ? error : new Error(String(error));
  logger.fatal({ err: fatalError, origin }, "Uncaught process error");
  const forceExit = setTimeout(() => process.exit(1), 2_500);
  forceExit.unref();
  void flushSystemLogWrites(2_000).finally(() => {
    clearTimeout(forceExit);
    process.exit(1);
  });
};

process.once("uncaughtException", (error, origin) => {
  handleFatalProcessError(error, origin);
});
process.once("unhandledRejection", (reason) => {
  handleFatalProcessError(reason, "unhandledRejection");
});

const { validateStorageConfiguration } = await import("./lib/storage");
validateStorageConfiguration();

const { default: app } = await import("./app");
const { startExpiryCleanupWorker } = await import("./lib/expiry-cleanup");
const { startStorageCapacityWorker } = await import("./lib/storage-capacity");
const { startApkBuildQueueWorker } = await import("./lib/apk-build-queue");
const { pool } = await import("@workspace/db");

const rawPort = process.env["PORT"] ?? "8080";
const port = Number(rawPort);

if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = app.listen(port, "0.0.0.0", () => {
  logger.info({ port }, "Server listening");
  startExpiryCleanupWorker();
  startStorageCapacityWorker();
  startApkBuildQueueWorker();
  startSystemLogCleanupWorker();
});

pool.on("error", (error) => {
  const code =
    "code" in error && typeof error.code === "string" ? error.code : "unknown";
  logger.error(
    { source: "database", code },
    "Idle database connection failed; the pool will reconnect.",
  );
});

server.on("error", (error) => {
  logger.error({ err: error }, "Error listening on port");
  process.exitCode = 1;
});

let isShuttingDown = false;
const shutdown = (signal: NodeJS.Signals) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info({ signal }, "Graceful shutdown started");

  const forceExit = setTimeout(() => {
    logger.error({ signal }, "Graceful shutdown timed out");
    process.exit(1);
  }, 15_000);
  forceExit.unref();

  server.close((error) => {
    if (error) {
      logger.error({ err: error }, "HTTP server did not close cleanly");
      process.exitCode = 1;
    }
    void pool
      .end()
      .then(() => {
        clearTimeout(forceExit);
        logger.info({ signal }, "Database pool closed");
      })
      .catch((poolError: unknown) => {
        clearTimeout(forceExit);
        logger.error({ err: poolError }, "Database pool did not close cleanly");
        process.exitCode = 1;
      });
  });
};

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
