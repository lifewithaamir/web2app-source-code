import { existsSync } from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import { logger } from "./lib/logger";

const envFile =
  process.env.ENV_FILE ??
  [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../../.env"),
  ].find(existsSync);
loadEnv(envFile ? { path: envFile } : {});

const { ensureExternalDatabaseSchema } = await import("./lib/database-bootstrap");
await ensureExternalDatabaseSchema();

const { validateStorageConfiguration } = await import("./lib/storage");
validateStorageConfiguration();

const { default: app } = await import("./app");
const { startExpiryCleanupWorker } = await import("./lib/expiry-cleanup");
const { pool } = await import("@workspace/db");

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = app.listen(port, () => {
  logger.info({ port }, "Server listening");
  startExpiryCleanupWorker();
});

pool.on("error", (error) => {
  const code =
    "code" in error && typeof error.code === "string" ? error.code : "unknown";
  logger.error({ code }, "Idle database connection failed; the pool will reconnect.");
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
