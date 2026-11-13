import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const { shouldPersistHttpFailure } = await import(
  pathToFileURL(path.join(testDirectory, "../dist/request-log-policy.mjs")).href
);

test("does not persist expected unauthenticated admin bootstrap requests", () => {
  for (const input of [
    { method: "GET", path: "/admin/session", statusCode: 401 },
    { method: "GET", path: "/admin/apps", statusCode: 401 },
    { method: "GET", path: "/admin/site-settings", statusCode: 401 },
    { method: "POST", path: "/admin/logout", statusCode: 401 },
    { method: "POST", path: "/admin/session/extend", statusCode: 401 },
  ]) {
    assert.equal(shouldPersistHttpFailure(input), false);
  }
});

test("does not persist common WordPress and environment-file scanner 404s", () => {
  for (const path of [
    "/wp-login.php",
    "/wp-admin/install.php",
    "//cms/wp-includes/wlwmanifest.xml",
    "//xmlrpc.php",
    "/.env",
    "/api/.env",
    "/deployment.env",
  ]) {
    assert.equal(
      shouldPersistHttpFailure({ method: "GET", path, statusCode: 404 }),
      false,
      path,
    );
  }
});

test("keeps application errors and other failed requests visible", () => {
  assert.equal(
    shouldPersistHttpFailure({
      method: "POST",
      path: "/apps/access",
      statusCode: 401,
    }),
    true,
  );
  assert.equal(
    shouldPersistHttpFailure({
      method: "POST",
      path: "/admin/login",
      statusCode: 401,
    }),
    true,
  );
  assert.equal(
    shouldPersistHttpFailure({
      method: "GET",
      path: "/unknown-route",
      statusCode: 404,
    }),
    true,
  );
  assert.equal(
    shouldPersistHttpFailure({
      method: "GET",
      path: "/wp-admin/install.php",
      statusCode: 500,
    }),
    true,
  );
});
