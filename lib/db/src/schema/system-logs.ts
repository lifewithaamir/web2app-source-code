import { createInsertSchema } from "drizzle-zod";
import {
  index,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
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
    meta: jsonb("meta")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("system_logs_created_at_id_idx").on(table.createdAt, table.id)],
);

export const insertSystemLogSchema = createInsertSchema(systemLogsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertSystemLog = z.infer<typeof insertSystemLogSchema>;
export type SystemLog = typeof systemLogsTable.$inferSelect;
