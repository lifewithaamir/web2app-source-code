export function buildEstimateMinutesFromEnv(): number {
  const raw = process.env.BUILD_ESTIMATE_MINUTES;
  const value = raw === undefined ? 60 : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 180) {
    throw new Error("BUILD_ESTIMATE_MINUTES must be a whole number between 1 and 180.");
  }
  return value;
}

export function estimateQueueWaitMinutes(queueNumber: number): number {
  const concurrency = Number(process.env.GITHUB_APK_BUILD_CONCURRENCY ?? 2);
  const safeConcurrency =
    Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 4
      ? concurrency
      : 2;
  return (
    Math.ceil(Math.max(1, queueNumber) / safeConcurrency) *
    buildEstimateMinutesFromEnv()
  );
}
