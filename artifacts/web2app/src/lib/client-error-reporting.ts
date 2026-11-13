import type { ClientErrorReportInput } from "@workspace/api-client-react";

type ClientErrorSource = ClientErrorReportInput["source"];
type ClientErrorKind = ClientErrorReportInput["kind"];

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "") ?? "";
const MAX_REPORTS_PER_PAGE = 10;
const DEDUPE_WINDOW_MS = 60_000;
const recentReports = new Map<string, number>();
let reportsSent = 0;

function errorMessage(value: unknown): string {
  if (value instanceof Error) return value.message || value.name;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) || "Unknown browser error";
  } catch {
    return String(value);
  }
}

function errorStack(value: unknown): string | undefined {
  return value instanceof Error ? value.stack : undefined;
}

export function sendClientErrorReport(input: {
  source: ClientErrorSource;
  kind: ClientErrorKind;
  error: unknown;
  componentStack?: string;
}): void {
  if (reportsSent >= MAX_REPORTS_PER_PAGE) return;

  const message = errorMessage(input.error).slice(0, 1000);
  const stack = errorStack(input.error)?.slice(0, 12_000);
  const key = `${input.source}|${input.kind}|${message}|${stack ?? ""}`;
  const now = Date.now();
  const priorTimestamp = recentReports.get(key);
  if (priorTimestamp && now - priorTimestamp < DEDUPE_WINDOW_MS) return;

  recentReports.set(key, now);
  reportsSent += 1;
  const report: ClientErrorReportInput = {
    source: input.source,
    kind: input.kind,
    message,
    ...(stack ? { stack } : {}),
    ...(input.componentStack
      ? { componentStack: input.componentStack.slice(0, 12_000) }
      : {}),
    route: window.location.pathname.slice(0, 256),
  };

  void fetch(`${apiBaseUrl}/api/telemetry/client-errors`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    keepalive: true,
    body: JSON.stringify(report),
  }).catch(() => {
    // Error reporting must not trigger another error or block the app.
  });
}

export function installGlobalErrorReporting(source: ClientErrorSource): void {
  window.addEventListener("error", (event) => {
    sendClientErrorReport({
      source,
      kind: "global_error",
      error: event.error ?? event.message ?? "Unknown browser error",
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    sendClientErrorReport({
      source,
      kind: "unhandled_rejection",
      error: event.reason,
    });
  });
}
