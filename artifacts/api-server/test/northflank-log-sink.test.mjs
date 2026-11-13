import assert from "node:assert/strict";
import test from "node:test";
import {
  isNorthflankBearerAuthorized,
  parseNorthflankLogBatch,
} from "../dist/northflank-log-sink.mjs";

test("records Northflank warnings and errors while ignoring routine info logs", () => {
  const result = parseNorthflankLogBatch([
    { severity: "info", message: "Validating log sink credentials" },
    {
      host: "Northflank",
      project: "webtoapp",
      service: "api",
      message: '2026-11-13T09:00:00Z stdout F {"level":50,"msg":"Database unavailable","err":{"name":"Error","message":"connection refused","stack":"Error: connection refused"}}',
    },
    { severity: "warning", message: "Container restarting", pod: "api-1" },
    { severity: "info", message: "Request completed with status 200" },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.received, 4);
  assert.equal(result.logs.length, 2);
  assert.equal(result.logs[0].level, "error");
  assert.equal(result.logs[0].message, "Database unavailable");
  assert.equal(result.logs[0].meta.source, "northflank");
  assert.equal(result.logs[0].meta.service, "api");
  assert.equal(result.logs[1].level, "warn");
  assert.equal(result.logs[1].message, "Container restarting");
});

test("recognizes runtime stderr and HTTP server failures but ignores routine auth and scanner 404s", () => {
  const result = parseNorthflankLogBatch([
    { message: "2026-11-13T09:00:00Z stderr F process exited unexpectedly" },
    { statusCode: 503, message: "request completed" },
    { statusCode: 401, message: "request completed" },
    { statusCode: 404, message: "request completed" },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.logs.map((entry) => entry.level), ["error", "error"]);
});

test("validates raw and Northflank base64 bearer tokens with a minimum length", () => {
  const token = "a".repeat(40);
  assert.equal(isNorthflankBearerAuthorized(`Bearer ${token}`, token), true);
  assert.equal(isNorthflankBearerAuthorized(`Bearer ${Buffer.from(token).toString("base64")}`, token), true);
  assert.equal(isNorthflankBearerAuthorized(`Bearer ${"b".repeat(40)}`, token), false);
  assert.equal(isNorthflankBearerAuthorized("Bearer short", "short"), false);
});

test("rejects malformed payloads and batches larger than 100 entries", () => {
  assert.deepEqual(parseNorthflankLogBatch("not-json"), { ok: false, reason: "invalid" });
  assert.deepEqual(parseNorthflankLogBatch(Array.from({ length: 101 }, () => ({}))), {
    ok: false,
    reason: "too_many",
  });
});
