export function buildEstimateMinutesFromEnv(): number {
  const raw = process.env.BUILD_ESTIMATE_MINUTES;
  const value = raw === undefined ? 60 : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 180) {
    throw new Error("BUILD_ESTIMATE_MINUTES must be a whole number between 1 and 180.");
  }
  return value;
}

export type BuildEstimate = {
  minutes: number;
  sampleCount: number;
  source: "recent_successes" | "configured_fallback" | "github_unavailable";
};

export function estimateBuildMinutesFromRecentDurations(
  durations: number[],
  fallbackMinutes = buildEstimateMinutesFromEnv(),
  marginMinutes = 0,
): BuildEstimate {
  const samples = durations
    .filter(
      (duration) =>
        Number.isFinite(duration) && duration > 0 && duration <= 180,
    )
    .slice(0, 7);

  if (samples.length === 0) {
    return {
      minutes: fallbackMinutes,
      sampleCount: samples.length,
      source: "configured_fallback",
    };
  }

  const sorted = [...samples].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0
      ? (sorted[middle - 1] + sorted[middle]) / 2
      : sorted[middle];

  return {
    minutes: Math.max(
      1,
      Math.min(180, Math.ceil(median + Math.max(0, marginMinutes))),
    ),
    sampleCount: samples.length,
    source: "recent_successes",
  };
}

export function estimateQueueWaitMinutes(
  queueNumber: number,
  buildMinutes = buildEstimateMinutesFromEnv(),
): number {
  const concurrency = Number(process.env.GITHUB_APK_BUILD_CONCURRENCY ?? 2);
  const safeConcurrency =
    Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 4
      ? concurrency
      : 2;
  const safeBuildMinutes = Math.max(1, Math.min(180, Math.ceil(buildMinutes)));
  return (
    Math.ceil(Math.max(1, queueNumber) / safeConcurrency) *
    safeBuildMinutes
  );
}
