import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const {
  buildEstimateMinutesFromEnv,
  estimateBuildMinutesFromRecentDurations,
  estimateQueueWaitMinutes,
} = await import(pathToFileURL(path.join(testDirectory, "../dist/build-estimate.mjs")).href);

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

test("uses the median of up to seven recent successful runs plus a five-minute buffer", () => {
  const estimate = estimateBuildMinutesFromRecentDurations(
    [32.6, 47.3, 36.3, 30.2, 38.1, 29.4, 40.5, 150],
    60,
    5,
  );
  assert.deepEqual(estimate, {
    minutes: 42,
    sampleCount: 7,
    source: "recent_successes",
  });
  assert.equal(estimateQueueWaitMinutes(3, estimate.minutes), 84);
});

test("uses the configured estimate until at least three valid runs exist", () => {
  assert.deepEqual(estimateBuildMinutesFromRecentDurations([25, 30], 60), {
    minutes: 60,
    sampleCount: 2,
    source: "configured_fallback",
  });
});

test("rejects invalid build estimate values", () => {
  withEstimate("0", () => {
    assert.throws(() => buildEstimateMinutesFromEnv(), /between 1 and 180/);
  });
});
