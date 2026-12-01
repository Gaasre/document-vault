import { SQLiteError } from "bun:sqlite";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "../../platform/db";
import { docType } from "./doc-types.tables";

export type DocTypeRow = typeof docType.$inferSelect;

export function listDocTypeRows(db: Db): DocTypeRow[] {
  return db.select().from(docType).all();
}

export function findDocTypeRow(db: Db, id: string): DocTypeRow | undefined {
  return db.select().from(docType).where(eq(docType.id, id)).get();
}

export function findDocTypeRows(db: Db, ids: readonly string[]): DocTypeRow[] {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(docType)
    .where(inArray(docType.id, [...ids]))
    .all();
}

/** Inserts a type, or returns undefined when one with the same folded name exists. */
export function insertDocType(db: Db, row: DocTypeRow): DocTypeRow | undefined {
  return db.insert(docType).values(row).onConflictDoNothing({ target: docType.nameKey }).returning().get();
}

/** Renames a type and returns it; undefined when another type already has the folded name. */
export function renameDocTypeRow(db: Db, id: string, name: string, nameKey: string): DocTypeRow | undefined {
  try {
    return db.update(docType).set({ name, nameKey }).where(eq(docType.id, id)).returning().get();
  } catch (error) {
    if (error instanceof SQLiteError && error.code === "SQLITE_CONSTRAINT_UNIQUE") return undefined;
    throw error;
  }
}

/** Deletes a type; false when documents still have it, which the database refuses. */
export function deleteDocTypeRow(db: Db, id: string): boolean {
  try {
    db.delete(docType).where(eq(docType.id, id)).run();
    return true;
  } catch (error) {
    // SQLite reports a refused ON DELETE RESTRICT as a trigger constraint.
    if (error instanceof SQLiteError && error.code === "SQLITE_CONSTRAINT_TRIGGER") return false;
    throw error;
  }
}
