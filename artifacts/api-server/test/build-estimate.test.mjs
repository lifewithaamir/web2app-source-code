import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const { buildEstimateMinutesFromEnv, estimateQueueWaitMinutes } = await import(
  pathToFileURL(path.join(testDirectory, "../dist/build-estimate.mjs")).href
);

function withEstimate(value, run) {
  const previous = process.env.BUILD_ESTIMATE_MINUTES;
  if (value === undefined) delete process.env.BUILD_ESTIMATE_MINUTES;
  else process.env.BUILD_ESTIMATE_MINUTES = value;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.BUILD_ESTIMATE_MINUTES;
    else process.env.BUILD_ESTIMATE_MINUTES = previous;
  }
}

test("defaults each active queue position to a 60-minute estimate", () => {
  withEstimate(undefined, () => {
    assert.equal(buildEstimateMinutesFromEnv(), 60);
    assert.equal(estimateQueueWaitMinutes(1), 60);
    assert.equal(estimateQueueWaitMinutes(2), 60);
    assert.equal(estimateQueueWaitMinutes(3), 120);
  });
});

test("keeps the build estimate configurable", () => {
  withEstimate("25", () => {
    assert.equal(buildEstimateMinutesFromEnv(), 25);
    assert.equal(estimateQueueWaitMinutes(2), 25);
    assert.equal(estimateQueueWaitMinutes(3), 50);
  });
});

test("rejects invalid build estimate values", () => {
  withEstimate("0", () => {
    assert.throws(() => buildEstimateMinutesFromEnv(), /between 1 and 180/);
  });
});
