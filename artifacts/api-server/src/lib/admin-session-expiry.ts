export function normalizeAdminSessionExpiry(value: unknown): Date {
  const expiry =
    value instanceof Date
      ? value
      : typeof value === "string" || typeof value === "number"
        ? new Date(value)
        : null;

  if (!expiry || !Number.isFinite(expiry.getTime())) {
    throw new TypeError("Admin session expiry is not a valid timestamp.");
  }

  return expiry;
}
