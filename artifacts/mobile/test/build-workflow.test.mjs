import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import test from "node:test";
import os from "node:os";
import path from "node:path";

const workflowUrl = new URL("../../../.github/workflows/build.yml", import.meta.url);
const buildConfigScriptUrl = new URL("../scripts/apply-cloud-build-config.mjs", import.meta.url);

function extractRunBlock(workflow, stepName) {
  const stepStart = workflow.indexOf(`- name: ${stepName}`);
  assert.notEqual(stepStart, -1, `workflow step "${stepName}" must exist`);

  const runMarker = "run: |";
  const runStart = workflow.indexOf(runMarker, stepStart);
  assert.notEqual(runStart, -1, `workflow step "${stepName}" must use a multiline run block`);

  const nextStep = workflow.indexOf("\n      - name:", runStart);
  const block = workflow.slice(
    runStart + runMarker.length,
    nextStep === -1 ? workflow.length : nextStep,
  );
  const lines = block.split("\n");
  const indentation = Math.min(
    ...lines.filter((line) => line.trim()).map((line) => line.match(/^ */)[0].length),
  );

  return lines.map((line) => line.slice(indentation)).join("\n").trim();
}

function assertValidBash(source, label) {
  const result = spawnSync("bash", ["-n"], { input: source, encoding: "utf8" });
  assert.equal(result.status, 0, `${label}: ${result.stderr}`);
}

test("APK workflow checks out its helper before sending the started callback", async () => {
  const workflow = await readFile(workflowUrl, "utf8");
  const checkoutStep = workflow.indexOf("- name: Checkout source");
  const callbackStep = workflow.indexOf("- name: Mark APK build as running");

  assert.notEqual(checkoutStep, -1);
  assert.notEqual(callbackStep, -1);
  assert.ok(checkoutStep < callbackStep);
  assert.match(workflow, /bash \.github\/scripts\/retry-api-callback\.sh/);
});

test("APK callback URLs and customer configuration are not declared as logged environment values", async () => {
  const workflow = await readFile(workflowUrl, "utf8");

  for (const key of [
    "WEB2APP_BUILD_CONFIG",
    "APK_UPLOAD_URL",
    "BUILD_COMPLETE_URL",
    "BUILD_FAILED_URL",
    "BUILD_STARTED_URL",
  ]) {
    assert.doesNotMatch(workflow, new RegExp(`^\\s+${key}:`, "m"), `${key} must be read at runtime`);
  }

  for (const field of ["startedUrl", "artifactUploadUrl", "completeUrl", "failedUrl"]) {
    assert.match(workflow, new RegExp(`client_payload\\.callbacks\\.${field}`));
  }
  assert.match(workflow, /echo "::add-mask::\$callback_url"/);
  assert.match(workflow, /echo "::add-mask::\$upload_url"/);
});

test("build logs do not print customer app names", async () => {
  const script = await readFile(buildConfigScriptUrl, "utf8");

  assert.match(script, /console\.log\("Applied cloud build configuration\."\)/);
  assert.doesNotMatch(script, /Applied cloud build configuration for/);
});

test("APK workflow shell blocks are valid and failure callbacks survive checkout errors", async () => {
  const workflow = await readFile(workflowUrl, "utf8");
  const started = extractRunBlock(workflow, "Mark APK build as running");
  const branding = extractRunBlock(workflow, "Apply request branding");
  const upload = extractRunBlock(workflow, "Upload APK to the app request");
  const completed = extractRunBlock(workflow, "Mark app request ready");
  const failed = extractRunBlock(workflow, "Mark app request failed");

  for (const [label, block] of [
    ["started callback", started],
    ["branding configuration", branding],
    ["APK upload", upload],
    ["completed callback", completed],
    ["failed callback", failed],
  ]) {
    assertValidBash(block, label);
  }

  assert.match(failed, /if \[\[ -f \.github\/scripts\/retry-api-callback\.sh \]\]/);
  assert.match(failed, /request_callback 2/);
  assert.match(failed, /sleep "\$recovery_delay"/);
  assert.match(failed, /request_callback 0/);
  assert.match(failed, /--arg runId "\$GITHUB_RUN_ID"/);
});

test("failure callback fallback works without checkout and retries a temporary API error", async () => {
  const workflow = await readFile(workflowUrl, "utf8");
  const failed = extractRunBlock(workflow, "Mark app request failed");
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "apk-callback-fallback-"));
  const binDir = path.join(tempDir, "bin");
  const eventFile = path.join(tempDir, "event.json");
  const callCountFile = path.join(tempDir, "curl-count");
  const fakeCurl = path.join(binDir, "curl");

  try {
    await mkdir(binDir, { recursive: true });
    await writeFile(
      eventFile,
      JSON.stringify({
        client_payload: {
          callbacks: { failedUrl: "https://example.invalid/failed?token=dummy-test-value" },
        },
      }),
    );
    await writeFile(
      fakeCurl,
      [
        "#!/bin/sh",
        "count=0",
        "[ ! -f \"$CALLBACK_CURL_COUNT\" ] || count=$(cat \"$CALLBACK_CURL_COUNT\")",
        "count=$((count + 1))",
        "printf '%s' \"$count\" > \"$CALLBACK_CURL_COUNT\"",
        "if [ \"$count\" -eq 1 ]; then printf '503'; exit 22; fi",
        "printf '200'",
      ].join("\n"),
    );
    await chmod(fakeCurl, 0o755);

    const result = spawnSync("/bin/bash", ["-c", failed], {
      cwd: tempDir,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
        GITHUB_EVENT_PATH: eventFile,
        GITHUB_RUN_ID: "815",
        CALLBACK_CURL_COUNT: callCountFile,
        API_CALLBACK_RECOVERY_DELAY_SECONDS: "0",
      },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(callCountFile, "utf8"), "2");
    assert.match(result.stdout, /retrying once after 0 seconds/);
    assert.doesNotMatch(result.stderr, /dummy-test-value/);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});
