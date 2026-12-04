import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  type Document,
  type DocumentChanges,
  type DocumentFacets,
  type DocumentFile,
  type DocumentFilter,
  type DocumentSummary,
  foldName,
  MAX_FILES_PER_DOCUMENT,
  type NewDocument,
  type Person,
  type UploadedFile,
} from "@document-vault/contract";
import { type Db, inTransaction } from "../../platform/db";
import type { Storage } from "../../platform/storage";
import { docTypesById, findDocType } from "../doc-types/doc-types.service";
import type { JobQueue } from "../jobs/jobs.service";
import { findPerson, listPersons, personsById } from "../persons/persons.service";
import {
  addedSince,
  allDocumentRows,
  attachFile,
  clearSearchIndex,
  countDocuments,
  countDocumentsBy,
  countSearchEntries,
  countTags,
  type DocumentRow,
  deleteDocumentRow,
  deleteFileRow,
  deleteSearchEntry,
  deleteUnusedTags,
  documentRowsWith,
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
  newestDocumentRows,
  personsOfDocuments,
  savedFileTotals,
  saveFileText,
  setDocumentPersons,
  setFilePositions,
  setPreviewState,
  setTextStatus,
  tagsOfDocuments,
  unattachedFilesBefore,
  unlinkTags,
  updateDocumentRow,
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
 * is read in the background. A saved document's details change in place, its
 * files can be added, reordered and removed, and deleting it removes its
 * files' bytes too: there is no bin.
 *
 * A document belongs to one person or to several.
 *
 * Every document has an entry in the search index (ADR 11), rewritten whenever
 * its details, its files, its persons' or type's names or the text of its
 * files change, so its details are found at once and its files' text once it
 * has been read.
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

export type DocumentErrorReason =
  | "document-not-found"
  | "person-not-found"
  | "type-not-found"
  | "files-not-found"
  | "file-not-found"
  | "too-many-files"
  | "files-changed"
  | "last-file";

export class DocumentError extends Error {
  constructor(readonly reason: DocumentErrorReason) {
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
    checkPersons(deps, input.personIds);
    if (!findDocType(deps, input.typeId)) throw new DocumentError("type-not-found");
    const uploads = claimableUploads(deps, memberId, input.fileIds);

    const now = new Date();
    const row: DocumentRow = {
      id,
      title: input.title,
      typeId: input.typeId,
      date: input.date,
      addedBy: memberId,
      createdAt: now,
      updatedAt: now,
    };
    insertDocument(deps.db, row);
    setDocumentPersons(deps.db, id, input.personIds);
    linkTags(deps, id, input.tags);
    attachUploads(deps, id, uploads, 0);
    indexDocument(deps, row);
  });
  return savedDocument(deps, id);
}

/**
 * Changes a document's details: only those given, a null date clearing it,
 * and persons and tags replacing the ones it had.
 */
export function updateDocument(deps: DocumentsDeps, id: string, changes: DocumentChanges): Document {
  inTransaction(deps.db, () => {
    const row = existingDocument(deps, id);
    if (changes.personIds !== undefined) {
      checkPersons(deps, changes.personIds);
      setDocumentPersons(deps.db, id, changes.personIds);
    }
    if (changes.typeId !== undefined && !findDocType(deps, changes.typeId)) {
      throw new DocumentError("type-not-found");
    }
    if (changes.tags !== undefined) {
      unlinkTags(deps.db, id);
      linkTags(deps, id, changes.tags);
      deleteUnusedTags(deps.db);
    }
    documentChanged(deps, {
      ...row,
      title: changes.title ?? row.title,
      typeId: changes.typeId ?? row.typeId,
      date: changes.date === undefined ? row.date : changes.date,
    });
  });
  return savedDocument(deps, id);
}

/** Adds this member's uploads after the files the document has, in the order given. */
export function addFiles(deps: DocumentsDeps, memberId: string, id: string, fileIds: string[]): Document {
  inTransaction(deps.db, () => {
    const row = existingDocument(deps, id);
    const count = filesOfDocuments(deps.db, [id]).length;
    if (count + fileIds.length > MAX_FILES_PER_DOCUMENT) throw new DocumentError("too-many-files");
    attachUploads(deps, id, claimableUploads(deps, memberId, fileIds), count);
    documentChanged(deps, row);
  });
  return savedDocument(deps, id);
}

/** Puts a document's files in the order given, which must name each of them. */
export function reorderFiles(deps: DocumentsDeps, id: string, fileIds: string[]): Document {
  inTransaction(deps.db, () => {
    const row = existingDocument(deps, id);
    const current = new Set(filesOfDocuments(deps.db, [id]).map((file) => file.id));
    if (fileIds.length !== current.size || !fileIds.every((fileId) => current.has(fileId))) {
      throw new DocumentError("files-changed");
    }
    setFilePositions(deps.db, fileIds);
    documentChanged(deps, row);
  });
  return savedDocument(deps, id);
}

