import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import {
  PgTable,
  getTableConfig,
  type AnyPgTable,
} from "drizzle-orm/pg-core";
import * as drizzleSchema from "@workspace/db/schema";
import { logger } from "./logger";
import { shouldSyncExternalDatabaseSchema } from "./database-bootstrap-policy";

const SCHEMA_SYNC_TIMEOUT_MS = 180_000;
const SCHEMA_LOCK_NAMESPACE = 1_466_124_609;
const SCHEMA_LOCK_ID = 1_112_139_091;
const MAX_SCHEMA_OUTPUT_CHARS = 6_000;

type RequiredSchemaTable = {
  name: string;
  columns: string[];
  indexes: string[];
};

type ExpectedSchema = {
  tables: RequiredSchemaTable[];
  fingerprint: string;
};

type SchemaQueryClient = {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: any[],
  ): Promise<{ rows: T[] }>;
};

type PushResult = {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  spawnFailed: boolean;
  output: string;
};

function getExpectedSchema(): ExpectedSchema {
  const tables: RequiredSchemaTable[] = [];
  const definitions: Array<Record<string, unknown>> = [];
  for (const value of Object.values(drizzleSchema)) {
    if (!(value instanceof PgTable)) continue;
    const config = getTableConfig(value as AnyPgTable);
    const columns = config.columns
      .map((column) => ({
        name: column.name,
        type: column.getSQLType(),
        notNull: column.notNull,
        primaryKey: column.primary,
        hasDefault: column.hasDefault,
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
    const indexes = config.indexes
      .map((index) => ({
        name: index.config.name ?? "",
        unique: index.config.unique,
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
    tables.push({
      name: config.name,
      columns: columns.map((column) => column.name),
      indexes: indexes.map((index) => index.name).filter(Boolean),
    });
    definitions.push({
      name: config.name,
      columns,
      indexes,
      primaryKeyCount: config.primaryKeys.length,
      uniqueConstraintCount: config.uniqueConstraints.length,
      foreignKeyCount: config.foreignKeys.length,
      checkConstraintCount: config.checks.length,
    });
  }
  tables.sort((left, right) => left.name.localeCompare(right.name));
  definitions.sort((left, right) =>
    String(left.name).localeCompare(String(right.name)),
  );
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(definitions))
    .digest("hex");
  return { tables, fingerprint };
}

async function findMissingSchemaElements(
  client: SchemaQueryClient,
  tables: RequiredSchemaTable[],
): Promise<string[]> {
  const tableNames = tables.map((table) => table.name);
  const result = await client.query<{ tableName: string; columnName: string }>(
    `SELECT table_name AS "tableName", column_name AS "columnName"
       FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = ANY($1::text[])`,
    [tableNames],
  );
  const presentColumns = new Map<string, Set<string>>();
  for (const row of result.rows) {
    const columns = presentColumns.get(row.tableName) ?? new Set<string>();
    columns.add(row.columnName);
    presentColumns.set(row.tableName, columns);
  }
  const missing = tables.flatMap((table) => {
    const columns = presentColumns.get(table.name);
    if (!columns) return [`${table.name} (table)`];
    return table.columns
      .filter((column) => !columns.has(column))
      .map((column) => `${table.name}.${column}`);
  });
  const expectedIndexes = tables.flatMap((table) =>
    table.indexes.map((index) => ({ tableName: table.name, indexName: index })),
  );
  if (!expectedIndexes.length) return missing;

  const indexesResult = await client.query<{
    tableName: string;
    indexName: string;
  }>(
    `SELECT tablename AS "tableName", indexname AS "indexName"
       FROM pg_indexes
      WHERE schemaname = current_schema()
        AND tablename = ANY($1::text[])`,
    [tableNames],
  );
  const presentIndexes = new Set(
    indexesResult.rows.map((row) => `${row.tableName}.${row.indexName}`),
  );
  for (const index of expectedIndexes) {
    if (!presentIndexes.has(`${index.tableName}.${index.indexName}`)) {
      missing.push(`${index.tableName} index ${index.indexName}`);
    }
  }
  return missing;
}

async function isSchemaCurrent(
  client: SchemaQueryClient,
  expected: ExpectedSchema,
): Promise<{ current: boolean; missing: string[] }> {
  const missing = await findMissingSchemaElements(client, expected.tables);
  if (missing.length) return { current: false, missing };
  const marker = await client.query<{ fingerprint: string }>(
    `SELECT fingerprint
       FROM web2app_schema_state
      WHERE id = 1`,
  );
  return {
    current: marker.rows[0]?.fingerprint === expected.fingerprint,
    missing: [],
  };
}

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

    const expectedSchema = getExpectedSchema();
    const initialState = await isSchemaCurrent(client, expectedSchema).catch(
      () => ({ current: false, missing: ["schema state"] }),
    );
    if (initialState.current) {
      logger.info(
        { fingerprint: expectedSchema.fingerprint },
        "Database schema is complete and unchanged; schema push skipped.",
      );
      return true;
    }
    logger.info(
      {
        fingerprint: expectedSchema.fingerprint,
        missingElements: initialState.missing,
        schemaChanged: initialState.missing.length === 0,
      },
      "Database schema is new, incomplete, or changed; applying required schema updates.",
    );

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
           ADD COLUMN IF NOT EXISTS last_successful_download_at timestamptz,
           ADD COLUMN IF NOT EXISTS successful_download_count integer NOT NULL DEFAULT 0,
           ADD COLUMN IF NOT EXISTS country_code varchar(2)`,
      );
      await client.query(
        `ALTER TABLE web2app_request_pin_registry
           ADD COLUMN IF NOT EXISTS country_code varchar(2),
           ADD COLUMN IF NOT EXISTS build_state varchar(16) NOT NULL DEFAULT 'queued',
           ADD COLUMN IF NOT EXISTS downloaded_at timestamptz,
           ADD COLUMN IF NOT EXISTS masked_app_name varchar(60),
           ADD COLUMN IF NOT EXISTS review_submitted_at timestamptz`,
      );
      await client.query(
        `DO $$
         BEGIN
           IF to_regclass('web2app_site_settings') IS NOT NULL THEN
             ALTER TABLE web2app_site_settings
                ADD COLUMN IF NOT EXISTS download_fee_required boolean NOT NULL DEFAULT false,
                ADD COLUMN IF NOT EXISTS app_request_limit_enabled boolean NOT NULL DEFAULT true,
                ADD COLUMN IF NOT EXISTS app_request_limit_hours integer NOT NULL DEFAULT 12;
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
      await client.query(
        `INSERT INTO web2app_play_store_package_names
           (application_id, app_request_id, assigned_at)
         SELECT lower(play_store_application_id),
                CASE WHEN count(*) = 1 THEN min(id) ELSE NULL END,
                min(created_at)
           FROM web2app_app_requests
          WHERE play_store_application_id IS NOT NULL
          GROUP BY lower(play_store_application_id)
         ON CONFLICT (application_id) DO NOTHING`,
      );
      const missingAfterPush = await findMissingSchemaElements(
        client,
        expectedSchema.tables,
      );
      if (missingAfterPush.length) {
        logger.error(
          { missingElements: missingAfterPush },
          "Schema push completed but required database tables or columns are still missing.",
        );
        return false;
      }
      await client.query(
        `INSERT INTO web2app_schema_state (id, fingerprint, updated_at)
         VALUES (1, $1, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO UPDATE
         SET fingerprint = EXCLUDED.fingerprint,
             updated_at = EXCLUDED.updated_at`,
        [expectedSchema.fingerprint],
      );
      logger.info(
        {
          fingerprint: expectedSchema.fingerprint,
          tableCount: expectedSchema.tables.length,
        },
        "External database schema is ready; required differences were applied.",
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
      "External database schema setup failed; the API must not start with an incomplete schema.",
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
      "External database schema setup could not connect; the API must not start.",
    );
    return false;
  } finally {
    await releaseLockConnection?.();
  }
}
