import { gte, min, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  publicDailyMetricsTable,
  visitorAnalyticsTable,
} from "@workspace/db/schema";

export type PublicMetric =
  | "appRequests"
  | "successfulBuilds"
  | "apkDownloads"
  | "playStoreZipDownloads";

const WINDOW_DAYS = 30;

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function windowStart(now: Date): Date {
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  start.setUTCDate(start.getUTCDate() - (WINDOW_DAYS - 1));
  return start;
}

export async function incrementPublicMetric(metric: PublicMetric): Promise<void> {
  const day = utcDay(new Date());
  const increments = {
    appRequests: metric === "appRequests" ? 1 : 0,
    successfulBuilds: metric === "successfulBuilds" ? 1 : 0,
    apkDownloads: metric === "apkDownloads" ? 1 : 0,
    playStoreZipDownloads: metric === "playStoreZipDownloads" ? 1 : 0,
  };

  await db
    .insert(publicDailyMetricsTable)
    .values({ day, ...increments })
    .onConflictDoUpdate({
      target: publicDailyMetricsTable.day,
      set: {
        appRequests: sql`${publicDailyMetricsTable.appRequests} + ${increments.appRequests}`,
        successfulBuilds: sql`${publicDailyMetricsTable.successfulBuilds} + ${increments.successfulBuilds}`,
        apkDownloads: sql`${publicDailyMetricsTable.apkDownloads} + ${increments.apkDownloads}`,
        playStoreZipDownloads: sql`${publicDailyMetricsTable.playStoreZipDownloads} + ${increments.playStoreZipDownloads}`,
      },
    });
}

export async function getPublicImpactStats() {
  const now = new Date();
  const startDate = windowStart(now);
  const today = utcDay(now);

  // This also records the start of public metric tracking without keeping
  // per-request or per-customer data.
  await db
    .insert(publicDailyMetricsTable)
    .values({
      day: today,
      appRequests: 0,
      successfulBuilds: 0,
      apkDownloads: 0,
      playStoreZipDownloads: 0,
    })
    .onConflictDoNothing();

  const [firstTrackedDay] = await db
    .select({ day: min(publicDailyMetricsTable.day) })
    .from(publicDailyMetricsTable);
  const trackingSince = utcDay(new Date(firstTrackedDay?.day ?? today));
  const trackedStartDate = new Date(`${trackingSince}T00:00:00.000Z`);
  const effectiveStartDate =
    trackedStartDate > startDate ? trackedStartDate : startDate;
  const effectiveStartDay = utcDay(effectiveStartDate);

  const [visitors, totals] = await Promise.all([
    db
      .select({
        value: sql<number>`count(distinct ${visitorAnalyticsTable.ipHash})`,
      })
      .from(visitorAnalyticsTable)
      .where(gte(visitorAnalyticsTable.visitedAt, effectiveStartDate)),
    db
      .select({
        appRequests: sql<number>`coalesce(sum(${publicDailyMetricsTable.appRequests}), 0)`,
        successfulBuilds: sql<number>`coalesce(sum(${publicDailyMetricsTable.successfulBuilds}), 0)`,
        apkDownloads: sql<number>`coalesce(sum(${publicDailyMetricsTable.apkDownloads}), 0)`,
        playStoreZipDownloads: sql<number>`coalesce(sum(${publicDailyMetricsTable.playStoreZipDownloads}), 0)`,
      })
      .from(publicDailyMetricsTable)
      .where(gte(publicDailyMetricsTable.day, effectiveStartDay)),
  ]);

  return {
    visitors: Number(visitors[0]?.value ?? 0),
    appRequests: Number(totals[0]?.appRequests ?? 0),
    successfulBuilds: Number(totals[0]?.successfulBuilds ?? 0),
    apkDownloads: Number(totals[0]?.apkDownloads ?? 0),
    playStoreZipDownloads: Number(totals[0]?.playStoreZipDownloads ?? 0),
    windowDays: WINDOW_DAYS,
    trackingSince,
  };
}
