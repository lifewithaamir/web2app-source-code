import { scrypt as scryptCallback, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db } from "@workspace/db";
import { normalizeAdminSessionExpiry } from "./admin-session-expiry";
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

export async function ensureAdminSessionUser() {
  const [existing] = await db
    .select({ id: adminUsersTable.id, username: adminUsersTable.username })
    .from(adminUsersTable)
    .orderBy(asc(adminUsersTable.id))
    .limit(1);

  if (existing) return existing;

  const username = process.env.ADMIN_DISPLAY_NAME?.trim() || "admin";
  if (username.length < 3 || username.length > 100) {
    throw new Error("ADMIN_DISPLAY_NAME must be 3–100 characters.");
  }

  const [created] = await db
      .insert(adminUsersTable)
      .values({
        username,
        passwordHash: await hashPassword(randomBytes(32).toString("hex")),
      })
      .onConflictDoNothing({ target: adminUsersTable.username })
      .returning({ id: adminUsersTable.id, username: adminUsersTable.username });

  if (created) return created;

  const [concurrent] = await db
    .select({ id: adminUsersTable.id, username: adminUsersTable.username })
    .from(adminUsersTable)
    .orderBy(asc(adminUsersTable.id))
    .limit(1);
  if (!concurrent) throw new Error("Could not initialize the admin session user.");
  return concurrent;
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

async function authenticateAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
  touchSession: boolean,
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
        expiresAt: adminSessionsTable.expiresAt,
      })
      .from(adminSessionsTable)
      .innerJoin(adminUsersTable, eq(adminSessionsTable.adminUserId, adminUsersTable.id))
      .where(
        eq(adminSessionsTable.tokenHash, tokenDigest(token)),
      )
      .limit(1);
    const currentExpiry = session
      ? normalizeAdminSessionExpiry(session.expiresAt)
      : null;
    if (!session || !currentExpiry || currentExpiry.getTime() <= now.getTime()) {
      if (session) {
        await db
          .delete(adminSessionsTable)
          .where(eq(adminSessionsTable.tokenHash, session.id));
      }
      res.clearCookie(ADMIN_COOKIE_NAME, sessionCookieOptions(0));
      res.status(401).json({ message: "Admin session expired." });
      return;
    }
    let sessionExpiresAt = currentExpiry;
    if (touchSession) {
      const [refreshedSession] = await db
        .update(adminSessionsTable)
        .set({
          lastActivityAt: now,
          expiresAt: sql`GREATEST(${adminSessionsTable.expiresAt}, ${now}::timestamptz + interval '15 minutes')`,
        })
        .where(
          and(
            eq(adminSessionsTable.tokenHash, session.id),
            gt(adminSessionsTable.expiresAt, now),
          ),
        )
        .returning({ expiresAt: adminSessionsTable.expiresAt });
      if (!refreshedSession) {
        res.clearCookie(ADMIN_COOKIE_NAME, sessionCookieOptions(0));
        res.status(401).json({ message: "Admin session expired." });
        return;
      }
      sessionExpiresAt = normalizeAdminSessionExpiry(refreshedSession.expiresAt);
      res.cookie(
        ADMIN_COOKIE_NAME,
        token,
        sessionCookieOptions(sessionExpiresAt.getTime() - now.getTime()),
      );
    }
    res.locals.admin = {
      id: session.adminUserId,
      username: session.username,
      tokenHash: session.id,
      expiresAt: sessionExpiresAt,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  await authenticateAdmin(req, res, next, true);
}

export async function requireAdminWithoutTouch(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  await authenticateAdmin(req, res, next, false);
}
