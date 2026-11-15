import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workflowUrl = new URL("../../../.github/workflows/playstore-package.yml", import.meta.url);
const failureReporterUrl = new URL("../../../.github/scripts/report-playstore-package-failure.sh", import.meta.url);

test("signing-key storage is checked before the slow Android bundle build", async () => {
  const workflow = await readFile(workflowUrl, "utf8");
  const vaultUpload = workflow.indexOf("- name: Upload signing-key recovery bundle to private storage");
  const bundleBuild = workflow.indexOf("- name: Build signed Android App Bundle");

  assert.notEqual(vaultUpload, -1, "the signing-key upload step must exist");
  assert.notEqual(bundleBuild, -1, "the Android bundle step must exist");
  assert.ok(vaultUpload < bundleBuild, "the signing-key upload should fail before Gradle runs");
  assert.match(workflow, /name: Cache Gradle dependencies[\s\S]*?~\/\.gradle\/caches/);
  assert.match(workflow, /working-directory: artifacts\/mobile\/native-android/);
  assert.match(workflow, /ANDROID_KEYSTORE_FILE: play-store-upload-key\.p12/);
  assert.match(workflow, /native-android\/app\/build\/outputs\/bundle\/release/);
  assert.doesNotMatch(workflow, /expo prebuild/);
});

test("failure callback reporter is standalone and has valid Bash syntax", async () => {
  const workflow = await readFile(workflowUrl, "utf8");
  const reporter = await readFile(failureReporterUrl, "utf8");
  const syntax = spawnSync("bash", ["-n", fileURLToPath(failureReporterUrl)], {
    encoding: "utf8",
  });

  assert.equal(syntax.status, 0, syntax.stderr);
  assert.match(
    workflow,
    /name: Mark Play Store package failed[\s\S]*?run: \|[\s\S]*?bash \.github\/scripts\/report-playstore-package-failure\.sh/,
  );
  assert.match(reporter, /RESULT_UPLOAD_VAULT\|signing key vault upload/);
  assert.match(reporter, /RESULT_NATIVE_CONFIG\|native Android build configuration/);
  assert.match(reporter, /RESULT_BUILD_BUNDLE\|Android App Bundle build/);
});

test("failure reporter sends the vault-upload failure reason to the API", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "playstore-failure-test-"));
  const capturedRequest = path.join(tempDir, "callback.json");
  const fakeBash = path.join(tempDir, "bash");

  try {
    await writeFile(
      fakeBash,
      '#!/bin/sh\nprintf \'{"url":"%s","body":%s}\\n\' "$CALLBACK_URL" "$CALLBACK_BODY" > "$CAPTURE_FILE"\n',
    );
    await chmod(fakeBash, 0o755);

    const result = spawnSync("/bin/bash", [fileURLToPath(failureReporterUrl)], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${tempDir}${path.delimiter}${process.env.PATH ?? ""}`,
        BUILD_FAILED_URL: "https://example.invalid/failed",
        CAPTURE_FILE: capturedRequest,
        RESULT_UPLOAD_VAULT: "failure",
        RESULT_BUILD_BUNDLE: "skipped",
      },
    });

    assert.equal(result.status, 0, result.stderr);
    const captured = JSON.parse(await readFile(capturedRequest, "utf8"));
    assert.equal(captured.url, "https://example.invalid/failed");
    assert.match(captured.body.errorMessage, /signing key vault upload/i);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});
