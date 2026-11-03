import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import { captchaChallengesTable, rateLimitsTable } from "@workspace/db/schema";

const CAPTCHA_LIFETIME_MS = 5 * 60 * 1000;
export const REQUEST_DEVICE_COOKIE_NAME = "web2app_request_device";
const REQUEST_DEVICE_COOKIE_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

export function requireSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be configured with at least 32 characters.");
  }
  return secret;
}

export function tokenDigest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function keyedDigest(value: string): string {
  return createHmac("sha256", requireSessionSecret()).update(value).digest("hex");
}

export function clientAddress(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function readRequestCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function requestDeviceSignature(id: string): Buffer {
  return createHmac("sha256", requireSessionSecret())
    .update(`request-device:${id}`)
    .digest();
}

export function getOrCreateRequestDeviceId(
  req: Request,
  res: Response,
): string {
  const token = readRequestCookie(req, REQUEST_DEVICE_COOKIE_NAME);
  const [existingId, suppliedSignature, extra] = token?.split(".") ?? [];
  if (
    existingId &&
    /^[a-f0-9]{64}$/.test(existingId) &&
    suppliedSignature &&
    !extra &&
    /^[a-f0-9]{64}$/.test(suppliedSignature)
  ) {
    const expected = requestDeviceSignature(existingId);
    const supplied = Buffer.from(suppliedSignature, "hex");
    if (
      supplied.length === expected.length &&
      timingSafeEqual(supplied, expected)
    ) {
      return existingId;
    }
  }

  const id = randomBytes(32).toString("hex");
  const signature = requestDeviceSignature(id).toString("hex");
  res.cookie(REQUEST_DEVICE_COOKIE_NAME, `${id}.${signature}`, {
    ...sessionCookieOptions(REQUEST_DEVICE_COOKIE_MAX_AGE_MS),
    path: "/",
  });
  return id;
}

export function hashCaptchaAnswer(id: string, answer: string): string {
  return keyedDigest(`captcha:${id}:${answer.trim().toLowerCase()}`);
}

export async function createCaptcha() {
  const id = randomUUID();
  const answer = String(randomInt(0, 10000)).padStart(4, "0");
  const expiresAt = new Date(Date.now() + CAPTCHA_LIFETIME_MS);
  await db.insert(captchaChallengesTable).values({
    id,
    answerHash: hashCaptchaAnswer(id, answer),
    expiresAt,
  });
  const imageDataUrl = `data:image/svg+xml;base64,${Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="170" height="58" viewBox="0 0 170 58"><rect width="170" height="58" rx="10" fill="#e8f2f8"/><path d="M8 42Q45 8 82 40T162 19M14 14Q63 50 101 17T163 38" fill="none" stroke="#9cbdd0" stroke-width="2"/><text x="85" y="39" text-anchor="middle" font-family="monospace" font-size="28" font-weight="700" letter-spacing="7" fill="#183d59">${answer}</text></svg>`,
  ).toString("base64")}`;
  return { id, imageDataUrl, expiresAt: expiresAt.toISOString() };
}

export async function verifyCaptcha(
  id: string,
  answer: string,
  consume = false,
): Promise<boolean> {
  const [challenge] = await db
    .select()
    .from(captchaChallengesTable)
    .where(
      and(
        eq(captchaChallengesTable.id, id),
        gt(captchaChallengesTable.expiresAt, new Date()),
        isNull(captchaChallengesTable.consumedAt),
      ),
    )
    .limit(1);
  if (!challenge) return false;
  const expected = Buffer.from(challenge.answerHash, "hex");
  const actual = Buffer.from(hashCaptchaAnswer(id, answer), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return false;
  }
  if (consume) {
    const updated = await db
      .update(captchaChallengesTable)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(captchaChallengesTable.id, id),
          isNull(captchaChallengesTable.consumedAt),
          gt(captchaChallengesTable.expiresAt, new Date()),
        ),
      )
      .returning({ id: captchaChallengesTable.id });
    return updated.length === 1;
  }
  return true;
}

export async function allowRequest(
  key: string,
  maxAttempts: number,
  windowMs: number,
  blockMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds?: number; attempts?: number }> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  const blockedUntil = new Date(now.getTime() + blockMs);
  const keyHash = keyedDigest(key);
  const rows = await db
    .insert(rateLimitsTable)
    .values({ keyHash, attempts: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: rateLimitsTable.keyHash,
      set: {
        attempts: sql`CASE WHEN ${rateLimitsTable.windowStartedAt} <= ${cutoff}
          THEN 1 ELSE ${rateLimitsTable.attempts} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${rateLimitsTable.windowStartedAt} <= ${cutoff}
          THEN ${now} ELSE ${rateLimitsTable.windowStartedAt} END`,
        blockedUntil: sql`CASE
          WHEN ${rateLimitsTable.blockedUntil} > ${now} THEN ${rateLimitsTable.blockedUntil}
          WHEN ${rateLimitsTable.windowStartedAt} <= ${cutoff} THEN NULL
          WHEN ${rateLimitsTable.attempts} + 1 >= ${maxAttempts} THEN ${blockedUntil}
          ELSE NULL
        END`,
      },
    })
    .returning({
      attempts: rateLimitsTable.attempts,
      blockedUntil: rateLimitsTable.blockedUntil,
    });
  const row = rows[0];
  if (!row) return { allowed: false, retryAfterSeconds: Math.ceil(blockMs / 1000) };
  if (row.blockedUntil && new Date(row.blockedUntil) > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((new Date(row.blockedUntil).getTime() - now.getTime()) / 1000),
      ),
      attempts: row.attempts,
    };
  }
  return { allowed: true, attempts: row.attempts };
}

export async function allowOncePerWindow(
  key: string,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  const keyHash = keyedDigest(key);
  const rows = await db
    .insert(rateLimitsTable)
    .values({ keyHash, attempts: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: rateLimitsTable.keyHash,
      set: {
        attempts: sql`CASE
          WHEN ${rateLimitsTable.windowStartedAt} <= ${cutoff} THEN 1
          ELSE ${rateLimitsTable.attempts} + 1
        END`,
        windowStartedAt: sql`CASE
          WHEN ${rateLimitsTable.windowStartedAt} <= ${cutoff} THEN ${now}
          ELSE ${rateLimitsTable.windowStartedAt}
        END`,
        blockedUntil: sql`CASE
          WHEN ${rateLimitsTable.windowStartedAt} <= ${cutoff} THEN NULL
          WHEN ${rateLimitsTable.attempts} >= 1
            THEN ${rateLimitsTable.windowStartedAt} + (${windowMs} * interval '1 millisecond')
          ELSE NULL
        END`,
      },
    })
    .returning({ blockedUntil: rateLimitsTable.blockedUntil });
  const blockedUntil = rows[0]?.blockedUntil;
  if (blockedUntil && new Date(blockedUntil) > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((new Date(blockedUntil).getTime() - now.getTime()) / 1000)),
    };
  }
  return { allowed: true };
}

export async function releaseOncePerWindow(key: string): Promise<void> {
  await db
    .delete(rateLimitsTable)
    .where(eq(rateLimitsTable.keyHash, keyedDigest(key)));
}

export function sessionCookieOptions(maxAgeMs: number) {
  const configuredSameSite = process.env.COOKIE_SAME_SITE?.toLowerCase();
  const sameSite: "lax" | "strict" | "none" =
    configuredSameSite === "strict" || configuredSameSite === "none"
      ? configuredSameSite
      : "lax";
  return {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE !== "false" || sameSite === "none",
    sameSite,
    path: "/api",
    maxAge: maxAgeMs,
  };
}
