import { z } from "zod";
import { signedIn } from "./accounts";
import { DocTypeSchema } from "./doc-types";
import { PersonSchema } from "./persons";
import { foldName } from "./text";

/**
 * Documents: one real-world paper made of one or more ordered files, with a
 * title, a person, a type, an optional date and free tags. Everything belongs
 * to the household, so every member sees and changes every document.
 *
 * Bytes travel over plain HTTP routes, not procedures (see `fileUrls`): a file
 * is uploaded first, then attached to a new document by its id.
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

/** The document's own date, such as a letter's, as a calendar date: "2025-03-14". */
export const DocumentDateSchema = z.iso.date();

/**
 * Whether a file's page images exist. PDF, JPEG, PNG and HEIC files get them
 * in the background after the document is saved; other formats never do, but
 * every original stays downloadable.
 */
export const PreviewStatusSchema = z.enum(["pending", "ready", "failed", "none"]);

export type PreviewStatus = z.infer<typeof PreviewStatusSchema>;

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
});

export type DocumentFile = z.infer<typeof DocumentFileSchema>;

const DocumentFieldsSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: DocumentDateSchema.nullable(),
  person: PersonSchema,
  type: DocTypeSchema,
  tags: z.array(z.string()),
  createdAt: z.date(),
});

/** A document as the library lists it. */
export const DocumentSummarySchema = DocumentFieldsSchema.extend({
  /** The first file, whose first page is the document's picture in the library. */
  cover: DocumentFileSchema,
  fileCount: z.number().int().positive(),
});

export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

/** A document with everything about it. */
export const DocumentSchema = DocumentFieldsSchema.extend({
  files: z.array(DocumentFileSchema).min(1),
  /** The member who added it, or null once their account is removed. */
  addedBy: z.string().nullable(),
});

export type Document = z.infer<typeof DocumentSchema>;

export const NewDocumentSchema = z.object({
  title: DocumentTitleSchema,
  personId: z.string().min(1),
  typeId: z.string().min(1),
  date: DocumentDateSchema.nullable().default(null),
  tags: TagsSchema.default([]),
  /** Uploaded files, in the order the document shows them. */
  fileIds: z
    .array(z.string().min(1))
    .min(1)
    .max(MAX_FILES_PER_DOCUMENT)
    .refine((ids) => new Set(ids).size === ids.length, "Each file can be added once."),
});

export type NewDocument = z.infer<typeof NewDocumentSchema>;

export const DocumentPageSchema = z.object({
  items: z.array(DocumentSummarySchema),
  /** Pass it back as `cursor` for the next page; null on the last one. */
  nextCursor: z.string().nullable(),
});

export const documents = {
  /** The library, newest added first, a page at a time. */
  list: signedIn
    .input(
      z
        .object({
          cursor: z.string().optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .output(DocumentPageSchema),
  get: signedIn
    .errors({ NOT_FOUND: { message: "This document is no longer in the vault." } })
    .input(z.object({ id: z.string() }))
    .output(DocumentSchema),
  /** Saves a document from files uploaded earlier. Their previews are made afterwards. */
  create: signedIn
    .errors({ NOT_FOUND: { message: "Something this document needs is gone. Reload and try again." } })
    .input(NewDocumentSchema)
    .output(DocumentSchema),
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
 * - `page`: GET one page as a WebP image, counting from 1, once the preview is ready.
 * - `thumb`: GET a small WebP image of the first page, for the library.
 */
export const fileUrls = {
  upload: (name: string) => `/api/uploads?name=${encodeURIComponent(name)}`,
  original: (fileId: string) => `/api/files/${encodeURIComponent(fileId)}/original`,
  page: (fileId: string, page: number) => `/api/files/${encodeURIComponent(fileId)}/pages/${page}`,
  thumb: (fileId: string) => `/api/files/${encodeURIComponent(fileId)}/thumb`,
};

/** The body of an upload the server refused. */
export const UploadErrorSchema = z.object({
  error: z.enum(["UNAUTHORIZED", "PAYLOAD_TOO_LARGE", "BAD_REQUEST"]),
  message: z.string(),
});

export type UploadError = z.infer<typeof UploadErrorSchema>;
