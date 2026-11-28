import { timingSafeEqual } from "node:crypto";
import type { PersistedLogEntry } from "./logger";

const MAX_BATCH_SIZE = 100;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function boundedString(value: unknown, maxLength = 256): string | undefined {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, maxLength)
    : undefined;
}

function numericStatus(record: JsonRecord, nested?: JsonRecord): number | undefined {
  const response = isRecord(nested?.res) ? nested.res : undefined;
  const candidate =
    record.statusCode ??
    record.status_code ??
    record.status ??
    response?.statusCode;
  return typeof candidate === "number" && Number.isInteger(candidate)
    ? candidate
    : undefined;
}

function parseEmbeddedJson(message: string): JsonRecord | undefined {
  const openingBrace = message.indexOf("{");
  if (openingBrace < 0) return undefined;
  try {
    const parsed: unknown = JSON.parse(message.slice(openingBrace));
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function levelFromValue(value: unknown): PersistedLogEntry["level"] | undefined {
  if (typeof value === "number") {
    if (value >= 60) return "fatal";
    if (value >= 50) return "error";
    if (value >= 40) return "warn";
    return undefined;
  }
  if (typeof value !== "string") return undefined;
  const normalized = value.toLowerCase();
  if (["fatal", "critical", "panic"].includes(normalized)) return "fatal";
  if (["error", "err"].includes(normalized)) return "error";
  if (["warn", "warning"].includes(normalized)) return "warn";
  return undefined;
}

function classifyLog(
  record: JsonRecord,
  message: string,
  nested?: JsonRecord,
): PersistedLogEntry["level"] | undefined {
  const explicitLevel =
    levelFromValue(record.severity ?? record.level ?? record.logLevel) ??
    levelFromValue(nested?.severity ?? nested?.level ?? nested?.logLevel);
  if (explicitLevel) return explicitLevel;

  const statusCode = numericStatus(record, nested);
  if (statusCode !== undefined) {
    if (statusCode >= 500) return "error";
    if (statusCode >= 400 && statusCode !== 401 && statusCode !== 404) {
      return "warn";
    }
  }

  if (/\bstderr\s+F\b/i.test(message)) return "error";
  if (
    /\b(fatal|critical|panic|uncaught exception|unhandled rejection|failed|failure|exception|crash(?:ed)?)\b/i.test(
      message,
    )
  ) {
    return "error";
  }
  if (/\b(warn(?:ing)?)\b/i.test(message)) return "warn";
  return undefined;
}

function logMessage(record: JsonRecord, nested?: JsonRecord): string | undefined {
  const raw = record.message ?? record.log ?? record.msg ?? record.body;
  const message = boundedString(raw, 8_000);
  if (!message) return undefined;
  if (nested) {
    const nestedMessage =
      boundedString(nested.msg, 4_000) ??
      (isRecord(nested.err)
        ? boundedString(nested.err.message, 4_000)
        : undefined);
    if (nestedMessage) return nestedMessage;
  }
  return message;
}

function toPersistedLog(record: unknown): PersistedLogEntry | undefined {
  if (!isRecord(record)) return undefined;
  const rawMessage = boundedString(
    record.message ?? record.log ?? record.msg ?? record.body,
    8_000,
  );
  if (!rawMessage) return undefined;
  const nested = parseEmbeddedJson(rawMessage);
  const level = classifyLog(record, rawMessage, nested);
  if (!level) return undefined;

  const message = logMessage(record, nested);
  if (!message) return undefined;
  const nestedError = isRecord(nested?.err) ? nested.err : undefined;
  const stack =
    boundedString(
      nestedError?.stack ?? nested?.stack ?? record.stack,
      12_000,
    ) ?? null;
  const meta: Record<string, unknown> = { source: "runtime_host" };
  for (const field of [
    "host",
    "service",
    "instance",
    "container",
    "environment",
    "project",
    "pod",
    "type",
    "source_type",
  ] as const) {
    const value = boundedString(record[field]);
    if (value) {
      meta[field.replace("source_type", "sourceType")] = value;
    }
  }
  const statusCode = numericStatus(record, nested);
  if (statusCode !== undefined) meta.statusCode = statusCode;
  const errorName = boundedString(nestedError?.name, 120);
  const errorCode = boundedString(nestedError?.code, 120);
  if (errorName) meta.errorName = errorName;
  if (errorCode) meta.errorCode = errorCode;

  return { level, message, stack, meta };
}

export function parseRuntimeLogBatch(body: unknown):
  | { ok: true; received: number; logs: PersistedLogEntry[] }
  | { ok: false; reason: "invalid" | "too_many" } {
  const records = Array.isArray(body) ? body : isRecord(body) ? [body] : null;
  if (!records) return { ok: false, reason: "invalid" };
  if (records.length > MAX_BATCH_SIZE) {
    return { ok: false, reason: "too_many" };
  }
  return {
    ok: true,
    received: records.length,
    logs: records.flatMap((record) => {
      const entry = toPersistedLog(record);
      return entry ? [entry] : [];
    }),
  };
}

export function isRuntimeLogSinkAuthorized(
  authorizationHeader: string | undefined,
  configuredToken: string,
): boolean {
  if (
    configuredToken.length < 32 ||
    !authorizationHeader ||
    authorizationHeader.length > 512
  ) {
    return false;
  }
  const match = /^Bearer\s+([A-Za-z0-9._~+/_=-]+)$/i.exec(
    authorizationHeader.trim(),
  );
  if (!match) return false;
  const presented = match[1];
  const candidates = [presented];
  if (presented.length % 4 === 0) {
    try {
      const decoded = Buffer.from(presented, "base64").toString("utf8");
      if (
        decoded &&
        Buffer.from(decoded, "utf8")
          .toString("base64")
          .replace(/=+$/, "") === presented.replace(/=+$/, "")
      ) {
        candidates.push(decoded);
      }
    } catch {
      // Raw bearer tokens remain supported if they are not valid base64.
    }
  }

  const expected = Buffer.from(configuredToken, "utf8");
  return candidates.some((candidate) => {
    const actual = Buffer.from(candidate, "utf8");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}
