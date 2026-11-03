import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateAdminAdUnitBody,
  CreateAdminAdUnitResponse,
  DeleteAdminAdUnitParams,
  DeleteAdminAdUnitResponse,
  GetAdminSiteSettingsResponse,
  ListAdminAdUnitsResponse,
  UpdateAdminAdUnitBody,
  UpdateAdminAdUnitParams,
  UpdateAdminAdUnitResponse,
  UpdateAdminSiteSettingsBody,
  UpdateAdminSiteSettingsResponse,
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import { adUnitsTable, siteSettingsTable } from "@workspace/db/schema";
import { requireAdmin } from "../lib/auth";
import {
  formatAdSenseSnippet,
  normalizeYouTubeVideoUrl,
  parseAdSenseSnippet,
} from "../lib/marketing";
import {
  DEFAULT_APP_REQUEST_LIMIT_HOURS,
  MAX_APP_REQUEST_LIMIT_HOURS,
  MIN_APP_REQUEST_LIMIT_HOURS,
} from "../lib/app-request-limit";

const router: IRouter = Router();
const DEFAULT_VIDEO_TITLE = "How to Create & Download Your App";

function settingsResponse(
  row?: typeof siteSettingsTable.$inferSelect,
): {
  demoVideoTitle: string;
  demoVideoUrl: string | null;
  playStoreOfferUsd: number;
  downloadFeeRequired: boolean;
  appRequestLimitEnabled: boolean;
  appRequestLimitHours: number;
  googleTagId: string | null;
} {
  return {
    demoVideoTitle: row?.demoVideoTitle ?? DEFAULT_VIDEO_TITLE,
    demoVideoUrl: row?.demoVideoUrl ?? null,
    playStoreOfferUsd: Number(row?.playStoreOfferUsd ?? 0),
    downloadFeeRequired: row?.downloadFeeRequired ?? false,
    appRequestLimitEnabled: row?.appRequestLimitEnabled ?? true,
    appRequestLimitHours: Math.min(
      MAX_APP_REQUEST_LIMIT_HOURS,
      Math.max(
        MIN_APP_REQUEST_LIMIT_HOURS,
        row?.appRequestLimitHours ?? DEFAULT_APP_REQUEST_LIMIT_HOURS,
      ),
    ),
    googleTagId: row?.googleTagId ?? null,
  };
}

type AdminAdUnitRow = Pick<
  typeof adUnitsTable.$inferSelect,
  | "id"
  | "name"
  | "placement"
  | "clientId"
  | "slotId"
  | "format"
  | "responsive"
  | "isActive"
>;

function adUnitResponse(row: AdminAdUnitRow) {
  return {
    id: row.id,
    name: row.name,
    placement: row.placement,
    codeSnippet: formatAdSenseSnippet(row),
    clientId: row.clientId,
    slotId: row.slotId,
    format: row.format,
    responsive: row.responsive,
    isActive: row.isActive,
  };
}

router.get("/admin/site-settings", requireAdmin, async (_req, res) => {
  const [row] = await db
    .select()
    .from(siteSettingsTable)
    .where(eq(siteSettingsTable.id, 1))
    .limit(1);
  res.json(GetAdminSiteSettingsResponse.parse(settingsResponse(row)));
});

