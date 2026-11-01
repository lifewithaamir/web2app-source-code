import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { siteSettingsTable } from "@workspace/db/schema";
export { isAppDownloadUnlocked } from "./download-policy";

export async function isDownloadFeeRequired(): Promise<boolean> {
  const [settings] = await db
    .select({ downloadFeeRequired: siteSettingsTable.downloadFeeRequired })
    .from(siteSettingsTable)
    .where(eq(siteSettingsTable.id, 1))
    .limit(1);
  return settings?.downloadFeeRequired ?? false;
}
