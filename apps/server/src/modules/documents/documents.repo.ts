import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  notInArray,
  type SQL,
  sql,
} from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { Db } from "../../platform/db";
import { document, documentPerson, documentTag, file, fileText, tag } from "./documents.tables";

export type DocumentRow = typeof document.$inferSelect;
export type FileRow = typeof file.$inferSelect;
export type PreviewState = Pick<FileRow, "previewStatus" | "pageCount">;
export type TextStatus = FileRow["textStatus"];

// ---- Documents -------------------------------------------------------------

export function insertDocument(db: Db, row: DocumentRow): void {
  db.insert(document).values(row).run();
}

export function findDocumentRow(db: Db, id: string): DocumentRow | undefined {
  return db.select().from(document).where(eq(document.id, id)).get();
}

export function allDocumentRows(db: Db): DocumentRow[] {
  return db.select().from(document).all();
}

/** The documents of one person, among others they may belong to, or of one type. */
export function documentRowsWith(db: Db, by: { personId: string } | { typeId: string }): DocumentRow[] {
  const where = "personId" in by ? belongsTo(db, by.personId) : eq(document.typeId, by.typeId);
  return db.select().from(document).where(where).all();
}

/** Saves a document's details over the ones it had. */
export function updateDocumentRow(db: Db, row: DocumentRow): void {
  db.update(document).set(row).where(eq(document.id, row.id)).run();
}

/** Deletes a document; its files, their text and its tag links go with it. */
export function deleteDocumentRow(db: Db, id: string): void {
  db.delete(document).where(eq(document.id, id)).run();
}

export function countDocuments(db: Db): number {
  return db.select({ count: count() }).from(document).get()?.count ?? 0;
}

/** The newest documents, newest first (ids are UUIDv7, so they sort in the order documents were added). */
export function newestDocumentRows(db: Db, limit: number): Pick<DocumentRow, "id" | "title" | "createdAt">[] {
  return db
    .select({ id: document.id, title: document.title, createdAt: document.createdAt })
    .from(document)
    .orderBy(desc(document.id))
    .limit(limit)
    .all();
}

/** When each document added since `since` was added. */
export function addedSince(db: Db, since: Date): Date[] {
  return db
    .select({ createdAt: document.createdAt })
    .from(document)
    .where(gte(document.createdAt, since))
    .all()
    .map((row) => row.createdAt);
}

// ---- Persons ---------------------------------------------------------------

/** Makes these persons, and only them, the ones the document belongs to. */
export function setDocumentPersons(db: Db, documentId: string, personIds: readonly string[]): void {
  db.delete(documentPerson).where(eq(documentPerson.documentId, documentId)).run();
  db.insert(documentPerson)
    .values(personIds.map((personId) => ({ documentId, personId })))
    .run();
}

export function personsOfDocuments(
  db: Db,
  documentIds: readonly string[],
): { documentId: string; personId: string }[] {
  if (documentIds.length === 0) return [];
  return db
    .select()
    .from(documentPerson)
    .where(inArray(documentPerson.documentId, [...documentIds]))
    .all();
}

/** The condition that a document belongs to this person, alone or with others. */
function belongsTo(db: Db, personId: string): SQL {
  return inArray(
    document.id,
    db
      .select({ id: documentPerson.documentId })
      .from(documentPerson)
      .where(eq(documentPerson.personId, personId)),
  );
}

// ---- Library ---------------------------------------------------------------

/**
 * The FTS5 search index, one entry per document, its fields normalized
 * (ADR 11). Migration 0002 creates it by hand, as drizzle-kit cannot write
 * virtual tables, so it is declared here and not in documents.tables.ts.
 */
const documentSearch = sqliteTable("document_search", {
  documentId: text("document_id").notNull(),
  title: text("title").notNull(),
  tags: text("tags").notNull(),
  person: text("person").notNull(),
  type: text("type").notNull(),
  body: text("body").notNull(),
});

export type SearchEntry = typeof documentSearch.$inferInsert;

