import assert from "node:assert/strict";
import test from "node:test";
import {
  findMatchingApkWorkflowRun,
  parseGitHubWorkflowFailedSteps,
  parseGitHubWorkflowProgress,
} from "../dist/builds.mjs";

test("matches the actual customer APK workflow title before its started callback", () => {
  const runs = [
    {
      id: "815",
      path: ".github/workflows/build.yml@refs/heads/main",
      status: "queued",
      conclusion: null,
      createdAt: "2026-11-15T10:01:00Z",
      startedAt: null,
      updatedAt: "2026-11-15T10:01:00Z",
      displayTitle: "Native Android APK build for PIN 042210",
    },
    {
      id: "816",
      path: ".github/workflows/build.yml@refs/heads/main",
      status: "queued",
      conclusion: null,
      createdAt: "2026-11-15T10:02:00Z",
      startedAt: null,
      updatedAt: "2026-11-15T10:02:00Z",
      displayTitle: "Native Android APK build for PIN 999999",
    },
  ];

  assert.equal(
    findMatchingApkWorkflowRun(runs, {
      pin: "042210",
      dispatchedAt: Date.parse("2026-11-15T10:00:00Z"),
      requestedAt: Date.parse("2026-11-15T09:59:00Z"),
    })?.id,
    "815",
  );
  assert.equal(
    findMatchingApkWorkflowRun(runs, {
      pin: "042210",
      runId: "816",
      dispatchedAt: Date.parse("2026-11-15T10:00:00Z"),
      requestedAt: Date.parse("2026-11-15T09:59:00Z"),
    })?.id,
    "816",
    "a previously recorded exact run ID takes priority",
  );
});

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
