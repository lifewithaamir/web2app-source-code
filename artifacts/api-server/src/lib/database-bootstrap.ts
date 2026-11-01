import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { logger } from "./logger";
import { shouldSyncExternalDatabaseSchema } from "./database-bootstrap-policy";

const SCHEMA_SYNC_TIMEOUT_MS = 90_000;
const SCHEMA_LOCK_NAMESPACE = 1_466_124_609;
const SCHEMA_LOCK_ID = 1_112_139_091;
const MAX_SCHEMA_OUTPUT_CHARS = 6_000;

type PushResult = {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  spawnFailed: boolean;
  output: string;
};

function redactDatabaseCredentials(value: string): string {
  return value
    .replace(/((?:postgres(?:ql)?):\/\/)[^/@\s"'<>]+@/gi, "$1[credentials-redacted]@")
    .slice(-MAX_SCHEMA_OUTPUT_CHARS)
    .trim();
}

function findWorkspaceRoot(startDirectory: string): string | null {
  let directory = path.resolve(startDirectory);

  while (true) {
    if (existsSync(path.join(directory, "pnpm-workspace.yaml"))) {
      return directory;
    }

    const parent = path.dirname(directory);
    if (parent === directory) return null;
    directory = parent;
  }
}

function signalSchemaProcessGroup(
  child: ReturnType<typeof spawn>,
  signal: NodeJS.Signals,
): void {
  if (process.platform !== "win32" && child.pid) {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ESRCH") return;
    }
  }
  child.kill(signal);
}

function runSchemaPush(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv,
): Promise<PushResult> {
  return new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let output = "";
    let forceKillTimer: NodeJS.Timeout | undefined;
    const captureOutput = (chunk: Buffer | string) => {
      output = `${output}${String(chunk)}`.slice(-MAX_SCHEMA_OUTPUT_CHARS * 2);
    };

    const child = spawn(
      "pnpm",
      ["--filter", "@workspace/db", "run", "push"],
      {
        cwd: workspaceRoot,
        env,
        stdio: ["ignore", "pipe", "pipe"],
        detached: process.platform !== "win32",
      },
    );
    child.stdout?.on("data", captureOutput);
    child.stderr?.on("data", captureOutput);

    const finish = (result: PushResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (forceKillTimer) clearTimeout(forceKillTimer);
      resolve({ ...result, output: redactDatabaseCredentials(output) });
    };

    const timeout = setTimeout(() => {
      timedOut = true;
      signalSchemaProcessGroup(child, "SIGTERM");
      forceKillTimer = setTimeout(
        () => signalSchemaProcessGroup(child, "SIGKILL"),
        5_000,
      );
      forceKillTimer.unref();
    }, SCHEMA_SYNC_TIMEOUT_MS);
    timeout.unref();

    child.once("error", () => {
      finish({
        exitCode: null,
        signal: null,
        timedOut,
        spawnFailed: true,
        output: "",
      });
    });

    child.once("close", (exitCode, signal) => {
      finish({
        exitCode,
        signal,
        timedOut,
        spawnFailed: false,
        output: "",
      });
    });
  });
}

export async function ensureExternalDatabaseSchema(): Promise<boolean> {
  if (!shouldSyncExternalDatabaseSchema()) {
    logger.info(
      "Skipping startup schema changes for Replit-managed PostgreSQL; use Replit's publish flow.",
    );
    return true;
  }

  if (!process.env.DATABASE_URL) {
    logger.error(
      "DATABASE_URL is missing; external database schema setup was skipped.",
    );
    return false;
  }

  const workspaceRoot = findWorkspaceRoot(process.cwd());
  if (!workspaceRoot) {
    logger.error(
      "Could not locate the pnpm workspace; external database schema setup was skipped.",
    );
    return false;
  }

  let releaseLockConnection: (() => Promise<void>) | undefined;

  try {
    const { pool } = await import("@workspace/db");
    const client = await pool.connect();
    let lockAcquired = false;
    releaseLockConnection = async () => {
      if (lockAcquired) {
        await client
          .query("SELECT pg_advisory_unlock($1, $2)", [
            SCHEMA_LOCK_NAMESPACE,
            SCHEMA_LOCK_ID,
          ])
          .catch(() => undefined);
      }
      client.release();
    };

    await client.query("SELECT pg_advisory_lock($1, $2)", [
      SCHEMA_LOCK_NAMESPACE,
      SCHEMA_LOCK_ID,
    ]);
    lockAcquired = true;

    try {
      await client.query(
        `CREATE TABLE IF NOT EXISTS web2app_storage_settings (
           id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
           limit_bytes bigint NOT NULL DEFAULT 9500000000,
           used_bytes bigint NOT NULL DEFAULT 0,
           reserved_bytes bigint NOT NULL DEFAULT 0,
           checked_at timestamptz,
           last_error text,
           updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
         )`,
      );
      await client.query(
        `ALTER TABLE web2app_app_requests
           ADD COLUMN IF NOT EXISTS last_successful_download_at timestamptz`,
      );
      await client.query(
        `DO $$
         BEGIN
           IF to_regclass('web2app_site_settings') IS NOT NULL THEN
             ALTER TABLE web2app_site_settings
               ADD COLUMN IF NOT EXISTS download_fee_required boolean NOT NULL DEFAULT false;
           END IF;
         END
         $$`,
      );
      logger.info("Storage capacity, site settings, and download history schema are ready.");
    } catch (error) {
      logger.warn(
        { err: error },
        "Could not prepare storage capacity schema directly; continuing with the full Drizzle schema check.",
      );
    }

    const result = await runSchemaPush(workspaceRoot, process.env);
    if (result.exitCode === 0) {
      logger.info(
        "External database schema check completed; Drizzle applied only required differences.",
      );
      return true;
    }

    logger.error(
      {
        exitCode: result.exitCode,
        signal: result.signal,
        timedOut: result.timedOut,
        spawnFailed: result.spawnFailed,
        schemaPushOutput: result.output || undefined,
      },
      "External database schema check failed; API will remain running and use the configured DATABASE_URL.",
    );
    return false;
  } catch (error) {
    const errorMessage =
      error instanceof Error
        ? redactDatabaseCredentials(error.message)
        : "Unknown database connection error.";
    logger.error(
      {
        errorType: error instanceof Error ? error.name : "unknown",
        errorMessage,
      },
      "External database schema check could not connect; API will remain running and use the configured DATABASE_URL.",
    );
    return false;
  } finally {
    await releaseLockConnection?.();
  }
}
