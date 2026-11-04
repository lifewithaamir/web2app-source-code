import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL?.trim();
const requireDbDependency = createRequire(
  new URL("../../../lib/db/package.json", import.meta.url),
);
const generatorModuleUrl = new URL("../dist/request-id.mjs", import.meta.url).href;

function databaseTarget(value) {
  if (!value) return null;
  const url = new URL(value);
  return `${url.hostname.toLowerCase()}:${url.port}${url.pathname.toLowerCase()}`;
}

function generateInNewProcess(count) {
  const script = `
    import { generateNextID } from ${JSON.stringify(generatorModuleUrl)};
    try {
      const ids = await Promise.all(
        Array.from({ length: ${count} }, () => generateNextID()),
      );
      process.stdout.write(JSON.stringify(ids) + "\\n", () => process.exit(0));
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  `;

  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code !== 0) {
        reject(new Error(`Request ID subprocess failed (${code}): ${stderr.trim()}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch {
        reject(new Error("Request ID subprocess returned invalid output."));
      }
    });
  });
}

test(
  "internal request IDs remain unique across parallel workers and process restarts",
  {
    skip:
      !TEST_DATABASE_URL &&
      "Set TEST_DATABASE_URL to an isolated disposable PostgreSQL database.",
  },
  async () => {
    assert.notEqual(
      databaseTarget(TEST_DATABASE_URL),
      databaseTarget(process.env.DATABASE_URL),
      "TEST_DATABASE_URL must not point to the configured application database.",
    );

    const { Pool } = requireDbDependency("pg");
    const pool = new Pool({
      connectionString: TEST_DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 1,
    });

    try {
      const tables = await pool.query(
        `SELECT
           to_regclass('public.web2app_request_sequence_generator') AS generator,
           to_regclass('public.web2app_app_requests') AS requests`,
      );
      assert.ok(tables.rows[0].generator, "run the database schema push against TEST_DATABASE_URL first");
      assert.ok(tables.rows[0].requests, "the isolated database should have the app requests table");
      const existingRequests = await pool.query(
        "SELECT COUNT(*)::int AS count FROM web2app_app_requests",
      );
      assert.equal(
        existingRequests.rows[0].count,
        0,
        "this test must not reset a sequence that has existing request rows",
      );

      await pool.query(
        `INSERT INTO web2app_request_sequence_generator (id, next_value)
         VALUES (1, '1')
         ON CONFLICT (id) DO UPDATE SET next_value = '1'`,
      );

      const firstProcess = await generateInNewProcess(1);
      assert.deepEqual(firstProcess, ["1"]);
      const afterRestart = await generateInNewProcess(1);
      assert.deepEqual(afterRestart, ["2"], "a fresh process must continue from the persisted counter");

      const parallelBatches = await Promise.all(
        Array.from({ length: 8 }, () => generateInNewProcess(4)),
      );
      const parallelIds = parallelBatches.flat();
      assert.equal(parallelIds.length, 32);
      assert.equal(new Set(parallelIds).size, parallelIds.length, "parallel workers must never share an ID");
      assert.deepEqual(
        parallelIds.map(BigInt).sort((left, right) => (left < right ? -1 : left > right ? 1 : 0)),
        Array.from({ length: 32 }, (_, index) => BigInt(index + 3)),
      );

      const generatorState = await pool.query(
        "SELECT next_value FROM web2app_request_sequence_generator WHERE id = 1",
      );
      assert.equal(generatorState.rows[0].next_value, "35");
    } finally {
      await pool.end();
    }
  },
);
