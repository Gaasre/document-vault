import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Document types. The first migration adds the defaults (Invoice, Contract,
 * ID, Payslip, Tax, Medical, Insurance, Other); members add their own.
 */
export const docType = sqliteTable("doc_type", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** The name folded for comparing (see foldName in the contract), so "tax" and "Tax" are one type. */
  nameKey: text("name_key").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
