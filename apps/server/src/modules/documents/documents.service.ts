import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  type Document,
  type DocumentFacets,
  type DocumentFile,
  type DocumentFilter,
  type DocumentSummary,
  foldName,
  type NewDocument,
  type UploadedFile,
} from "@document-vault/contract";
import { type Db, inTransaction } from "../../platform/db";
import type { Storage } from "../../platform/storage";
import { docTypesById, findDocType } from "../doc-types/doc-types.service";
import type { JobQueue } from "../jobs/jobs.service";
import { findPerson, listPersons, personsById } from "../persons/persons.service";
import {
  allDocumentRows,
  attachFile,
  clearSearchIndex,
  countDocuments,
  countDocumentsBy,
  countSearchEntries,
  type DocumentRow,
  deleteFileRow,
  documentRowsOfPerson,
  type FileRow,
  filesOfDocuments,
  fileTextsOfDocuments,
  findDocumentRow,
  findDocumentRows,
  findFileRow,
  findUnattachedFiles,
  insertDocument,
  insertFile,
  type LibraryFilter,
  linkTag,
  listTagNames,
  saveFileText,
  setPreviewState,
  setTextStatus,
  tagsOfDocuments,
  unattachedFilesBefore,
  upsertTag,
  writeSearchEntry,
} from "./documents.repo";
import { detectMediaType, isPreviewable, type PreviewableMediaType, SNIFF_BYTES } from "./media-types";
import { matchExpression, normalizeText, searchTerms, snippetOf } from "./search-text";

/**
 * Documents use cases. Adding a document takes two steps: each file is
 * uploaded on its own and kept unattached, then one call saves the document
 * with its details and claims the uploads in order. Uploads no document
 * claims are removed after a day. Previews are made and the text inside files
 * is read in the background.
 *
 * Every document has an entry in the search index (ADR 11), rewritten whenever
 * its details, its person's name or the text of its files change, so its
 * details are found at once and its files' text once it has been read.
 */

export interface DocumentsDeps {
  db: Db;
  storage: Storage;
  jobs: JobQueue;
  /** The largest file accepted, in bytes. */
  maxUploadBytes: number;
}

/** How long an upload waits for a document to claim it. */
export const UNATTACHED_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_PAGE_SIZE = 48;

export class UploadRefused extends Error {
  constructor(readonly reason: "too-large" | "empty" | "no-name") {
    super(reason);
    this.name = "UploadRefused";
  }
}

export class DocumentError extends Error {
  constructor(readonly reason: "person-not-found" | "type-not-found" | "files-not-found") {
    super(reason);
    this.name = "DocumentError";
  }
}

export interface IncomingUpload {
  /** The name the member's device gave the file. */
  name: string;
  body: AsyncIterable<Uint8Array> | null;
  /** The size the request announced, if it did, to refuse a file that is too large before reading it. */
  declaredSize: number | undefined;
  memberId: string;
}

/**
 * Streams an upload to disk while hashing and measuring it, so memory stays
 * flat whatever the size. The file lands in originals/ only once complete;
 * a refused or broken upload leaves nothing behind.
 */
export async function receiveUpload(deps: DocumentsDeps, upload: IncomingUpload): Promise<UploadedFile> {
  const name = cleanFileName(upload.name);
  if (!name) throw new UploadRefused("no-name");
  if (upload.declaredSize !== undefined && upload.declaredSize > deps.maxUploadBytes) {
    throw new UploadRefused("too-large");
  }

  const id = Bun.randomUUIDv7();
  const stagingPath = deps.storage.stagingPath(id);
  await mkdir(dirname(stagingPath), { recursive: true });

  const hasher = new Bun.CryptoHasher("sha256");
  const head = new Uint8Array(SNIFF_BYTES);
  let headLength = 0;
  let size = 0;
  const handle = await open(stagingPath, "wx");
  try {
    for await (const chunk of upload.body ?? []) {
      size += chunk.byteLength;
      if (size > deps.maxUploadBytes) throw new UploadRefused("too-large");
      if (headLength < SNIFF_BYTES) {
        const part = chunk.subarray(0, SNIFF_BYTES - headLength);
        head.set(part, headLength);
        headLength += part.byteLength;
      }
      hasher.update(chunk);
      await writeAll(handle, chunk);
    }
    if (size === 0) throw new UploadRefused("empty");
    // The original is the one thing the vault cannot rebuild: make sure it is on disk.
    await handle.datasync();
  } catch (error) {
    await handle.close();
    await rm(stagingPath, { force: true });
    throw error;
  }
  await handle.close();

  const mediaType = detectMediaType(head.subarray(0, headLength), name);
  const originalPath = deps.storage.originalPath(id);
  await mkdir(dirname(originalPath), { recursive: true });
  await rename(stagingPath, originalPath);
  try {
    insertFile(deps.db, {
      id,
      documentId: null,
      position: 0,
      name,
      size,
      mediaType,
      sha256: hasher.digest("hex"),
      previewStatus: "none",
      pageCount: 0,
      textStatus: "none",
      uploadedBy: upload.memberId,
      createdAt: new Date(),
    });
  } catch (error) {
    await rm(originalPath, { force: true });
    throw error;
  }
  return { id, name, size, mediaType };
}

