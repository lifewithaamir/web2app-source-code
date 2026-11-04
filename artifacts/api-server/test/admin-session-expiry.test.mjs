import assert from "node:assert/strict";
import { test } from "node:test";

const { normalizeAdminSessionExpiry } = await import(
  "../dist/admin-session-expiry.mjs"
);

test("normalizes database session expiry dates and timestamps", () => {
  const expected = Date.parse("2026-11-04T12:00:00.000Z");

  assert.equal(
    normalizeAdminSessionExpiry(new Date(expected)).getTime(),
    expected,
  );
  assert.equal(
    normalizeAdminSessionExpiry("2026-11-04T12:00:00.000Z").getTime(),
    expected,
  );
  assert.equal(normalizeAdminSessionExpiry(expected).getTime(), expected);
});

test("rejects invalid admin session expiry values explicitly", () => {
  assert.throws(
    () => normalizeAdminSessionExpiry("not-a-date"),
    /Admin session expiry is not a valid timestamp/,
  );
  assert.throws(
    () => normalizeAdminSessionExpiry(undefined),
    /Admin session expiry is not a valid timestamp/,
  );
});
