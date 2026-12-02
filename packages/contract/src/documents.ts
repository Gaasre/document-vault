import { z } from "zod";
import { signedIn } from "./accounts";
import { DocTypeSchema } from "./doc-types";
import { PersonSchema } from "./persons";
import { foldName } from "./text";

/**
 * Documents: one real-world paper made of one or more ordered files, with a
 * title, the persons it belongs to, a type, an optional date and free tags.
 * Everything belongs to the household, so every member sees, changes and
 * deletes every document.
 *
 * Bytes travel over plain HTTP routes, not procedures (see `fileUrls`): a file
 * is uploaded first, then attached to a document by its id.
 */

export const MAX_FILES_PER_DOCUMENT = 50;
export const MAX_TAGS_PER_DOCUMENT = 20;

export const DocumentTitleSchema = z.string().trim().min(1).max(200);

/** A word or two, such as "car purchase" or "tax 2025". Runs of spaces become one. */
export const TagSchema = z
  .string()
  .overwrite((value) => value.replace(/\s+/gu, " ").trim())
  .min(1)
  .max(40);

/** Tags of one document: each once, ignoring case, in the order given. */
export const TagsSchema = z
  .array(TagSchema)
  .max(MAX_TAGS_PER_DOCUMENT)
  .overwrite((tags) => {
    const seen = new Set<string>();
    return tags.filter((tag) => {
      const key = foldName(tag);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });

/** Who a document belongs to: one person or several, such as both parents on a lease. Each once. */
const PersonIdsSchema = z
  .array(z.string().min(1))
  .min(1)
  .max(20)
  .overwrite((ids) => [...new Set(ids)]);

/** The document's own date, such as a letter's, as a calendar date: "2025-03-14". */
export const DocumentDateSchema = z.iso.date();

/**
 * Whether a file's page images exist. PDF, JPEG, PNG and HEIC files get them
 * in the background after the document is saved; other formats never do, but
 * every original stays downloadable.
 */
export const PreviewStatusSchema = z.enum(["pending", "ready", "failed", "none"]);

export type PreviewStatus = z.infer<typeof PreviewStatusSchema>;

/**
 * Whether the text inside a file has been read for search. The same files as
 * previews get it: a PDF's own text first, text recognition on pages without
 * any, and text recognition on photos.
 */
export const TextStatusSchema = z.enum(["pending", "ready", "failed", "none"]);

export type TextStatus = z.infer<typeof TextStatusSchema>;

/** A file the server has received and kept for a day, waiting to join a document. */
export const UploadedFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().int().nonnegative(),
  /** Worked out from the bytes for the formats the vault previews, else from the name. */
  mediaType: z.string(),
});

export type UploadedFile = z.infer<typeof UploadedFileSchema>;

export const DocumentFileSchema = UploadedFileSchema.extend({
  preview: PreviewStatusSchema,
  /** How many page images there are once the preview is ready; 0 before. */
  pages: z.number().int().nonnegative(),
  text: TextStatusSchema,
});

export type DocumentFile = z.infer<typeof DocumentFileSchema>;

const DocumentFieldsSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: DocumentDateSchema.nullable(),
  /** Who it belongs to, by name. */
  persons: z.array(PersonSchema).min(1),
  type: DocTypeSchema,
  tags: z.array(z.string()),
  createdAt: z.date(),
});

/** A piece of a snippet. The searched words are the pieces with `match` set. */
export const SnippetPartSchema = z.object({
  text: z.string(),
  match: z.boolean(),
});

export type SnippetPart = z.infer<typeof SnippetPartSchema>;

/** A document as the library lists it. */
export const DocumentSummarySchema = DocumentFieldsSchema.extend({
  /** The first file, whose first page is the document's picture in the library. */
  cover: DocumentFileSchema,
  fileCount: z.number().int().positive(),
  /** True while the vault is still reading the text inside one of its files. */
  readingText: z.boolean(),
  /**
   * When a search found words inside the document's files: the words around
   * the first of them, as the files spell them. Null when the search matched
   * only the title, tags, persons or type, and when there is no search.
   */
  snippet: z.array(SnippetPartSchema).nullable(),
});