/**
 * Saves a document and claims its uploads, in order, all in one transaction.
 * Only the member who uploaded a file can claim it. PDFs and photos get a job
 * that makes their previews and one that reads their text.
 */
export function createDocument(deps: DocumentsDeps, memberId: string, input: NewDocument): Document {
  const id = Bun.randomUUIDv7();

  inTransaction(deps.db, () => {
    if (!findPerson(deps, input.personId)) throw new DocumentError("person-not-found");
    if (!findDocType(deps, input.typeId)) throw new DocumentError("type-not-found");
    const uploads = new Map(
      findUnattachedFiles(deps.db, input.fileIds, memberId).map((row) => [row.id, row]),
    );
    if (uploads.size !== input.fileIds.length) throw new DocumentError("files-not-found");

    const now = new Date();
    const row: DocumentRow = {
      id,
      title: input.title,
      personId: input.personId,
      typeId: input.typeId,
      date: input.date,
      addedBy: memberId,
      createdAt: now,
      updatedAt: now,
    };
    insertDocument(deps.db, row);
    for (const tag of input.tags) linkTag(deps.db, id, upsertTag(deps.db, tag, foldName(tag)));
    input.fileIds.forEach((fileId, position) => {
      const processed = isPreviewable(uploads.get(fileId)?.mediaType ?? "");
      const status = processed ? "pending" : "none";
      attachFile(deps.db, fileId, { documentId: id, position, previewStatus: status, textStatus: status });
      if (processed) {
        deps.jobs.enqueue("preview", fileId);
        deps.jobs.enqueue("text", fileId);
      }
    });
    indexDocument(deps, row);
  });

  const created = getDocument(deps, id);
  if (!created) throw new Error(`document ${id} is missing right after it was saved`);
  return created;
}

export function getDocument(deps: DocumentsDeps, id: string): Document | undefined {
  const row = findDocumentRow(deps.db, id);
  if (!row) return undefined;
  const [described] = describe(deps, [row]);
  if (!described) return undefined;
  const addedBy = row.addedBy === null ? undefined : findPerson(deps, row.addedBy)?.name;
  return { ...described.fields, files: described.files, addedBy: addedBy ?? null };
}

export interface LibraryQuery extends DocumentFilter {
  cursor?: string | undefined;
  limit?: number | undefined;
}

/**
 * The library, a page at a time: best match first when searching for words,
 * newest added first otherwise. A document found by the text inside its files
 * comes with a snippet of where.
 */
export function listDocuments(
  deps: DocumentsDeps,
  query: LibraryQuery = {},
): { items: DocumentSummary[]; nextCursor: string | null } {
  const limit = query.limit ?? DEFAULT_PAGE_SIZE;
  const { filter, terms } = libraryFilter(query);
  const searching = terms.length > 0;
  // Results by rank page by position. The newest-first list pages after the
  // last id, which stays right while documents are being added.
  const offset = searching ? Math.max(0, Number.parseInt(query.cursor ?? "0", 10) || 0) : 0;
  const before = searching ? undefined : query.cursor;
  // One more than asked for tells whether another page follows.
  const rows = findDocumentRows(deps.db, filter, { before, offset, limit: limit + 1 });
  const page = rows.slice(0, limit);
  const ids = page.map((row) => row.id);
  const texts = searching ? documentTexts(deps.db, ids) : new Map<string, string>();

  const items = describe(deps, page).flatMap(({ fields, files }) => {
    const [cover] = files;
    if (!cover) return [];
    const text = texts.get(fields.id);
    return [
      {
        ...fields,
        cover,
        fileCount: files.length,
        readingText: files.some((file) => file.text === "pending"),
        snippet: text === undefined ? null : snippetOf(text, terms),
      },
    ];
  });
  const more = rows.length > limit;
  const nextCursor = searching ? String(offset + limit) : (page.at(-1)?.id ?? null);
  return { items, nextCursor: more ? nextCursor : null };
}