/** BM25 with the columns weighted: a title match counts most, tags next, the text inside files least. */
const bestMatchFirst = sql`bm25(${documentSearch}, 0, 10, 6, 3, 3, 1)`;

/** What narrows the library, as the database sees it. */
export interface LibraryFilter {
  /** An FTS5 query the document's search entry must match. */
  match?: string | undefined;
  personId?: string | undefined;
  typeId?: string | undefined;
  /** A tag's folded name. */
  tagKey?: string | undefined;
  year?: number | undefined;
}

type FilterKind = "person" | "type" | "tag" | "year";

/** The filter's person, type, year and tag as SQL conditions, leaving out the `except` kind. */
function filterConditions(db: Db, filter: LibraryFilter, except?: FilterKind): (SQL | undefined)[] {
  const on = (kind: FilterKind, value: unknown) => value !== undefined && kind !== except;
  return [
    on("person", filter.personId) ? belongsTo(db, filter.personId ?? "") : undefined,
    on("type", filter.typeId) ? eq(document.typeId, filter.typeId ?? "") : undefined,
    on("year", filter.year) ? like(document.date, `${filter.year}-%`) : undefined,
    on("tag", filter.tagKey)
      ? inArray(
          document.id,
          db
            .select({ id: documentTag.documentId })
            .from(documentTag)
            .innerJoin(tag, eq(tag.id, documentTag.tagId))
            .where(eq(tag.nameKey, filter.tagKey ?? "")),
        )
      : undefined,
  ];
}

const matches = (query: string) => sql`${documentSearch} MATCH ${query}`;

/**
 * The documents that pass the filter: best match first when it matches
 * words, else newest added first (ids are UUIDv7, so they sort in the order
 * documents were added).
 */
export function findDocumentRows(
  db: Db,
  filter: LibraryFilter,
  page: { before?: string | undefined; offset: number; limit: number },
): DocumentRow[] {
  const where = and(
    ...filterConditions(db, filter),
    page.before === undefined ? undefined : lt(document.id, page.before),
  );
  if (filter.match === undefined) {
    return db.select().from(document).where(where).orderBy(desc(document.id)).limit(page.limit).all();
  }
  return db
    .select(getTableColumns(document))
    .from(document)
    .innerJoin(documentSearch, eq(documentSearch.documentId, document.id))
    .where(and(matches(filter.match), where))
    .orderBy(bestMatchFirst, desc(document.id))
    .limit(page.limit)
    .offset(page.offset)
    .all();
}

/**
 * How many documents each person, type, tag and year would leave, the other
 * filters applied, and how many there are whoever they belong to.
 */
export function countDocumentsBy(db: Db, filter: LibraryFilter) {
  const passing = (except: FilterKind) =>
    and(
      filter.match === undefined
        ? undefined
        : inArray(
            document.id,
            db.select({ id: documentSearch.documentId }).from(documentSearch).where(matches(filter.match)),
          ),
      ...filterConditions(db, filter, except),
    );
  const countBy = (except: FilterKind, key: SQL<string | null>) =>
    db
      .select({ key, count: count() })
      .from(document)
      .where(and(passing(except), sql`${key} IS NOT NULL`))
      .groupBy(key)
      .all() as { key: string; count: number }[];

  const passingIds = (except: FilterKind) =>
    db.select({ id: document.id }).from(document).where(passing(except));

  return {
    total: db.select({ count: count() }).from(document).where(passing("person")).get()?.count ?? 0,
    persons: db
      .select({ key: documentPerson.personId, count: count() })
      .from(documentPerson)
      .where(inArray(documentPerson.documentId, passingIds("person")))
      .groupBy(documentPerson.personId)
      .all(),
    types: countBy("type", sql`${document.typeId}`),
    years: countBy("year", sql`substr(${document.date}, 1, 4)`),
    tags: db
      .select({ key: tag.name, count: count() })
      .from(documentTag)
      .innerJoin(tag, eq(tag.id, documentTag.tagId))
      .where(inArray(documentTag.documentId, passingIds("tag")))
      .groupBy(tag.id)
      .all(),
  };
}

