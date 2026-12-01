import { and, asc, desc, eq, inArray, isNull, lt } from "drizzle-orm";
import type { Db } from "../../platform/db";
import { document, documentTag, file, tag } from "./documents.tables";

export type DocumentRow = typeof document.$inferSelect;
export type FileRow = typeof file.$inferSelect;
export type PreviewState = Pick<FileRow, "previewStatus" | "pageCount">;

// ---- Documents -------------------------------------------------------------

export function insertDocument(db: Db, row: DocumentRow): void {
  db.insert(document).values(row).run();
}

export function findDocumentRow(db: Db, id: string): DocumentRow | undefined {
  return db.select().from(document).where(eq(document.id, id)).get();
}

/** Newest added first. Ids are UUIDv7, so they sort in the order documents were added. */
export function listDocumentRows(
  db: Db,
  page: { before?: string | undefined; limit: number },
): DocumentRow[] {
  return db
    .select()
    .from(document)
    .where(page.before === undefined ? undefined : lt(document.id, page.before))
    .orderBy(desc(document.id))
    .limit(page.limit)
    .all();
}

// ---- Tags ------------------------------------------------------------------

/** The tag's id, adding the tag first if no tag with the same folded name exists. */
export function upsertTag(db: Db, name: string, nameKey: string): string {
  const inserted = db
    .insert(tag)
    .values({ id: Bun.randomUUIDv7(), name, nameKey })
    .onConflictDoNothing({ target: tag.nameKey })
    .returning({ id: tag.id })
    .get();
  if (inserted) return inserted.id;
  const existing = db.select({ id: tag.id }).from(tag).where(eq(tag.nameKey, nameKey)).get();
  if (!existing) throw new Error(`tag ${nameKey} vanished while being added`);
  return existing.id;
}

export function linkTag(db: Db, documentId: string, tagId: string): void {
  db.insert(documentTag).values({ documentId, tagId }).onConflictDoNothing().run();
}

export function tagsOfDocuments(
  db: Db,
  documentIds: readonly string[],
): { documentId: string; name: string }[] {
  if (documentIds.length === 0) return [];
  return db
    .select({ documentId: documentTag.documentId, name: tag.name })
    .from(documentTag)
    .innerJoin(tag, eq(tag.id, documentTag.tagId))
    .where(inArray(documentTag.documentId, [...documentIds]))
    .all();
}

export function listTagNames(db: Db): string[] {
  return db
    .select({ name: tag.name })
    .from(tag)
    .all()
    .map((row) => row.name);
}

// ---- Files -----------------------------------------------------------------

export function insertFile(db: Db, row: FileRow): void {
  db.insert(file).values(row).run();
}

export function findFileRow(db: Db, id: string): FileRow | undefined {
  return db.select().from(file).where(eq(file.id, id)).get();
}

/** Uploads with these ids that are not part of a document yet and were sent by this member. */
export function findUnattachedFiles(db: Db, ids: readonly string[], uploadedBy: string): FileRow[] {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(file)
    .where(and(inArray(file.id, [...ids]), isNull(file.documentId), eq(file.uploadedBy, uploadedBy)))
    .all();
}

export function attachFile(
  db: Db,
  id: string,
  documentId: string,
  position: number,
  previewStatus: FileRow["previewStatus"],
): void {
  db.update(file).set({ documentId, position, previewStatus }).where(eq(file.id, id)).run();
}

/** Every file of these documents, each document's in order. */
export function filesOfDocuments(db: Db, documentIds: readonly string[]): FileRow[] {
  if (documentIds.length === 0) return [];
  return db
    .select()
    .from(file)
    .where(inArray(file.documentId, [...documentIds]))
    .orderBy(asc(file.documentId), asc(file.position))
    .all();
}

export function setPreviewState(db: Db, id: string, state: PreviewState): void {
  db.update(file).set(state).where(eq(file.id, id)).run();
}

/** Uploads no document claimed, sent before `before`. */
export function unattachedFilesBefore(db: Db, before: Date): FileRow[] {
  return db
    .select()
    .from(file)
    .where(and(isNull(file.documentId), lt(file.createdAt, before)))
    .all();
}

export function deleteFileRow(db: Db, id: string): void {
  db.delete(file).where(eq(file.id, id)).run();
}