/**
 * How many documents each person, type, tag and year would leave under the
 * same search and filters, each counted as if its own filter were off.
 */
export function documentFacets(deps: DocumentsDeps, query: DocumentFilter = {}): DocumentFacets {
  const counts = countDocumentsBy(deps.db, libraryFilter(query).filter);
  const countOf = (rows: { key: string; count: number }[]) =>
    new Map(rows.map((row) => [row.key, row.count]));
  const mostUsedFirst = (a: { name: string; count: number }, b: { name: string; count: number }) =>
    b.count - a.count || byName(a.name, b.name);

  const personCounts = countOf(counts.persons);
  const typeCounts = countOf(counts.types);
  const types = docTypesById(deps, [...typeCounts.keys()]);
  return {
    persons: listPersons(deps).map((person) => ({ ...person, count: personCounts.get(person.id) ?? 0 })),
    types: [...types.values()]
      .map((type) => ({ ...type, count: typeCounts.get(type.id) ?? 0 }))
      .sort(mostUsedFirst),
    tags: counts.tags.map((row) => ({ name: row.key, count: row.count })).sort(mostUsedFirst),
    years: counts.years
      .map((row) => ({ year: Number(row.key), count: row.count }))
      .sort((a, b) => b.year - a.year),
  };
}

/** Every tag in use, by name, to suggest while typing. */
export function listTags(deps: DocumentsDeps): string[] {
  return listTagNames(deps.db).sort(byName);
}

/** A file that belongs to a document, for downloading it or its previews. Uploads not yet saved are not served. */
export function findSavedFile(deps: DocumentsDeps, id: string): FileRow | undefined {
  const row = findFileRow(deps.db, id);
  return row?.documentId ? row : undefined;
}

/**
 * What the preview and text jobs need: a saved file in a format the vault
 * previews and reads, and where its bytes are.
 */
export function findFileToProcess(
  deps: DocumentsDeps,
  id: string,
): { id: string; mediaType: PreviewableMediaType; path: string } | undefined {
  const row = findSavedFile(deps, id);
  if (!row || !isPreviewable(row.mediaType)) return undefined;
  return { id: row.id, mediaType: row.mediaType, path: deps.storage.originalPath(row.id) };
}

export function recordPreview(
  deps: DocumentsDeps,
  fileId: string,
  result: { status: "ready"; pages: number } | { status: "failed" },
): void {
  setPreviewState(deps.db, fileId, {
    previewStatus: result.status,
    pageCount: result.status === "ready" ? result.pages : 0,
  });
}

/** Keeps the text read from a file, or that reading it failed, and puts it in the search index. */
export function recordText(
  deps: DocumentsDeps,
  fileId: string,
  result: { status: "ready"; text: string } | { status: "failed" },
): void {
  inTransaction(deps.db, () => {
    const file = findFileRow(deps.db, fileId);
    const document = file?.documentId ? findDocumentRow(deps.db, file.documentId) : undefined;
    if (!document) return;
    if (result.status === "ready") saveFileText(deps.db, fileId, result.text);
    setTextStatus(deps.db, fileId, result.status);
    indexDocument(deps, document);
  });
}

/** Rewrites the search entries of a person's documents, as after they were renamed. */
export function reindexDocumentsOf(deps: DocumentsDeps, personId: string): void {
  inTransaction(deps.db, () => {
    for (const row of documentRowsOfPerson(deps.db, personId)) indexDocument(deps, row);
  });
}

/**
 * Rebuilds the search index from the documents when the two have fallen out
 * of step, as after the upgrade that brought search. Returns how many
 * documents it indexed.
 */
export function rebuildSearchIndexIfStale(deps: DocumentsDeps): number {
  if (countSearchEntries(deps.db) === countDocuments(deps.db)) return 0;
  return inTransaction(deps.db, () => {
    clearSearchIndex(deps.db);
    const rows = allDocumentRows(deps.db);
    for (const row of rows) indexDocument(deps, row);
    return rows.length;
  });
}

/**
 * Removes uploads that no document claimed within a day, and pieces of
 * uploads a restart cut off. Returns how many uploads it removed.
 */
