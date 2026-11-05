import { eq } from "drizzle-orm";
import { db, githubActionsSettingsTable } from "@workspace/db";

export const DEFAULT_GITHUB_ACTIONS_INCLUDED_MINUTES = 2_000;

export async function getGitHubActionsIncludedMinutes(): Promise<number> {
  const [created] = await db
    .insert(githubActionsSettingsTable)
    .values({ id: 1 })
    .onConflictDoNothing({ target: githubActionsSettingsTable.id })
    .returning({ includedMinutes: githubActionsSettingsTable.includedMinutes });
  if (created) return created.includedMinutes;

  const [settings] = await db
    .select({ includedMinutes: githubActionsSettingsTable.includedMinutes })
    .from(githubActionsSettingsTable)
    .where(eq(githubActionsSettingsTable.id, 1))
    .limit(1);

  if (!settings) {
    throw new Error("GitHub Actions allowance settings could not be initialized.");
  }

  return settings.includedMinutes;
}

export async function saveGitHubActionsIncludedMinutes(
  includedMinutes: number,
): Promise<void> {
  await db
    .insert(githubActionsSettingsTable)
    .values({ id: 1, includedMinutes })
    .onConflictDoUpdate({
      target: githubActionsSettingsTable.id,
      set: { includedMinutes, updatedAt: new Date() },
    });
}
