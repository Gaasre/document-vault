import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The API key a dashboard reads the stats with, one row at most. The key
 * itself is not stored: it is worked out from this seed and the vault's
 * secret (see stats.service.ts), so a copy of the database alone does not
 * give it away. A new seed makes a new key.
 */
export const apiKey = sqliteTable("api_key", {
  /** Always 1: the vault has one key. */
  id: integer("id").primaryKey(),
  seed: text("seed").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
