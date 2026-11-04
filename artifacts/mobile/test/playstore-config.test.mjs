import assert from "node:assert/strict";
import test from "node:test";
import { validatePlayStoreBuildConfig } from "../scripts/validate-playstore-config.mjs";

const validConfig = {
  applicationId: "com.webtoappcloud.apps.example",
  versionName: "1.2.3",
  versionCode: 4,
};

test("Play Store preflight accepts a valid package name and version", () => {
  assert.equal(validatePlayStoreBuildConfig(validConfig), null);
});

test("Play Store preflight reports a missing package name", () => {
  assert.equal(
    validatePlayStoreBuildConfig({ ...validConfig, applicationId: "" }),
    "The Play Store package name is missing.",
  );
});

test("Play Store preflight rejects an invalid package name", () => {
  assert.equal(
    validatePlayStoreBuildConfig({ ...validConfig, applicationId: "com.invalid" }),
    "The Play Store package name is invalid.",
  );
});

test("Play Store preflight reports an invalid version name", () => {
  assert.equal(
    validatePlayStoreBuildConfig({ ...validConfig, versionName: "latest" }),
    "The Play Store version name is missing or invalid.",
  );
});

test("Play Store preflight reports an invalid version code", () => {
  assert.equal(
    validatePlayStoreBuildConfig({ ...validConfig, versionCode: 0 }),
    "The Play Store version code is missing or invalid.",
  );
});
