import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Who or what documents are about: an adult, a child, the car, the flat. */
export const person = sqliteTable("person", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** The name folded for comparing (see platform/text.ts), so "max" and "Max" are one person. */
  nameKey: text("name_key").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