/** Deletes one file of a document, with its text and its bytes. A document keeps at least one file. */
export async function removeFile(deps: DocumentsDeps, id: string, fileId: string): Promise<Document> {
  inTransaction(deps.db, () => {
    const row = existingDocument(deps, id);
    const files = filesOfDocuments(deps.db, [id]);
    if (!files.some((file) => file.id === fileId)) throw new DocumentError("file-not-found");
    if (files.length === 1) throw new DocumentError("last-file");
    deleteFileRow(deps.db, fileId);
    setFilePositions(
      deps.db,
      files.flatMap((file) => (file.id === fileId ? [] : [file.id])),
    );
    documentChanged(deps, row);
  });
  await removeFileBytes(deps, fileId);
  return savedDocument(deps, id);
}

/**
 * Deletes a document for everyone: its details, its search entry, its files
 * and their bytes. The rows go first, in one transaction, so the document is
 * gone at once and nothing points at bytes that no longer exist.
 */
export async function removeDocument(deps: DocumentsDeps, id: string): Promise<void> {
  const files = inTransaction(deps.db, () => {
    existingDocument(deps, id);
    const files = filesOfDocuments(deps.db, [id]);
    deleteSearchEntry(deps.db, id);
    deleteDocumentRow(deps.db, id);
    deleteUnusedTags(deps.db);
    return files;
  });
  for (const file of files) await removeFileBytes(deps, file.id);
}

export function getDocument(deps: DocumentsDeps, id: string): Document | undefined {
  const row = findDocumentRow(deps.db, id);
  if (!row) return undefined;
  const [described] = describe(deps, [row]);
  if (!described) return undefined;
  const addedBy = row.addedBy === null ? undefined : findPerson(deps, row.addedBy)?.name;
  return { ...described.fields, files: described.files, addedBy: addedBy ?? null };
}

