export function buildEstimateMinutesFromEnv(): number {
  const raw = process.env.BUILD_ESTIMATE_MINUTES;
  const value = raw === undefined ? 25 : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 180) {
    throw new Error("BUILD_ESTIMATE_MINUTES must be a whole number between 1 and 180.");
  }
  return value;
}

export function estimateQueueWaitMinutes(queueNumber: number): number {
  return Math.max(1, queueNumber) * buildEstimateMinutesFromEnv();
}
