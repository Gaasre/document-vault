import { asc, count, eq } from "drizzle-orm";
import type { Db } from "../../platform/db";
import { user } from "./accounts.tables";

export type UserRow = typeof user.$inferSelect;

export function countUsers(db: Db): number {
  return db.select({ value: count() }).from(user).get()?.value ?? 0;
}

/** Every account, oldest first, so the admin comes first. */
export function listUsers(db: Db): UserRow[] {
  return db.select().from(user).orderBy(asc(user.createdAt), asc(user.id)).all();
}

export function findUserById(db: Db, id: string): UserRow | undefined {
  return db.select().from(user).where(eq(user.id, id)).get();
}

export function findUserByEmail(db: Db, email: string): UserRow | undefined {
  return db.select().from(user).where(eq(user.email, email)).get();
}
