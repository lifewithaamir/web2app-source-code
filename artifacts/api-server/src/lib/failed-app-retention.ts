export const FAILED_APP_DATA_RETENTION_MS = 48 * 60 * 60 * 1000;

export function failedAppDataExpiresAt(now = new Date()): Date {
  return new Date(now.getTime() + FAILED_APP_DATA_RETENTION_MS);
}
