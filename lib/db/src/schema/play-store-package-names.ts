import { index, pgTable, timestamp, varchar, integer } from "drizzle-orm/pg-core";
import { appRequestsTable } from "./web2app";

// Automatic profile cleanup leaves an unassigned name reserved. Manual admin
// deletion explicitly releases the reservation; ON DELETE SET NULL is for cleanup.
export const playStorePackageNamesTable = pgTable(
  "web2app_play_store_package_names",
  {
    applicationId: varchar("application_id", { length: 255 }).primaryKey(),
    appRequestId: integer("app_request_id").references(() => appRequestsTable.id, {
      onDelete: "set null",
    }),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("web2app_play_store_package_names_request_idx").on(table.appRequestId)],
);
