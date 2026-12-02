import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { docType } from "../doc-types/doc-types.tables";
import { person } from "../persons/persons.tables";

/**
 * Documents, the persons they belong to, their files and their tags. The
 * foreign keys reach into the persons and types modules' tables so the
 * database itself keeps them consistent; the code still goes through those
 * modules' services.
 */

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

export const PREVIEW_STATUSES = ["pending", "ready", "failed", "none"] as const;
export const TEXT_STATUSES = PREVIEW_STATUSES;

export const document = sqliteTable(
  "document",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    /** A type in use cannot be deleted. */
    typeId: text("type_id")
      .notNull()
      .references(() => docType.id, { onDelete: "restrict" }),
    /** The document's own calendar date, as YYYY-MM-DD, when it has one. */
    date: text("date"),
    /** The person who added it. Removing that person keeps the document. */
    addedBy: text("added_by").references(() => person.id, { onDelete: "set null" }),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [index("document_type_idx").on(table.typeId)],
);

/**
 * Who a document belongs to: one person or several, such as both parents on
 * a rental contract. A person who still has documents cannot be deleted.
 */
export const documentPerson = sqliteTable(
  "document_person",
  {
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.documentId, table.personId] }),
    index("document_person_person_idx").on(table.personId),
  ],
);

/** A free word or two that groups documents across types. */
export const tag = sqliteTable("tag", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** The name folded for comparing, so "Tax 2025" and "tax 2025" are one tag. */
  nameKey: text("name_key").notNull().unique(),
});

export const documentTag = sqliteTable(
  "document_tag",
  {
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tag.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.documentId, table.tagId] }),
    index("document_tag_tag_idx").on(table.tagId),
  ],
);

/**
 * One uploaded file. Its bytes live in the data folder under its id (see
 * platform/storage.ts). Until a document claims it, `document_id` is null;
 * such uploads are removed after a day.
 */
export const file = sqliteTable(
  "file",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").references(() => document.id, { onDelete: "cascade" }),
    /** Where the file sits in its document, from 0. */
    position: integer("position").notNull().default(0),
    name: text("name").notNull(),
    size: integer("size").notNull(),
    mediaType: text("media_type").notNull(),
    sha256: text("sha256").notNull(),
    previewStatus: text("preview_status", { enum: PREVIEW_STATUSES }).notNull().default("none"),
    pageCount: integer("page_count").notNull().default(0),
    /** Whether the text inside it has been read for search; the text itself is in file_text. */
    textStatus: text("text_status", { enum: TEXT_STATUSES }).notNull().default("none"),
    /** The person who uploaded it, the only one who can put it in a document. */
    uploadedBy: text("uploaded_by").references(() => person.id, { onDelete: "set null" }),
    createdAt: time("created_at").notNull(),
  },
  (table) => [
    index("file_document_idx").on(table.documentId, table.position),
    index("file_unattached_idx").on(table.createdAt).where(sql`document_id IS NULL`),
  ],
);

/**
 * The text read from a file, kept apart from its row so listing files never
 * loads it. Search indexes it, and snippets quote it as the file spells it.
 */
export const fileText = sqliteTable("file_text", {
  fileId: text("file_id")
    .primaryKey()
    .references(() => file.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
});
