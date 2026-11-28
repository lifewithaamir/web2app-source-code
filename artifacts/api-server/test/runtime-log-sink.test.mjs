import assert from "node:assert/strict";
import test from "node:test";
import {
  isRuntimeLogSinkAuthorized,
  parseRuntimeLogBatch,
} from "../dist/runtime-log-sink.mjs";

test("normalizes common runtime log fields and ignores routine information", () => {
  const result = parseRuntimeLogBatch([
    { severity: "info", message: "Request completed" },
    {
      host: "app-1",
      service: "api",
      message:
        '2026-11-13T09:00:00Z stdout F {"level":50,"msg":"Database unavailable","err":{"name":"Error","message":"connection refused","stack":"Error: connection refused"}}',
    },
    { severity: "warning", message: "Container restarting", instance: "api-1" },
    { level: "error", msg: "Uncaught exception in worker" },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.received, 4);
  assert.equal(result.logs.length, 3);
  assert.equal(result.logs[0].level, "error");
  assert.equal(result.logs[0].message, "Database unavailable");
  assert.equal(result.logs[0].meta.source, "runtime_host");
  assert.equal(result.logs[0].meta.service, "api");
  assert.equal(result.logs[1].level, "warn");
  assert.equal(result.logs[1].message, "Container restarting");
  assert.equal(result.logs[2].level, "error");
});

test("recognizes stderr and HTTP server failures but ignores routine auth and scanner 404s", () => {
  const result = parseRuntimeLogBatch([
    { message: "2026-11-13T09:00:00Z stderr F process exited unexpectedly" },
    { statusCode: 503, message: "request completed" },
    { status: 401, message: "request completed" },
    { statusCode: 404, message: "request completed" },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.logs.map((entry) => entry.level), ["error", "error"]);
});

test("validates raw and base64 bearer tokens with a minimum length", () => {
  const token = "a".repeat(40);
  assert.equal(isRuntimeLogSinkAuthorized(`Bearer ${token}`, token), true);
  assert.equal(
    isRuntimeLogSinkAuthorized(
      `Bearer ${Buffer.from(token).toString("base64")}`,
      token,
    ),
    true,
  );
  assert.equal(
    isRuntimeLogSinkAuthorized(`Bearer ${"b".repeat(40)}`, token),
    false,
  );
  assert.equal(isRuntimeLogSinkAuthorized("Bearer short", "short"), false);
});

test("rejects malformed payloads and batches larger than 100 entries", () => {
  assert.deepEqual(parseRuntimeLogBatch("not-json"), {
    ok: false,
    reason: "invalid",
  });
  assert.deepEqual(
    parseRuntimeLogBatch(Array.from({ length: 101 }, () => ({}))),
    { ok: false, reason: "too_many" },
  );
});
