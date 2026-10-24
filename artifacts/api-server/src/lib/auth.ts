import { scrypt as scryptCallback, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db } from "@workspace/db";
import {
  adminSessionsTable,
  adminUsersTable,
  appRequestsTable,
  appSessionsTable,
} from "@workspace/db/schema";
import { sessionCookieOptions, tokenDigest } from "./security";

const scrypt = promisify(scryptCallback);
export const APP_COOKIE_NAME = "web2app_app_session";
export const ADMIN_COOKIE_NAME = "web2app_admin_session";
export const ADMIN_IDLE_MS = 15 * 60 * 1000;
export const APP_SESSION_MS = 73 * 60 * 60 * 1000;

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const [algorithm, saltHex, digestHex] = encoded.split("$");
  if (algorithm !== "scrypt" || !saltHex || !digestHex) return false;
  const expected = Buffer.from(digestHex, "hex");
  const actual = (await scrypt(password, Buffer.from(saltHex, "hex"), expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function ensureBootstrapAdmin() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return false;
  if (username.length < 3 || password.length < 12 || password.length > 128) {
    throw new Error(
      "ADMIN_USERNAME must be at least 3 characters and ADMIN_PASSWORD must be 12–128 characters.",
    );
  }
  const [existing] = await db
    .select({ id: adminUsersTable.id })
    .from(adminUsersTable)
    .where(eq(adminUsersTable.username, username))
    .limit(1);
  if (!existing) {
    await db
      .insert(adminUsersTable)
      .values({ username, passwordHash: await hashPassword(password) })
      .onConflictDoNothing({ target: adminUsersTable.username });
  }
  return true;
}

export async function getAppForRequest(req: Request) {
  const token = readCookie(req, APP_COOKIE_NAME);
  if (!token) return null;
  const [session] = await db
    .select({ appRequest: appRequestsTable })
    .from(appSessionsTable)
    .innerJoin(appRequestsTable, eq(appSessionsTable.appRequestId, appRequestsTable.id))
    .where(
      and(
        eq(appSessionsTable.tokenHash, tokenDigest(token)),
        gt(appSessionsTable.expiresAt, new Date()),
        gt(appRequestsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return session?.appRequest ?? null;
}

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const token = readCookie(req, ADMIN_COOKIE_NAME);
    if (!token) {
      res.status(401).json({ message: "Admin sign-in required." });
      return;
    }
    const now = new Date();
    const [session] = await db
      .select({
        id: adminSessionsTable.tokenHash,
        adminUserId: adminSessionsTable.adminUserId,
        username: adminUsersTable.username,
        lastActivityAt: adminSessionsTable.lastActivityAt,
        expiresAt: adminSessionsTable.expiresAt,
      })
      .from(adminSessionsTable)
      .innerJoin(adminUsersTable, eq(adminSessionsTable.adminUserId, adminUsersTable.id))
      .where(
        and(
          eq(adminSessionsTable.tokenHash, tokenDigest(token)),
          gt(adminSessionsTable.expiresAt, now),
        ),
      )
      .limit(1);
    if (
      !session ||
      now.getTime() - session.lastActivityAt.getTime() > ADMIN_IDLE_MS
    ) {
      if (session) {
        await db
          .delete(adminSessionsTable)
          .where(eq(adminSessionsTable.tokenHash, session.id));
      }
      res.clearCookie(ADMIN_COOKIE_NAME, sessionCookieOptions(0));
      res.status(401).json({ message: "Admin session expired." });
      return;
    }
    const nextExpiry = new Date(now.getTime() + ADMIN_IDLE_MS);
    await db
      .update(adminSessionsTable)
      .set({ lastActivityAt: now, expiresAt: nextExpiry })
      .where(eq(adminSessionsTable.tokenHash, session.id));
    res.locals.admin = {
      id: session.adminUserId,
      username: session.username,
      tokenHash: session.id,
    };
    next();
  } catch (error) {
    next(error);
  }
}