export async function removeStaleUploads(deps: DocumentsDeps, now: number = Date.now()): Promise<number> {
  const before = now - UNATTACHED_UPLOAD_TTL_MS;
  const stale = unattachedFilesBefore(deps.db, new Date(before));
  for (const row of stale) {
    // Bytes first: if this stops halfway, the row is still there to find next time.
    await rm(deps.storage.originalPath(row.id), { force: true });
    deleteFileRow(deps.db, row.id);
  }

  const leftovers = await readdir(deps.storage.stagingDir).catch(() => []);
  for (const name of leftovers) {
    const path = join(deps.storage.stagingDir, name);
    const info = await stat(path).catch(() => undefined);
    if (info && info.mtimeMs < before) await rm(path, { force: true });
  }
  return stale.length;
}

/** The last part of the name a device sent, without control characters, at most 255 characters. */
export function cleanFileName(raw: string): string {
  const lastPart = raw.split(/[\\/]/).pop() ?? "";
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this removes.
  const printable = lastPart.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return [...printable].slice(0, 255).join("");
}

/** The search for words and the filters, as the repo takes them, and the searched words. */
function libraryFilter(query: DocumentFilter): { filter: LibraryFilter; terms: string[] } {
  const terms = searchTerms(query.q ?? "");
  return {
    terms,
    filter: {
      match: terms.length > 0 ? matchExpression(terms) : undefined,
      personId: query.personId,
      typeId: query.typeId,
      tagKey: query.tag === undefined ? undefined : foldName(query.tag),
      year: query.year,
    },
  };
}

/**
 * Writes the document's search entry: its title, tags, person, type and the
 * text read from its files so far, each normalized. Runs inside the caller's
 * transaction.
 */
function indexDocument(deps: DocumentsDeps, row: DocumentRow): void {
  const person = personsById(deps, [row.personId]).get(row.personId);
  const type = docTypesById(deps, [row.typeId]).get(row.typeId);
  const tags = tagsOfDocuments(deps.db, [row.id]).map((tag) => tag.name);
  writeSearchEntry(deps.db, {
    documentId: row.id,
    title: normalizeText(row.title),
    tags: normalizeText(tags.join(" ")),
    person: normalizeText(person?.name ?? ""),
    type: normalizeText(type?.name ?? ""),
    body: normalizeText(documentTexts(deps.db, [row.id]).get(row.id) ?? ""),
  });
}

/** The text read from each document's files, joined in file order. */
function documentTexts(db: Db, documentIds: readonly string[]): Map<string, string> {
  const texts = groupBy(fileTextsOfDocuments(db, documentIds), (row) => row.documentId);
  return new Map([...texts].map(([id, rows]) => [id, rows.map((row) => row.text).join("\n\n")]));
}

interface Described {
  fields: Omit<Document, "files" | "addedBy">;
  files: DocumentFile[];
}

/** Documents with their person, type, tags and files, looked up for all of them at once. */
function describe(deps: DocumentsDeps, rows: readonly DocumentRow[]): Described[] {
  const ids = rows.map((row) => row.id);
  const persons = personsById(deps, [...new Set(rows.map((row) => row.personId))]);
  const types = docTypesById(deps, [...new Set(rows.map((row) => row.typeId))]);
  const tags = groupBy(tagsOfDocuments(deps.db, ids), (tag) => tag.documentId);
  const files = groupBy(filesOfDocuments(deps.db, ids), (file) => file.documentId ?? "");

  return rows.map((row) => ({
    fields: {
      id: row.id,
      title: row.title,
      date: row.date,
      person: present(persons.get(row.personId), "person", row.personId),
      type: present(types.get(row.typeId), "type", row.typeId),
      tags: (tags.get(row.id) ?? []).map((tag) => tag.name).sort(byName),
      createdAt: row.createdAt,
    },
    files: (files.get(row.id) ?? []).map(toDocumentFile),
  }));
}

function toDocumentFile(row: FileRow): DocumentFile {
  return {
    id: row.id,
    name: row.name,
    size: row.size,
    mediaType: row.mediaType,
    preview: row.previewStatus,
    pages: row.pageCount,
    text: row.textStatus,
  };
}

/** The database's foreign keys guarantee these; a miss is a bug worth a loud error. */
function present<T>(value: T | undefined, what: string, id: string): T {
  if (value === undefined) throw new Error(`${what} ${id} is missing`);
  return value;
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

async function writeAll(handle: Awaited<ReturnType<typeof open>>, chunk: Uint8Array): Promise<void> {
  let offset = 0;
  while (offset < chunk.byteLength) {
    const { bytesWritten } = await handle.write(chunk, offset);
    offset += bytesWritten;
  }
}