export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

/** A document with everything about it. */
export const DocumentSchema = DocumentFieldsSchema.extend({
  files: z.array(DocumentFileSchema).min(1),
  /** The member who added it, or null once their account is removed. */
  addedBy: z.string().nullable(),
});

export type Document = z.infer<typeof DocumentSchema>;

/** Uploaded files, in the order the document shows them, each once. */
const FileIdsSchema = z
  .array(z.string().min(1))
  .min(1)
  .max(MAX_FILES_PER_DOCUMENT)
  .refine((ids) => new Set(ids).size === ids.length, "Each file can be added once.");

export const NewDocumentSchema = z.object({
  title: DocumentTitleSchema,
  personIds: PersonIdsSchema,
  typeId: z.string().min(1),
  date: DocumentDateSchema.nullable().default(null),
  tags: TagsSchema.default([]),
  fileIds: FileIdsSchema,
});

export type NewDocument = z.infer<typeof NewDocumentSchema>;

/**
 * New details for a saved document. Only the fields given change: a null date
 * clears it, and persons and tags replace the ones it had.
 */
export const DocumentChangesSchema = z.object({
  title: DocumentTitleSchema.optional(),
  personIds: PersonIdsSchema.optional(),
  typeId: z.string().min(1).optional(),
  date: DocumentDateSchema.nullable().optional(),
  tags: TagsSchema.optional(),
});

export type DocumentChanges = z.infer<typeof DocumentChangesSchema>;

/**
 * What narrows the library. `q` searches titles, tags, persons, types and the
 * text inside files: every word must be found, the last one as the start of
 * a word, ignoring case and accents. The filters keep the documents of one
 * person (among others it may belong to), one type, one tag or one year (of
 * the document's own date).
 */
export const DocumentFilterSchema = z.object({
  q: z.string().trim().max(200).optional(),
  personId: z.string().min(1).optional(),
  typeId: z.string().min(1).optional(),
  tag: TagSchema.optional(),
  year: z.number().int().min(1000).max(9999).optional(),
});

export type DocumentFilter = z.infer<typeof DocumentFilterSchema>;

export const DocumentPageSchema = z.object({
  items: z.array(DocumentSummarySchema),
  /** Pass it back as `cursor` for the next page; null on the last one. */
  nextCursor: z.string().nullable(),
});

const counted = { count: z.number().int().nonnegative() };

/**
 * How many documents each filter value would leave. Each kind is counted as if
 * its own filter were off, so choosing another person or year shows what it
 * would give.
 */
export const DocumentFacetsSchema = z.object({
  /** How many documents there are without the person filter, each counted once however many persons it has. */
  total: z.number().int().nonnegative(),
  /** Every person, by name, even those with no documents. A document counts for each of its persons. */
  persons: z.array(PersonSchema.extend(counted)),
  /** Types, tags and years in use; types and tags most used first, years newest first. */
  types: z.array(DocTypeSchema.extend(counted)),
  tags: z.array(z.object({ name: z.string(), ...counted })),
  years: z.array(z.object({ year: z.number().int(), ...counted })),
});

export type DocumentFacets = z.infer<typeof DocumentFacetsSchema>;

const DOCUMENT_GONE = { message: "This document is no longer in the vault." };
const DocumentIdSchema = z.object({ id: z.string() });