/** The text read from a document's files so far, in file order; undefined when the document is gone. */
export function getDocumentText(deps: DocumentsDeps, id: string): string | undefined {
  if (!findDocumentRow(deps.db, id)) return undefined;
  return documentTexts(deps.db, [id]).get(id) ?? "";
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
    total: counts.total,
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

/** The library in numbers, for the stats a dashboard reads; each is one small query. */
export function libraryTotals(deps: DocumentsDeps, options: { addedSince: Date; newest: number }) {
  const files = savedFileTotals(deps.db);
  return {
    documents: countDocuments(deps.db),
    storageBytes: files.bytes,
    processing: files.processingDocuments,
    tags: countTags(deps.db),
    /** When each document added since `addedSince` was added. */
    added: addedSince(deps.db, options.addedSince),
    newest: newestDocumentRows(deps.db, options.newest),
  };
}

/** A file that belongs to a document, for downloading it or its previews. Uploads not yet saved are not served. */
export function findSavedFile(deps: DocumentsDeps, id: string): FileRow | undefined {
  const row = findFileRow(deps.db, id);
  return row?.documentId ? row : undefined;
}

/** A file to put in a download of a whole document. */
export interface FileToDownload {
  /** Its name, made unique within the document. */
  name: string;
  path: string;
  uploadedAt: Date;
}

/**
 * A saved document's title and files, in order, to download them all in one
 * go. Two files never share a name: a later one becomes "name (2).pdf".
 */
export function findDocumentDownload(
  deps: DocumentsDeps,
  id: string,
): { title: string; files: FileToDownload[] } | undefined {
  const row = findDocumentRow(deps.db, id);
  if (!row) return undefined;
  const taken = new Set<string>();
  const files = filesOfDocuments(deps.db, [id]).map((file) => ({
    name: uniqueName(file.name, taken),
    path: deps.storage.originalPath(file.id),
    uploadedAt: file.createdAt,
  }));
  return { title: row.title, files };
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

/** Keeps a file's preview state; false when the file was removed meanwhile. */
export function recordPreview(
  deps: DocumentsDeps,
  fileId: string,
  result: { status: "ready"; pages: number } | { status: "failed" },
): boolean {
  return setPreviewState(deps.db, fileId, {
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

/** Rewrites the search entries of a person's or a type's documents, as after either was renamed. */
export function reindexDocumentsWith(
  deps: DocumentsDeps,
  by: { personId: string } | { typeId: string },
): void {
  inTransaction(deps.db, () => {
    for (const row of documentRowsWith(deps.db, by)) indexDocument(deps, row);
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

/** The document's row; throws when it is no longer in the vault. */
function existingDocument(deps: DocumentsDeps, id: string): DocumentRow {
  const row = findDocumentRow(deps.db, id);
  if (!row) throw new DocumentError("document-not-found");
  return row;
}

/** A document just written; missing would be a bug. */
function savedDocument(deps: DocumentsDeps, id: string): Document {
  const saved = getDocument(deps, id);
  if (!saved) throw new Error(`document ${id} is missing right after it was saved`);
  return saved;
}

/**
 * Saves the document's details, marked as changed now, and rewrites its
 * search entry. Runs inside the caller's transaction.
 */
function documentChanged(deps: DocumentsDeps, row: DocumentRow): void {
  const changed = { ...row, updatedAt: new Date() };
  updateDocumentRow(deps.db, changed);
  indexDocument(deps, changed);
}

/** Throws when one of these persons is no longer in the vault. */
function checkPersons(deps: DocumentsDeps, personIds: readonly string[]): void {
  if (personsById(deps, personIds).size !== personIds.length) throw new DocumentError("person-not-found");
}

function linkTags(deps: DocumentsDeps, documentId: string, tags: readonly string[]): void {
  for (const tag of tags) linkTag(deps.db, documentId, upsertTag(deps.db, tag, foldName(tag)));
}

/** This member's uploads with these ids, in the order given; throws when one is no longer there to claim. */
function claimableUploads(deps: DocumentsDeps, memberId: string, ids: readonly string[]): FileRow[] {
  const uploads = new Map(findUnattachedFiles(deps.db, ids, memberId).map((row) => [row.id, row]));
  return ids.map((id) => {
    const upload = uploads.get(id);
    if (!upload) throw new DocumentError("files-not-found");
    return upload;
  });
}

/**
 * Makes uploads files of a document, placed from `start` on. PDFs and photos
 * get a job that makes their previews and one that reads their text.
 */
function attachUploads(deps: DocumentsDeps, documentId: string, uploads: readonly FileRow[], start: number) {
  uploads.forEach((upload, index) => {
    const processed = isPreviewable(upload.mediaType);
    const status = processed ? "pending" : "none";
    attachFile(deps.db, upload.id, {
      documentId,
      position: start + index,
      previewStatus: status,
      textStatus: status,
    });
    if (processed) {
      deps.jobs.enqueue("preview", upload.id);
      deps.jobs.enqueue("text", upload.id);
    }
  });
}

/** Deletes a file's original and its previews from the data folder. */
async function removeFileBytes(deps: DocumentsDeps, fileId: string): Promise<void> {
  await rm(deps.storage.originalPath(fileId), { force: true });
  await rm(deps.storage.derivedDir(fileId), { recursive: true, force: true });
}

/** The name, or "name (2).ext" and so on when it is taken already, ignoring case; then marks it taken. */
function uniqueName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf(".");
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let candidate = name;
  for (let copy = 2; taken.has(foldName(candidate)); copy += 1) candidate = `${stem} (${copy})${extension}`;
  taken.add(foldName(candidate));
  return candidate;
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
 * Writes the document's search entry: its title, tags, persons, type and the
 * text read from its files so far, each normalized. Runs inside the caller's
 * transaction.
 */
function indexDocument(deps: DocumentsDeps, row: DocumentRow): void {
  const persons = documentPersons(deps, [row.id]).get(row.id) ?? [];
  const type = docTypesById(deps, [row.typeId]).get(row.typeId);
  const tags = tagsOfDocuments(deps.db, [row.id]).map((tag) => tag.name);
  writeSearchEntry(deps.db, {
    documentId: row.id,
    title: normalizeText(row.title),
    tags: normalizeText(tags.join(" ")),
    person: normalizeText(persons.map((person) => person.name).join(" ")),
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

/** Each document's persons, by name. */
function documentPersons(deps: DocumentsDeps, documentIds: readonly string[]): Map<string, Person[]> {
  const links = personsOfDocuments(deps.db, documentIds);
  const persons = personsById(deps, [...new Set(links.map((link) => link.personId))]);
  const byDocument = groupBy(links, (link) => link.documentId);
  return new Map(
    [...byDocument].map(([id, rows]) => [
      id,
      rows.map((link) => present(persons.get(link.personId), "person", link.personId)).sort(byPersonName),
    ]),
  );
}

/** Documents with their persons, type, tags and files, looked up for all of them at once. */
function describe(deps: DocumentsDeps, rows: readonly DocumentRow[]): Described[] {
  const ids = rows.map((row) => row.id);
  const persons = documentPersons(deps, ids);
  const types = docTypesById(deps, [...new Set(rows.map((row) => row.typeId))]);
  const tags = groupBy(tagsOfDocuments(deps.db, ids), (tag) => tag.documentId);
  const files = groupBy(filesOfDocuments(deps.db, ids), (file) => file.documentId ?? "");

  return rows.map((row) => ({
    fields: {
      id: row.id,
      title: row.title,
      date: row.date,
      persons: present(persons.get(row.id), "persons of document", row.id),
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

function byPersonName(a: Person, b: Person): number {
  return byName(a.name, b.name);
}

async function writeAll(handle: Awaited<ReturnType<typeof open>>, chunk: Uint8Array): Promise<void> {
  let offset = 0;
  while (offset < chunk.byteLength) {
    const { bytesWritten } = await handle.write(chunk, offset);
    offset += bytesWritten;
  }
}
