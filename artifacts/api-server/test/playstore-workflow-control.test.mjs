import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findPlayStoreWorkflowRun,
  getPlayStoreWorkflowFailureStep,
  requestPlayStoreWorkflowCancellation,
} from "../dist/builds.mjs";

const run = (overrides = {}) => ({
  id: 8421,
  path: ".github/workflows/playstore-package.yml@refs/heads/main",
  status: "in_progress",
  conclusion: null,
  created_at: "2026-11-04T08:00:00Z",
  display_title: "Prepare Play Store package 8d7e3cb8-182e-41cc-9b38-66276c762d9f",
  ...overrides,
});

function configureGitHub(t, fetchMock) {
  const previous = {
    token: process.env.GITHUB_TOKEN,
    repository: process.env.GITHUB_REPOSITORY,
  };
  process.env.GITHUB_TOKEN = "test-token";
  process.env.GITHUB_REPOSITORY = "webtoappcloud/webtoappcloud";
  t.after(() => {
    if (previous.token === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previous.token;
    if (previous.repository === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = previous.repository;
  });
  t.mock.method(globalThis, "fetch", fetchMock);
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("resolves a build by its unique attempt id", async (t) => {
  const buildAttemptId = "8d7e3cb8-182e-41cc-9b38-66276c762d9f";
  configureGitHub(t, async () =>
    jsonResponse({ workflow_runs: [run()] }),
  );

  const result = await findPlayStoreWorkflowRun({ buildAttemptId });
  assert.equal(result?.id, "8421");
  assert.equal(result?.path.split("@")[0], ".github/workflows/playstore-package.yml");
});

test("identifies the failed Play Store workflow step", async (t) => {
  configureGitHub(t, async (url) => {
    assert.match(String(url), /\/actions\/runs\/8421\/jobs\?per_page=100$/);
    return jsonResponse({
      jobs: [{
        steps: [
          { name: "Check out app source", conclusion: "success" },
          { name: "Register workflow run for admin cancellation", conclusion: "failure" },
          { name: "Mark Play Store package failed", conclusion: "success" },
        ],
      }],
    });
  });

  assert.equal(
    await getPlayStoreWorkflowFailureStep("8421"),
    "Register workflow run for admin cancellation",
  );
});

test("refuses an ambiguous legacy run match", async (t) => {
  configureGitHub(t, async () =>
    jsonResponse({
      workflow_runs: [
        run({ id: 8421, created_at: "2026-11-04T08:00:10Z" }),
        run({ id: 8422, created_at: "2026-11-04T08:01:00Z" }),
      ],
    }),
  );

  await assert.rejects(
    findPlayStoreWorkflowRun({
      ticketCreatedAt: new Date("2026-11-04T08:00:00Z"),
    }),
    /More than one GitHub run could match/,
  );
});

test("cancels only a verified Play Store workflow run", async (t) => {
  const calls = [];
  configureGitHub(t, async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET" });
    if (String(url).endsWith("/actions/runs/8421")) {
      return jsonResponse(run());
    }
    if (String(url).endsWith("/actions/runs/8421/cancel")) {
      return new Response(null, { status: 202 });
    }
    throw new Error(`Unexpected GitHub API request: ${String(url)}`);
  });

  const result = await requestPlayStoreWorkflowCancellation("8421");
  assert.equal(result.kind, "requested");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "POST"]);
});

test("does not cancel a run from another workflow", async (t) => {
  let cancelCalled = false;
  configureGitHub(t, async (url) => {
    if (String(url).endsWith("/actions/runs/8421")) {
      return jsonResponse(run({ path: ".github/workflows/web2app-build.yml" }));
    }
    cancelCalled = true;
    return new Response(null, { status: 202 });
  });

  await assert.rejects(
    requestPlayStoreWorkflowCancellation("8421"),
    /not the Play Store package workflow/,
  );
  assert.equal(cancelCalled, false);
});
