import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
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
});

test("failure callback reporter is standalone and has valid Bash syntax", async () => {
  const workflow = await readFile(workflowUrl, "utf8");
  const reporter = await readFile(failureReporterUrl, "utf8");
  const syntax = spawnSync("bash", ["-n", fileURLToPath(failureReporterUrl)], {
    encoding: "utf8",
  });

  assert.equal(syntax.status, 0, syntax.stderr);
  assert.match(workflow, /name: Mark Play Store package failed[\s\S]*?run: bash \.github\/scripts\/report-playstore-package-failure\.sh/);
  assert.match(reporter, /RESULT_UPLOAD_VAULT\|signing key vault upload/);
  assert.match(reporter, /RESULT_BUILD_BUNDLE\|Android App Bundle build/);
});
