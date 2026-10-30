import assert from "node:assert/strict";
import { test } from "node:test";

process.env.GITHUB_TOKEN = "artifact-cleanup-test-token";
process.env.GITHUB_REPOSITORY = "test-owner/test-repository";

const { deleteBuildArtifact } = await import(
  "../dist/github-artifacts.mjs"
);
const originalFetch = globalThis.fetch;

test("deletes a recorded GitHub artifact by ID", async () => {
  let request;
  globalThis.fetch = async (input, init) => {
    request = { url: String(input), method: init.method, headers: init.headers };
    return new Response(null, { status: 204 });
  };

  try {
    await deleteBuildArtifact({ pin: "123456", artifactId: "987654321" });
    assert.equal(
      request.url,
      "https://api.github.com/repos/test-owner/test-repository/actions/artifacts/987654321",
    );
    assert.equal(request.method, "DELETE");
    assert.equal(request.headers.Authorization, "Bearer artifact-cleanup-test-token");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("finds and deletes legacy artifacts by the app PIN", async () => {
  const requests = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, method: init.method });
    if (init.method === "GET") {
      return new Response(
        JSON.stringify({
          total_count: 1,
          artifacts: [
            { id: 123, name: "web2app-apk-123456" },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(null, { status: 204 });
  };

  try {
    await deleteBuildArtifact({ pin: "123456", artifactId: null });
    assert.match(requests[0].url, /name=web2app-apk-123456/);
    assert.deepEqual(
      requests.slice(1).map((request) => request.url),
      ["https://api.github.com/repos/test-owner/test-repository/actions/artifacts/123"],
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("treats an already-removed GitHub artifact as cleaned up", async () => {
  globalThis.fetch = async () => new Response(null, { status: 404 });
  try {
    await deleteBuildArtifact({ pin: "123456", artifactId: "987654321" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects failed GitHub artifact deletion so cleanup can retry", async () => {
  globalThis.fetch = async () => new Response(null, { status: 403 });
  try {
    await assert.rejects(
      deleteBuildArtifact({ pin: "123456", artifactId: "987654321" }),
      /GitHub Actions artifact request failed \(403\)/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
