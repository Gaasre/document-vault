import { eq, inArray } from "drizzle-orm";
import type { Db } from "../../platform/db";
import { person } from "./persons.tables";

export type PersonRow = typeof person.$inferSelect;

export function listPersonRows(db: Db): PersonRow[] {
  return db.select().from(person).all();
}

export function findPersonRow(db: Db, id: string): PersonRow | undefined {
  return db.select().from(person).where(eq(person.id, id)).get();
}

export function findPersonRows(db: Db, ids: readonly string[]): PersonRow[] {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(person)
    .where(inArray(person.id, [...ids]))
    .all();
}

/** Inserts a person, or returns undefined when one with the same folded name exists. */
export function insertPerson(db: Db, row: PersonRow): PersonRow | undefined {
  return db.insert(person).values(row).onConflictDoNothing({ target: person.nameKey }).returning().get();
}
