import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "../accounts/accounts.tables";

/** Who or what documents belong to: an adult, a child, the car, the flat. */
export const person = sqliteTable("person", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** The name folded for comparing (see foldName in the contract), so "max" and "Max" are one person. */
  nameKey: text("name_key").notNull().unique(),
  /**
   * The account this person signs in with, if they can. Each account belongs to
   * exactly one person; removing the account keeps the person.
   */
  userId: text("user_id")
    .unique()
    .references(() => user.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
