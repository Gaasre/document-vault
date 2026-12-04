import { eq } from "drizzle-orm";
import type { Db } from "../../platform/db";
import { apiKey } from "./stats.tables";

const ONLY_KEY = 1;

export function findApiKeySeed(db: Db): string | undefined {
  return db.select({ seed: apiKey.seed }).from(apiKey).where(eq(apiKey.id, ONLY_KEY)).get()?.seed;
}

/** Puts a new seed in place of the one before, if any. */
export function saveApiKeySeed(db: Db, seed: string): void {
  const createdAt = new Date();
  db.insert(apiKey)
    .values({ id: ONLY_KEY, seed, createdAt })
    .onConflictDoUpdate({ target: apiKey.id, set: { seed, createdAt } })
    .run();
}
