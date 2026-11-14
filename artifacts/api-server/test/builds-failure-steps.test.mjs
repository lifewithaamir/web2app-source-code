import assert from "node:assert/strict";
import test from "node:test";
import {
  parseGitHubWorkflowFailedSteps,
  parseGitHubWorkflowProgress,
} from "../dist/builds.mjs";

test("summarizes live GitHub workflow step progress", () => {
  const run = {
    id: 814,
    status: "in_progress",
    path: ".github/workflows/build.yml@refs/heads/main",
    created_at: "2026-11-15T10:00:00Z",
    updated_at: "2026-11-15T10:04:00Z",
    run_started_at: "2026-11-15T10:01:00Z",
    display_title: "Build Android APK",
    conclusion: null,
  };

  assert.deepEqual(
    parseGitHubWorkflowProgress(run, {
      jobs: [
        {
          steps: [
            { name: "Checkout", status: "completed", conclusion: "success" },
            { name: "Build APK", status: "in_progress", conclusion: null },
          ],
        },
      ],
    }),
    {
      runStatus: "in_progress",
      conclusion: null,
      completedSteps: 1,
      totalSteps: 2,
      currentStep: "Build APK",
    },
  );
});

test("does not expose progress for another GitHub Actions workflow", () => {
  assert.equal(
    parseGitHubWorkflowProgress(
      {
        id: 814,
        status: "in_progress",
        path: ".github/workflows/playstore-package.yml@refs/heads/main",
        created_at: "2026-11-15T10:00:00Z",
        updated_at: "2026-11-15T10:04:00Z",
        display_title: "Prepare package",
      },
      { jobs: [] },
    ),
    null,
  );
});

test("collects only failed or cancelled GitHub workflow steps", () => {
  const result = parseGitHubWorkflowFailedSteps({
    jobs: [
      {
        name: "Build APK",
        steps: [
          { name: "Checkout", conclusion: "success" },
          { name: "Assemble release APK", conclusion: "failure" },
        ],
      },
      {
        name: "Post-build cleanup",
        steps: [{ name: "Upload diagnostic artifact", conclusion: "cancelled" }],
      },
    ],
  });

  assert.deepEqual(result, [
    "Build APK — Assemble release APK (failure)",
    "Post-build cleanup — Upload diagnostic artifact (cancelled)",
  ]);
});

test("ignores malformed GitHub job payloads and caps diagnostic details", () => {
  assert.deepEqual(parseGitHubWorkflowFailedSteps(null), []);
  assert.deepEqual(parseGitHubWorkflowFailedSteps({ jobs: "invalid" }), []);

  const result = parseGitHubWorkflowFailedSteps({
    jobs: Array.from({ length: 20 }, (_, index) => ({
      name: `Job ${index}`,
      steps: [{ name: "Step", conclusion: "failure" }],
    })),
  });

  assert.equal(result.length, 12);
});
