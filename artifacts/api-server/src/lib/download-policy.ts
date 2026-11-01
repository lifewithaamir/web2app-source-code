export function isAppDownloadUnlocked(
  requestUnlocked: boolean,
  downloadFeeRequired: boolean,
): boolean {
  return !downloadFeeRequired || requestUnlocked;
}
