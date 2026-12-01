import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Better Auth's tables, in the shape its Drizzle adapter expects, with snake_case
 * columns and times stored as UTC milliseconds like the rest of the vault.
 * Better Auth reads and writes them; this module queries them for its own use cases.
 */

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

/** How a person signs in; each one belongs to one person (see persons.tables.ts). The admin plugin adds the role and ban fields. */
export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    image: text("image"),
    /** "admin" for the one admin, "user" (Better Auth's name for a member) for everyone else. */
    role: text("role"),
    banned: integer("banned", { mode: "boolean" }).default(false),
    banReason: text("ban_reason"),
    banExpires: time("ban_expires"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  // There is exactly one admin: the database refuses a second one, even when two
  // first-run setups race each other.
  (table) => [uniqueIndex("user_one_admin").on(table.role).where(sql`role = 'admin'`)],
);

/** A signed-in browser. Deleting an account deletes its sessions with it. */
export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: time("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    impersonatedBy: text("impersonated_by"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

/** How an account signs in. The vault has only email and password, stored as a hash. */
export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text("scope"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

/**
 * Short-lived tokens. The vault sends no email, so nothing writes here today,
 * but Better Auth checks at start that the table exists.
 */
export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: time("expires_at").notNull(),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);
