import { inArray, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { rateLimitsTable, siteSettingsTable } from "@workspace/db/schema";
import { keyedDigest } from "./security";

export const DEFAULT_APP_REQUEST_LIMIT_HOURS = 12;
export const MIN_APP_REQUEST_LIMIT_HOURS = 1;
export const MAX_APP_REQUEST_LIMIT_HOURS = 168;
const HOUR_MS = 60 * 60 * 1000;
const APP_REQUEST_MAX_ATTEMPTS = 4;

export type AppRequestLimitSettings = {
  enabled: boolean;
  hours: number;
};

export type AppRequestEligibility = {
  allowed: boolean;
  retryAfterSeconds: number;
  retryAt: string | null;
  reason: "cooldown" | "security_throttle" | null;
};

type AppRequestLimitIdentity = {
  ip: string;
  deviceId: string;
  fingerprint?: string;
};

export async function getAppRequestLimitSettings(): Promise<AppRequestLimitSettings> {
  const [settings] = await db
    .select({
      enabled: siteSettingsTable.appRequestLimitEnabled,
      hours: siteSettingsTable.appRequestLimitHours,
    })
    .from(siteSettingsTable)
    .where(sql`${siteSettingsTable.id} = 1`)
    .limit(1);

  return {
    enabled: settings?.enabled ?? true,
    hours: Math.min(
      MAX_APP_REQUEST_LIMIT_HOURS,
      Math.max(
        MIN_APP_REQUEST_LIMIT_HOURS,
        settings?.hours ?? DEFAULT_APP_REQUEST_LIMIT_HOURS,
      ),
    ),
  };
}

function cooldownKeys(identity: AppRequestLimitIdentity): string[] {
  return [
    `app-create-daily:${identity.ip}`,
    `app-create-daily-device:${identity.deviceId}`,
    ...(identity.fingerprint
      ? [`app-create-daily-fingerprint:${identity.fingerprint}`]
      : []),
  ];
}

export async function getAppRequestEligibility(
  identity: AppRequestLimitIdentity,
  settings?: AppRequestLimitSettings,
): Promise<AppRequestEligibility> {
  const limits = settings ?? (await getAppRequestLimitSettings());
  const now = Date.now();
  const keys = [
    `app-create:${identity.ip}`,
    ...(limits.enabled ? cooldownKeys(identity) : []),
  ];
  const hashes = [...new Set(keys.map(keyedDigest))];
  const rows = hashes.length
    ? await db
        .select({
          keyHash: rateLimitsTable.keyHash,
          attempts: rateLimitsTable.attempts,
          windowStartedAt: rateLimitsTable.windowStartedAt,
          blockedUntil: rateLimitsTable.blockedUntil,
        })
        .from(rateLimitsTable)
        .where(inArray(rateLimitsTable.keyHash, hashes))
    : [];
  const rowsByHash = new Map(rows.map((row) => [row.keyHash, row]));
  const blocking: { until: number; reason: NonNullable<AppRequestEligibility["reason"]> }[] = [];

  const hourlyRow = rowsByHash.get(keyedDigest(`app-create:${identity.ip}`));
  if (hourlyRow) {
    const explicitBlock = hourlyRow.blockedUntil
      ? new Date(hourlyRow.blockedUntil).getTime()
      : 0;
    if (explicitBlock > now) {
      blocking.push({ until: explicitBlock, reason: "security_throttle" });
    } else if (hourlyRow.attempts >= APP_REQUEST_MAX_ATTEMPTS - 1) {
      const windowEnd =
        new Date(hourlyRow.windowStartedAt).getTime() + HOUR_MS;
      if (windowEnd > now) {
        blocking.push({ until: windowEnd, reason: "security_throttle" });
      }
    }
  }

  if (limits.enabled) {
    const cooldownUntil = now - limits.hours * HOUR_MS;
    for (const key of cooldownKeys(identity)) {
      const row = rowsByHash.get(keyedDigest(key));
      if (!row || row.attempts < 1) continue;
      const startedAt = new Date(row.windowStartedAt).getTime();
      const windowEnd = startedAt + limits.hours * HOUR_MS;
      if (startedAt > cooldownUntil && windowEnd > now) {
        blocking.push({ until: windowEnd, reason: "cooldown" });
      }
    }
  }

  if (!blocking.length) {
    return {
      allowed: true,
      retryAfterSeconds: 0,
      retryAt: null,
      reason: null,
    };
  }

  const latest = blocking.reduce((selected, item) =>
    item.until > selected.until ? item : selected,
  );
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((latest.until - now) / 1000)),
    retryAt: new Date(latest.until).toISOString(),
    reason: latest.reason,
  };
}

class AppRequestCooldownRejected extends Error {
  constructor(readonly retryAt: Date) {
    super("App request cooldown is active.");
  }
}

export async function reserveAppRequestCooldown(
  identity: AppRequestLimitIdentity,
  hours: number,
): Promise<AppRequestEligibility> {
  const now = new Date();
  const windowMs = hours * HOUR_MS;
  const cutoff = new Date(now.getTime() - windowMs);

  try {
    await db.transaction(async (tx) => {
      for (const key of cooldownKeys(identity)) {
        const keyHash = keyedDigest(key);
        const [row] = await tx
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
          .returning({
            attempts: rateLimitsTable.attempts,
            windowStartedAt: rateLimitsTable.windowStartedAt,
          });
        if (row && row.attempts > 1) {
          throw new AppRequestCooldownRejected(
            new Date(new Date(row.windowStartedAt).getTime() + windowMs),
          );
        }
      }
    });
    return { allowed: true, retryAfterSeconds: 0, retryAt: null, reason: null };
  } catch (error) {
    if (!(error instanceof AppRequestCooldownRejected)) throw error;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((error.retryAt.getTime() - Date.now()) / 1000),
    );
    return {
      allowed: false,
      retryAfterSeconds,
      retryAt: error.retryAt.toISOString(),
      reason: "cooldown",
    };
  }
}

export async function releaseAppRequestCooldown(
  identity: AppRequestLimitIdentity,
): Promise<void> {
  const hashes = [...new Set(cooldownKeys(identity).map(keyedDigest))];
  await db
    .delete(rateLimitsTable)
    .where(inArray(rateLimitsTable.keyHash, hashes));
}