/** Puts the document's entry in the search index, replacing the one it had. */
export function writeSearchEntry(db: Db, entry: SearchEntry): void {
  db.delete(documentSearch).where(eq(documentSearch.documentId, entry.documentId)).run();
  db.insert(documentSearch).values(entry).run();
}

export function deleteSearchEntry(db: Db, documentId: string): void {
  db.delete(documentSearch).where(eq(documentSearch.documentId, documentId)).run();
}

export function clearSearchIndex(db: Db): void {
  db.delete(documentSearch).run();
}

export function countSearchEntries(db: Db): number {
  return db.select({ count: count() }).from(documentSearch).get()?.count ?? 0;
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

export function unlinkTags(db: Db, documentId: string): void {
  db.delete(documentTag).where(eq(documentTag.documentId, documentId)).run();
}

/** Deletes the tags no document has any more, so they are no longer suggested. */
export function deleteUnusedTags(db: Db): void {
  db.delete(tag)
    .where(notInArray(tag.id, db.select({ id: documentTag.tagId }).from(documentTag)))
    .run();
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

export function countTags(db: Db): number {
  return db.select({ count: count() }).from(tag).get()?.count ?? 0;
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
  attached: Pick<FileRow, "documentId" | "position" | "previewStatus" | "textStatus">,
): void {
  db.update(file).set(attached).where(eq(file.id, id)).run();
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

/** Puts files in this order, the first at position 0. */
export function setFilePositions(db: Db, ids: readonly string[]): void {
  ids.forEach((id, position) => {
    db.update(file).set({ position }).where(eq(file.id, id)).run();
  });
}

/** Records a file's preview; false when the file is gone. */
export function setPreviewState(db: Db, id: string, state: PreviewState): boolean {
  return db.update(file).set(state).where(eq(file.id, id)).returning({ id: file.id }).get() !== undefined;
}

export function setTextStatus(db: Db, id: string, textStatus: TextStatus): void {
  db.update(file).set({ textStatus }).where(eq(file.id, id)).run();
}

export function saveFileText(db: Db, fileId: string, text: string): void {
  db.insert(fileText)
    .values({ fileId, text })
    .onConflictDoUpdate({ target: fileText.fileId, set: { text } })
    .run();
}

/** The text read from the files of these documents, each document's files in order. */
export function fileTextsOfDocuments(
  db: Db,
  documentIds: readonly string[],
): { documentId: string; text: string }[] {
  if (documentIds.length === 0) return [];
  return db
    .select({ documentId: file.documentId, text: fileText.text })
    .from(fileText)
    .innerJoin(file, eq(file.id, fileText.fileId))
    .where(inArray(file.documentId, [...documentIds]))
    .orderBy(asc(file.documentId), asc(file.position))
    .all()
    .flatMap((row) => (row.documentId === null ? [] : [{ documentId: row.documentId, text: row.text }]));
}

/** Uploads no document claimed, sent before `before`. */
export function unattachedFilesBefore(db: Db, before: Date): FileRow[] {
  return db
    .select()
    .from(file)
    .where(and(isNull(file.documentId), lt(file.createdAt, before)))
    .all();
}

/**
 * The size of every saved document's files, and how many documents still have
 * a file whose previews or text are being made, in one pass over the files.
 */
export function savedFileTotals(db: Db): { bytes: number; processingDocuments: number } {
  const pending = sql`${file.previewStatus} = 'pending' OR ${file.textStatus} = 'pending'`;
  const row = db
    .select({
      bytes: sql<number>`coalesce(sum(${file.size}), 0)`,
      processingDocuments: sql<number>`count(DISTINCT CASE WHEN ${pending} THEN ${file.documentId} END)`,
    })
    .from(file)
    .where(isNotNull(file.documentId))
    .get();
  return { bytes: row?.bytes ?? 0, processingDocuments: row?.processingDocuments ?? 0 };
}

export function deleteFileRow(db: Db, id: string): void {
  db.delete(file).where(eq(file.id, id)).run();
}
