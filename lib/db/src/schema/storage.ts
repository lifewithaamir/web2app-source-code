import {
  bigint,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const storageSettingsTable = pgTable("web2app_storage_settings", {
  id: integer("id").primaryKey().default(1),
  limitBytes: bigint("limit_bytes", { mode: "number" })
    .notNull()
    .default(9_500_000_000),
  usedBytes: bigint("used_bytes", { mode: "number" }).notNull().default(0),
  reservedBytes: bigint("reserved_bytes", { mode: "number" }).notNull().default(0),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  lastError: text("last_error"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const databaseSchemaStateTable = pgTable("web2app_schema_state", {
  id: integer("id").primaryKey().default(1),
  fingerprint: varchar("fingerprint", { length: 64 }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
