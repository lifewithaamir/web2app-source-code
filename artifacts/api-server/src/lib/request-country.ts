import type { Request } from "express";

const DEFAULT_COUNTRY_HEADER = "cf-ipcountry";
const UNKNOWN_COUNTRY_CODES = new Set(["XX", "ZZ", "T1"]);

/**
 * Accept country only from the configured trusted edge/reverse-proxy header.
 * We intentionally do not look up or persist a customer's IP address.
 */
export function countryCodeFromRequest(req: Request): string | null {
  if (process.env.TRUST_PROXY !== "true") return null;

  const headerName = (
    process.env.REQUEST_COUNTRY_HEADER?.trim().toLowerCase() ||
    DEFAULT_COUNTRY_HEADER
  );
  if (!/^[a-z0-9-]+$/.test(headerName)) return null;

  const raw = req.headers[headerName];
  const candidate = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase();
  if (
    !candidate ||
    !/^[A-Z]{2}$/.test(candidate) ||
    UNKNOWN_COUNTRY_CODES.has(candidate)
  ) {
    return null;
  }
  return candidate;
}

export function maskAppName(appName: string): string {
  const words = appName.trim().split(/\s+/u).filter(Boolean).slice(0, 6);
  if (!words.length) return "App";
  return words
    .map((word) => `${Array.from(word)[0] ?? "A"}•••`)
    .join(" ")
    .slice(0, 60);
}