router.put("/admin/site-settings", requireAdmin, async (req, res) => {
  const input = UpdateAdminSiteSettingsBody.parse(req.body);
  let demoVideoUrl: string | null;
  let googleTagId = input.googleTagId?.trim().toUpperCase() ?? null;
  try {
    demoVideoUrl = normalizeYouTubeVideoUrl(input.demoVideoUrl);
    if (googleTagId && !/^(G-[A-Z0-9]{6,16}|GTM-[A-Z0-9]{4,16})$/.test(googleTagId)) {
      throw new Error("Use a valid GA4 measurement ID (G-...) or GTM container ID (GTM-...).");
    }
  } catch (error) {
    res.status(400).json({
      message: error instanceof Error ? error.message : "Settings are invalid.",
    });
    return;
  }

  const [row] = await db
    .insert(siteSettingsTable)
    .values({
      id: 1,
      demoVideoTitle: input.demoVideoTitle.trim(),
      demoVideoUrl,
      playStoreOfferUsd: input.playStoreOfferUsd.toFixed(2),
      downloadFeeRequired: input.downloadFeeRequired,
      appRequestLimitEnabled: input.appRequestLimitEnabled,
      appRequestLimitHours: input.appRequestLimitHours,
      googleTagId,
    })
    .onConflictDoUpdate({
      target: siteSettingsTable.id,
      set: {
        demoVideoTitle: input.demoVideoTitle.trim(),
        demoVideoUrl,
        playStoreOfferUsd: input.playStoreOfferUsd.toFixed(2),
        downloadFeeRequired: input.downloadFeeRequired,
        appRequestLimitEnabled: input.appRequestLimitEnabled,
        appRequestLimitHours: input.appRequestLimitHours,
        googleTagId,
        updatedAt: new Date(),
      },
    })
    .returning();
  res.json(UpdateAdminSiteSettingsResponse.parse(settingsResponse(row)));
});

router.get("/admin/ad-units", requireAdmin, async (_req, res) => {
  const rows = await db
    .select({
      id: adUnitsTable.id,
      name: adUnitsTable.name,
      placement: adUnitsTable.placement,
      clientId: adUnitsTable.clientId,
      slotId: adUnitsTable.slotId,
      format: adUnitsTable.format,
      responsive: adUnitsTable.responsive,
      isActive: adUnitsTable.isActive,
    })
    .from(adUnitsTable)
    .orderBy(desc(adUnitsTable.id));
  res.json(ListAdminAdUnitsResponse.parse(rows.map(adUnitResponse)));
});

router.post("/admin/ad-units", requireAdmin, async (req, res) => {
  const input = CreateAdminAdUnitBody.parse(req.body);
  let parsed;
  try {
    parsed = parseAdSenseSnippet(input.codeSnippet);
  } catch (error) {
    res.status(400).json({
      message: error instanceof Error ? error.message : "The AdSense code is invalid.",
    });
    return;
  }
  const [row] = await db
    .insert(adUnitsTable)
    .values({
      name: input.name.trim(),
      placement: input.placement,
      ...parsed,
      isActive: input.isActive,
    })
    .returning();
  res.status(201).json(CreateAdminAdUnitResponse.parse(adUnitResponse(row)));
});

router.put("/admin/ad-units/:id", requireAdmin, async (req, res) => {
  const { id } = UpdateAdminAdUnitParams.parse(req.params);
  const input = UpdateAdminAdUnitBody.parse(req.body);
  let parsed;
  try {
    parsed = parseAdSenseSnippet(input.codeSnippet);
  } catch (error) {
    res.status(400).json({
      message: error instanceof Error ? error.message : "The AdSense code is invalid.",
    });
    return;
  }
  const [row] = await db
    .update(adUnitsTable)
    .set({
      name: input.name.trim(),
      placement: input.placement,
      ...parsed,
      isActive: input.isActive,
      updatedAt: new Date(),
    })
    .where(eq(adUnitsTable.id, id))
    .returning();
  if (!row) {
    res.status(404).json({ message: "Ad unit not found." });
    return;
  }
  res.json(UpdateAdminAdUnitResponse.parse(adUnitResponse(row)));
});

router.delete("/admin/ad-units/:id", requireAdmin, async (req, res) => {
  const { id } = DeleteAdminAdUnitParams.parse(req.params);
  const [row] = await db
    .delete(adUnitsTable)
    .where(eq(adUnitsTable.id, id))
    .returning({ id: adUnitsTable.id });
  if (!row) {
    res.status(404).json({ message: "Ad unit not found." });
    return;
  }
  res.json(DeleteAdminAdUnitResponse.parse({ success: true }));
});

export default router;
