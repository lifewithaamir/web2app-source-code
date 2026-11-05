import { integer, pgTable, timestamp } from "drizzle-orm/pg-core";

export const githubActionsSettingsTable = pgTable("web2app_github_actions_settings", {
  id: integer("id").primaryKey().default(1),
  includedMinutes: integer("included_minutes").notNull().default(2_000),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type GitHubActionsSettings = typeof githubActionsSettingsTable.$inferSelect;
