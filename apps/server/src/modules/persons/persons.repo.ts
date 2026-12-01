import { SQLiteError } from "bun:sqlite";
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

export function findPersonRowByUserId(db: Db, userId: string): PersonRow | undefined {
  return db.select().from(person).where(eq(person.userId, userId)).get();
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

/** Renames a person; false when another person already has the folded name. */
export function renamePersonRow(db: Db, id: string, name: string, nameKey: string): boolean {
  try {
    db.update(person).set({ name, nameKey }).where(eq(person.id, id)).run();
    return true;
  } catch (error) {
    if (error instanceof SQLiteError && error.code === "SQLITE_CONSTRAINT_UNIQUE") return false;
    throw error;
  }
}

export function setPersonUser(db: Db, id: string, userId: string | null) {
  db.update(person).set({ userId }).where(eq(person.id, id)).run();
}

/** Deletes a person; false when documents still belong to them, which the database refuses. */
export function deletePersonRow(db: Db, id: string): boolean {
  try {
    db.delete(person).where(eq(person.id, id)).run();
    return true;
  } catch (error) {
    // SQLite reports a refused ON DELETE RESTRICT as a trigger constraint.
    if (error instanceof SQLiteError && error.code === "SQLITE_CONSTRAINT_TRIGGER") return false;
    throw error;
  }
}
