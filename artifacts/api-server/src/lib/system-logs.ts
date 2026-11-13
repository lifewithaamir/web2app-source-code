import { and, eq, lt, or, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { db, systemLogsTable } from "@workspace/db";
import { logger, type PersistedLogEntry } from "./logger";

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1_000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1_000;
const SENSITIVE_KEY = /(authorization|cookie|password|secret|token|api.?key|pin)/i;
const MAX_BUFFERED_LOGS = 100;
type PreparedSystemLog = {
  level: PersistedLogEntry["level"];
  message: string;
  stack: string | null;
  meta: Record<string, unknown>;
  fingerprint: string;
  occurredAt: Date;
};
const pendingLogs: PreparedSystemLog[] = [];
let droppedPendingLogCount = 0;
let flushingPendingLogs = false;

function sanitizeText(value: string, maxLength: number) {
  return value
    .replace(/https?:\/\/[^\s"'<>]+/gi, (rawUrl) => {
      try {
        const url = new URL(rawUrl);
        return `${url.origin}${url.pathname}${url.search ? "?[redacted]" : ""}`;
      } catch {
        return `${rawUrl.split("?")[0]}?[redacted]`;
      }
    })
    .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
    .replace(
      /\b(token|secret|password|authorization|api[_-]?key)\s*[:=]\s*["']?[^,\s"']+/gi,
      "$1=[redacted]",
    )
    .slice(0, maxLength);
}

function sanitizeValue(
  value: unknown,
  key: string,
  depth: number,
  seen: WeakSet<object>,
): unknown {
  if (SENSITIVE_KEY.test(key)) return "[redacted]";
  if (typeof value === "string") return sanitizeText(value, 1_000);
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeText(value.message, 1_000),
      stack: value.stack ? sanitizeText(value.stack, 12_000) : null,
    };
  }
  if (typeof value !== "object") return String(value);
  if (depth >= 5) return "[nested data omitted]";
  if (seen.has(value)) return "[circular data omitted]";
  seen.add(value);

  if (Array.isArray(value)) {
    return value
      .slice(0, 25)
      .map((item) => sanitizeValue(item, "", depth + 1, seen));
  }

  const result: Record<string, unknown> = {};
  for (const [childKey, childValue] of Object.entries(value).slice(0, 40)) {
    result[childKey] = sanitizeValue(childValue, childKey, depth + 1, seen);
  }
  return result;
}

function sanitizeMeta(meta: Record<string, unknown>) {
  const sanitized = sanitizeValue(meta, "", 0, new WeakSet()) as Record<
    string,
    unknown
  >;
  const serialized = JSON.stringify(sanitized);
  if (Buffer.byteLength(serialized, "utf8") <= 12_000) return sanitized;
  return {
    truncated: true,
    preview: serialized.slice(0, 10_000),
  };
}

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`)
    .join(",")}}`;
}

export function createSystemLogFingerprint(entry: {
  level: PersistedLogEntry["level"];
  message: string;
  stack: string | null;
  meta: Record<string, unknown>;
}) {
  return createHash("sha256")
    .update(stableSerialize(entry))
    .digest("hex");
}

function prepareSystemLog(entry: PersistedLogEntry): PreparedSystemLog {
  const message = sanitizeText(entry.message, 4_000) || "Unspecified server log";
  const stack = entry.stack ? sanitizeText(entry.stack, 16_000) : null;
  const meta = sanitizeMeta(entry.meta);
  return {
    level: entry.level,
    message,
    stack,
    meta,
    fingerprint: createSystemLogFingerprint({ level: entry.level, message, stack, meta }),
    occurredAt: new Date(),
  };
}

async function writeSystemLog(entry: PreparedSystemLog): Promise<void> {
  const now = new Date();
  const retentionCutoff = new Date(now.getTime() - THREE_DAYS_MS);
  await db.insert(systemLogsTable).values({
    level: entry.level,
    message: entry.message,
    stack: entry.stack,
    meta: entry.meta,
    fingerprint: entry.fingerprint,
    occurrenceCount: 1,
    createdAt: entry.occurredAt,
    lastSeenAt: now,
  }).onConflictDoUpdate({
    target: systemLogsTable.fingerprint,
    set: {
      occurrenceCount: sql`CASE
        WHEN ${systemLogsTable.lastSeenAt} < ${retentionCutoff} THEN 1
        ELSE ${systemLogsTable.occurrenceCount} + 1
      END`,
      createdAt: sql`CASE
        WHEN ${systemLogsTable.lastSeenAt} < ${retentionCutoff} THEN ${entry.occurredAt}
        ELSE ${systemLogsTable.createdAt}
      END`,
      lastSeenAt: now,
    },
  });
}

function bufferSystemLog(entry: PreparedSystemLog): void {
  if (pendingLogs.length >= MAX_BUFFERED_LOGS) {
    pendingLogs.shift();
    droppedPendingLogCount += 1;
  }
  pendingLogs.push(entry);
}

async function flushPendingSystemLogs(): Promise<void> {
  if (flushingPendingLogs || (!pendingLogs.length && !droppedPendingLogCount)) return;
  flushingPendingLogs = true;
  try {
    if (droppedPendingLogCount) {
      const droppedCount = droppedPendingLogCount;
      const overflowLog = prepareSystemLog({
        level: "warn",
        message: "Some application logs were dropped while the database was unavailable.",
        stack: null,
        meta: { source: "system_log_buffer", droppedCount },
      });
      await writeSystemLog(overflowLog);
      droppedPendingLogCount = 0;
    }
    while (pendingLogs.length) {
      const next = pendingLogs[0];
      await writeSystemLog(next);
      pendingLogs.shift();
    }
  } catch {
    // Retain the bounded in-process buffer and retry after database recovery.
  } finally {
    flushingPendingLogs = false;
  }
}

export async function persistSystemLog(entry: PersistedLogEntry) {
  const prepared = prepareSystemLog(entry);
  try {
    await writeSystemLog(prepared);
    await flushPendingSystemLogs();
  } catch {
    // Keep a bounded in-process copy for the next successful database write.
    bufferSystemLog(prepared);
  }
}

export async function cleanupExpiredSystemLogs() {
  await flushPendingSystemLogs();
  const cutoff = new Date(Date.now() - THREE_DAYS_MS);
  const removed = await db
    .delete(systemLogsTable)
    .where(
      and(
        lt(systemLogsTable.createdAt, cutoff),
        or(
          eq(systemLogsTable.occurrenceCount, 1),
          lt(systemLogsTable.lastSeenAt, cutoff),
        ),
      ),
    )
    .returning({ id: systemLogsTable.id });
  return removed.length;
}

export function startSystemLogCleanupWorker() {
  const runCleanup = async () => {
    try {
      const removed = await cleanupExpiredSystemLogs();
      if (removed > 0) {
        logger.info({ removed }, "Expired system logs removed");
      }
    } catch (error) {
      logger.error({ err: error }, "System log cleanup failed");
    }
  };

  void runCleanup();
  const timer = setInterval(() => void runCleanup(), CLEANUP_INTERVAL_MS);
  timer.unref?.();
}
