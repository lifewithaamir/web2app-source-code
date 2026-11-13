import assert from "node:assert/strict";
import test from "node:test";
import { parseGitHubWorkflowFailedSteps } from "../dist/builds.mjs";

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