export const documents = {
  /**
   * The library, a page at a time: best match first when searching for words,
   * newest added first otherwise.
   */
  list: signedIn
    .input(
      DocumentFilterSchema.extend({
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional(),
      }).optional(),
    )
    .output(DocumentPageSchema),
  /** Counts for the person, type, tag and year filters, under the same search and filters as `list`. */
  facets: signedIn.input(DocumentFilterSchema.optional()).output(DocumentFacetsSchema),
  get: signedIn.errors({ NOT_FOUND: DOCUMENT_GONE }).input(DocumentIdSchema).output(DocumentSchema),
  /** The text read from the document's files, in their order, to copy. Empty until it has been read. */
  text: signedIn.errors({ NOT_FOUND: DOCUMENT_GONE }).input(DocumentIdSchema).output(z.string()),
  /** Saves a document from files uploaded earlier. Their previews are made afterwards. */
  create: signedIn
    .errors({ NOT_FOUND: { message: "Something this document needs is gone. Reload and try again." } })
    .input(NewDocumentSchema)
    .output(DocumentSchema),
  /** Changes a document's details, as they are edited in place. */
  update: signedIn
    .errors({ NOT_FOUND: DOCUMENT_GONE })
    .input(DocumentIdSchema.extend(DocumentChangesSchema.shape))
    .output(DocumentSchema),
  /** Adds files uploaded earlier after the ones the document has. */
  addFiles: signedIn
    .errors({
      NOT_FOUND: DOCUMENT_GONE,
      CONFLICT: { message: `A document holds up to ${MAX_FILES_PER_DOCUMENT} files.` },
    })
    .input(DocumentIdSchema.extend({ fileIds: FileIdsSchema }))
    .output(DocumentSchema),
  /** Puts the document's files in a new order: every one of them, each once. */
  reorderFiles: signedIn
    .errors({
      NOT_FOUND: DOCUMENT_GONE,
      CONFLICT: { message: "The files of this document changed meanwhile. Reload and try again." },
    })
    .input(DocumentIdSchema.extend({ fileIds: FileIdsSchema }))
    .output(DocumentSchema),
  /** Deletes one file of a document for good. A document keeps at least one. */
  removeFile: signedIn
    .errors({
      NOT_FOUND: DOCUMENT_GONE,
      CONFLICT: { message: "A document keeps at least one file. Delete the document instead." },
    })
    .input(DocumentIdSchema.extend({ fileId: z.string() }))
    .output(DocumentSchema),
  /** Deletes a document and its files for everyone. There is no bin to bring it back from. */
  remove: signedIn.errors({ NOT_FOUND: DOCUMENT_GONE }).input(DocumentIdSchema).output(z.void()),
};

/** Tags already in use, to suggest while typing. */
export const tags = {
  list: signedIn.output(z.array(z.string())),
};

/**
 * The plain HTTP routes that carry bytes. All of them need a signed-in session.
 *
 * - `upload`: PUT one file as the raw request body, its name in the `name`
 *   query parameter. Answers 201 with an `UploadedFile`, 413 when the file is
 *   larger than the vault's limit, or 400 when it is empty.
 * - `original`: GET the file exactly as uploaded, as a download.
 * - `allFiles`: GET every file of a document, as uploaded, in one ZIP download.
 * - `page`: GET one page as a WebP image, counting from 1, once the preview is ready.
 * - `thumb`: GET a small WebP image of the first page, for the library.
 */
export const fileUrls = {
  upload: (name: string) => `/api/uploads?name=${encodeURIComponent(name)}`,
  original: (fileId: string) => `/api/files/${encodeURIComponent(fileId)}/original`,
  allFiles: (documentId: string) => `/api/documents/${encodeURIComponent(documentId)}/files.zip`,
  page: (fileId: string, page: number) => `/api/files/${encodeURIComponent(fileId)}/pages/${page}`,
  thumb: (fileId: string) => `/api/files/${encodeURIComponent(fileId)}/thumb`,
};

/** The body of an upload the server refused. */
export const UploadErrorSchema = z.object({
  error: z.enum(["UNAUTHORIZED", "PAYLOAD_TOO_LARGE", "BAD_REQUEST"]),
  message: z.string(),
});

export type UploadError = z.infer<typeof UploadErrorSchema>;
