import { createInsertSchema } from "drizzle-zod";
import {
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const systemLogsTable = pgTable(
  "system_logs",
  {
    id: serial("id").primaryKey(),
    level: varchar("level", { length: 16 }).notNull(),
    message: text("message").notNull(),
    stack: text("stack"),
    fingerprint: text("fingerprint"),
    occurrenceCount: integer("occurrence_count").notNull().default(1),
    meta: jsonb("meta")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("system_logs_created_at_id_idx").on(table.createdAt, table.id),
    index("system_logs_last_seen_at_id_idx").on(table.lastSeenAt, table.id),
    uniqueIndex("system_logs_fingerprint_unique_idx").on(table.fingerprint),
  ],
);

export const insertSystemLogSchema = createInsertSchema(systemLogsTable).omit({
  id: true,
  createdAt: true,
  lastSeenAt: true,
});

export type InsertSystemLog = z.infer<typeof insertSystemLogSchema>;
export type SystemLog = typeof systemLogsTable.$inferSelect;
