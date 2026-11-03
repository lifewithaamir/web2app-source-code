const MAX_PACKAGE_SEGMENT_LENGTH = 40;
const MAX_SUFFIX_ATTEMPTS = 100_000;

export function suggestUniquePlayStorePackageName(
  applicationId: string,
  takenNames: ReadonlySet<string>,
): string | null {
  if (!takenNames.has(applicationId)) return applicationId;

  const separator = applicationId.lastIndexOf(".");
  if (separator < 0) return null;
  const parentSegments = applicationId.slice(0, separator + 1);
  const appSegment = applicationId.slice(separator + 1);

  for (let suffixNumber = 2; suffixNumber <= MAX_SUFFIX_ATTEMPTS; suffixNumber += 1) {
    const suffix = String(suffixNumber);
    const stem = appSegment.slice(0, MAX_PACKAGE_SEGMENT_LENGTH - suffix.length);
    const candidate = `${parentSegments}${stem}${suffix}`;
    if (!takenNames.has(candidate)) return candidate;
  }

  return null;
}
