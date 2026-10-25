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

const { validateStorageConfiguration } = await import("./lib/storage");
validateStorageConfiguration();

const { default: app } = await import("./app");
const { startExpiryCleanupWorker } = await import("./lib/expiry-cleanup");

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

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  startExpiryCleanupWorker();
});
