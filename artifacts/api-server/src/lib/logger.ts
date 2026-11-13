import pino from "pino";

export type PersistedLogLevel = "warn" | "error" | "fatal";
export type PersistedLogEntry = {
  level: PersistedLogLevel;
  message: string;
  stack: string | null;
  meta: Record<string, unknown>;
};
type SystemLogSink = (entry: PersistedLogEntry) => void | Promise<void>;

const isProduction = process.env.NODE_ENV === "production";
let systemLogSink: SystemLogSink | undefined;
const pendingSystemLogWrites = new Set<Promise<void>>();

export function registerSystemLogSink(sink: SystemLogSink) {
  systemLogSink = sink;
}

export async function flushSystemLogWrites(timeoutMs = 2_000) {
  const writes = [...pendingSystemLogWrites];
  if (writes.length === 0) return;

  let timeout: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled(writes),
    new Promise<void>((resolve) => {
      timeout = setTimeout(resolve, timeoutMs);
      timeout.unref?.();
    }),
  ]);
  if (timeout) clearTimeout(timeout);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function captureLogMethod(args: unknown[], levelNumber: number) {
  if (levelNumber < 40 || !systemLogSink) return;

  const first = args[0];
  const context = first instanceof Error
    ? { err: first }
    : isRecord(first)
      ? first
      : {};
  if (context.skipSystemLog === true) return;

  const errorValue = context.err ?? (first instanceof Error ? first : undefined);
  const error = errorValue instanceof Error ? errorValue : undefined;
  const serializedError = isRecord(errorValue) ? errorValue : undefined;
  const stack =
    error?.stack ??
    (typeof serializedError?.stack === "string" ? serializedError.stack : null);
  const message =
    (typeof args[1] === "string" && args[1]) ||
    (typeof first === "string" && first) ||
    error?.message ||
    (typeof serializedError?.message === "string" && serializedError.message) ||
    (typeof context.msg === "string" && context.msg) ||
    "Server warning";
  const meta = { ...context };
  if (typeof meta.source !== "string") meta.source = "api_server";
  delete meta.err;
  delete meta.skipSystemLog;

  const entry: PersistedLogEntry = {
    level: levelNumber >= 60 ? "fatal" : levelNumber >= 50 ? "error" : "warn",
    message,
    stack,
    meta,
  };

  try {
    const write = Promise.resolve(systemLogSink(entry)).then(() => undefined);
    pendingSystemLogWrites.add(write);
    void write
      .catch(() => undefined)
      .finally(() => pendingSystemLogWrites.delete(write));
  } catch {
    // Database logging must never interrupt the original application log.
  }
}

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  hooks: {
    logMethod(args, method, level) {
      method.apply(this, args);
      captureLogMethod(args, level);
    },
  },
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
