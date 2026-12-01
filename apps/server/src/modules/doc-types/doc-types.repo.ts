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
