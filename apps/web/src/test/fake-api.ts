import {
  type ApiClient,
  type DocType,
  type Document,
  type DocumentChanges,
  type DocumentFacets,
  type DocumentFile,
  type DocumentFilter,
  type DocumentSummary,
  foldName,
  MAX_FILES_PER_DOCUMENT,
  type Member,
  type NewAccount,
  type NewDocument,
  type Person,
  type PersonDetails,
  type Role,
  type SignInDetails,
  type UploadedFile,
} from "@document-vault/contract";
import { ORPCError } from "@orpc/client";
import type { SignInResult, UploadOptions } from "../lib/api";
import { UploadFailed } from "../lib/errors";

/**
 * An in-memory vault that stands in for lib/api in the web app's tests. It
 * keeps the household rules the server enforces, so pages can be tested
 * against realistic answers without a network. Tests replace lib/api with
 * this module and call `resetVault()` between runs.
 */

/** A person, who can sign in when they have sign-in details. */
interface FakePerson extends Person {
  signIn: { email: string; password: string; role: Role } | null;
}

interface StoredDocument extends Omit<Document, "files"> {
  fileIds: string[];
  /** The text read from its files, for search. */
  text: string;
}

const DEFAULT_TYPES = ["Invoice", "Contract", "ID", "Payslip", "Tax", "Medical", "Insurance", "Other"];

export const vault = {
  persons: [] as FakePerson[],
  /** The person signed in. */
  signedInId: undefined as string | undefined,
  /** Seconds to wait before another sign-in, as the server's rate limit answers. */
  rateLimitedFor: 0,
  /** Makes the next calls fail as if the server could not be reached. */
  unreachable: false,
  maxUploadBytes: 95 * 1024 * 1024,
  types: [] as DocType[],
  /** Every file uploaded, saved in a document or not, by id. */
  files: new Map<string, DocumentFile & { documentId: string | null }>(),
  documents: [] as StoredDocument[],
  /** Uploads fail with this message, as when the vault refuses a file. */
  refuseUploadsWith: undefined as string | undefined,
  /** Uploads wait half sent until `releaseUploads()`. */
  holdUploads: false,
  /** The admin's API key for the stats route, null until one is made. */
  apiKey: null as string | null,
};

let nextId = 1;
let releaseHeld: (() => void)[] = [];

export function resetVault() {
  vault.persons = [];
  vault.signedInId = undefined;
  vault.rateLimitedFor = 0;
  vault.unreachable = false;
  vault.maxUploadBytes = 95 * 1024 * 1024;
  vault.types = DEFAULT_TYPES.map((name) => ({ id: `type-${name.toLowerCase()}`, name }));
  vault.files = new Map();
  vault.documents = [];
  vault.refuseUploadsWith = undefined;
  vault.holdUploads = false;
  vault.apiKey = null;
  releaseHeld = [];
  nextId = 1;
}

resetVault();

/** Lets held uploads finish. */
export function releaseUploads() {
  vault.holdUploads = false;
  for (const release of releaseHeld.splice(0)) release();
}

/** Puts a person who cannot sign in in the vault directly, as if added earlier. */
export function addPerson(name: string): Person {
  const person = { id: `person-${nextId++}`, name, signIn: null };
  vault.persons.push(person);
  return { id: person.id, name };
}

/**
 * Puts a saved document in the vault directly, as if it had been added
 * earlier. Its files' previews and text are ready unless the test says
 * otherwise; `text` is what was read from them.
 */
export function addDocument(
  details: Partial<Omit<NewDocument, "fileIds">> & { title: string; text?: string },
  files: Partial<DocumentFile>[] = [{}],
): Document {
  const [first] = vault.persons;
  if (!first) throw new Error("add a person first");
  const fileIds = files.map((file) => {
    const stored = {
      ...fakeFile(file.name ?? "scan.pdf", 2048),
      preview: "ready" as const,
      pages: 1,
      text: "ready" as const,
      ...file,
    };
    vault.files.set(stored.id, { ...stored, documentId: null });
    return stored.id;
  });
  const saved = saveDocument(vault.signedInId ?? "", {
    title: details.title,
    personIds: details.personIds ?? [first.id],
    typeId: details.typeId ?? "type-contract",
    date: details.date ?? null,
    tags: details.tags ?? [],
    fileIds,
  });
  const stored = vault.documents.find((document) => document.id === saved.id);
  if (stored) stored.text = details.text ?? "";
  return saved;
}

/** Makes every pending preview ready, as the vault's background work would, with this many pages each. */
export function finishPreviews(pages = 1) {
  for (const file of vault.files.values()) {
    if (file.preview === "pending") Object.assign(file, { preview: "ready", pages });
  }
}

/** Puts a person who can sign in in the vault directly, as if added earlier. */
export function addAccount(account: NewAccount, role: Role): Member {
  const person: FakePerson = {
    id: `person-${nextId++}`,
    name: account.name.trim(),
    signIn: { email: account.email.trim().toLowerCase(), password: account.password, role },
  };
  vault.persons.push(person);
  return toMember(person);
}

export function signInAs(email: string) {
  vault.signedInId = findByEmail(email)?.id;
}

function defined(code: string, message: string) {
  return new ORPCError(code, { defined: true, message });
}

async function reachable() {
  await Promise.resolve();
  if (vault.unreachable) throw new TypeError("Failed to fetch");
}

function toMember(person: FakePerson): Member {
  if (!person.signIn) throw new Error(`${person.name} cannot sign in`);
  return { id: person.id, name: person.name, email: person.signIn.email, role: person.signIn.role };
}

function toDetails({ id, name, signIn }: FakePerson): PersonDetails {
  return { id, name, signIn: signIn && { email: signIn.email, role: signIn.role } };
}

function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

const PREVIEWED = /\.(pdf|jpe?g|png|heic)$/i;

function fakeFile(name: string, size: number): UploadedFile {
  const mediaType = /\.pdf$/i.test(name)
    ? "application/pdf"
    : PREVIEWED.test(name)
      ? "image/png"
      : "text/plain";
  return { id: `file-${nextId++}`, name, size, mediaType };
}

function saveDocument(memberId: string, input: NewDocument): Document {
  const persons = personsNamed(input.personIds, "This person is no longer in the vault. Choose another one.");
  const type = vault.types.find((candidate) => candidate.id === input.typeId);
  if (!type) throw defined("NOT_FOUND", "This type no longer exists. Choose another one.");
  const files = input.fileIds.map((id) => vault.files.get(id));
  if (files.some((file) => !file || file.documentId !== null)) {
    throw defined(
      "NOT_FOUND",
      "A file is no longer uploaded, perhaps because it waited more than a day. Add it again.",
    );
  }
  const id = `document-${nextId++}`;
  for (const file of files) {
    if (!file) continue;
    file.documentId = id;
    if (file.preview === "none" && PREVIEWED.test(file.name)) file.preview = "pending";
    if (file.text === "none" && PREVIEWED.test(file.name)) file.text = "pending";
  }
  vault.documents.unshift({
    id,
    title: input.title.trim(),
    date: input.date,
    persons,
    type,
    tags: [...input.tags].sort((a, b) => byName({ name: a }, { name: b })),
    createdAt: new Date(Date.UTC(2026, 11, 1, 12, nextId)),
    addedBy: vault.persons.find((candidate) => candidate.id === memberId)?.name ?? null,
    fileIds: [...input.fileIds],
    text: "",
  });
  return documentById(id);
}

function storedDocument(id: string): StoredDocument {
  const document = vault.documents.find((candidate) => candidate.id === id);
  if (!document) throw defined("NOT_FOUND", "This document is no longer in the vault.");
  return document;
}

function filesOf(document: StoredDocument): DocumentFile[] {
  return document.fileIds.flatMap((id) => {
    const file = vault.files.get(id);
    if (!file) return [];
    const { documentId: _documentId, ...rest } = file;
    return [{ ...rest }];
  });
}

function documentById(id: string): Document {
  const document = storedDocument(id);
  const { fileIds: _fileIds, text: _text, ...fields } = document;
  return { ...fields, files: filesOf(document) };
}

function summaryOf(document: StoredDocument, terms: string[] = []): DocumentSummary {
  const { fileIds: _fileIds, addedBy: _addedBy, text, ...fields } = document;
  const files = filesOf(document);
  const [cover] = files;
  if (!cover) throw new Error(`document ${document.id} has no files`);
  return {
    ...fields,
    cover,
    fileCount: files.length,
    readingText: files.some((file) => file.text === "pending"),
    snippet: snippetOf(text, terms),
  };
}

/** Words folded the way the server compares them, roughly: lowercase and without accents. */
function wordsOf(text: string): string[] {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** Whether a folded word is one of the terms, or starts with the last one. */
function isTerm(word: string, term: string, terms: string[]): boolean {
  return term === terms.at(-1) ? word.startsWith(term) : word === term;
}

/** Every term is a word of the text, the last one the start of a word. */
function hasTerms(text: string, terms: string[]): boolean {
  const words = wordsOf(text);
  return terms.every((term) => words.some((word) => isTerm(word, term, terms)));
}

/** The first matching word of the text with what stands around it. */
function snippetOf(text: string, terms: string[]): DocumentSummary["snippet"] {
  for (const found of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const [word = ""] = wordsOf(found[0]);
    if (!terms.some((term) => isTerm(word, term, terms))) continue;
    const end = found.index + found[0].length;
    return [
      { text: text.slice(0, found.index), match: false },
      { text: found[0], match: true },
      { text: text.slice(end), match: false },
    ].filter((part) => part.text);
  }
  return null;
}

/** The persons with these ids, by name; throws NOT_FOUND with `gone` when one is missing. */
function personsNamed(ids: readonly string[], gone: string): Person[] {
  return ids
    .map((id) => {
      const person = vault.persons.find((candidate) => candidate.id === id);
      if (!person) throw defined("NOT_FOUND", gone);
      return { id: person.id, name: person.name };
    })
    .sort(byName);
}

type FilterKind = "person" | "type" | "tag" | "year";

/** The documents that pass the search and the filters, leaving out the `except` kind, newest first. */
function filtered(filter: DocumentFilter = {}, except?: FilterKind): StoredDocument[] {
  const terms = wordsOf(filter.q ?? "");
  const on = (kind: FilterKind, value: unknown) => value !== undefined && kind !== except;
  return vault.documents.filter(
    (document) =>
      hasTerms(
        [
          document.title,
          ...document.tags,
          ...document.persons.map((person) => person.name),
          document.type.name,
          document.text,
        ].join(" "),
        terms,
      ) &&
      (!on("person", filter.personId) || document.persons.some((person) => person.id === filter.personId)) &&
      (!on("type", filter.typeId) || document.type.id === filter.typeId) &&
      (!on("year", filter.year) || document.date?.startsWith(`${filter.year}-`)) &&
      (!on("tag", filter.tag) || document.tags.some((tag) => foldName(tag) === foldName(filter.tag ?? ""))),
  );
}

function countBy(documents: StoredDocument[], key: (document: StoredDocument) => string[]) {
  const counts = new Map<string, number>();
  for (const document of documents) {
    for (const value of key(document)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

function findByEmail(email: string) {
  return vault.persons.find((person) => person.signIn?.email === email.trim().toLowerCase());
}

function signedIn(): FakePerson {
  const person = vault.persons.find((candidate) => candidate.id === vault.signedInId);
  if (!person?.signIn) throw defined("UNAUTHORIZED", "Sign in to continue.");
  return person;
}

function adminOnly(): FakePerson {
  const admin = signedIn();
  if (admin.signIn?.role !== "admin") throw defined("FORBIDDEN", "Only the admin can do this.");
  return admin;
}

function existing(id: string): FakePerson {
  const person = vault.persons.find((candidate) => candidate.id === id);
  if (!person) throw defined("NOT_FOUND", "This person is no longer in the vault.");
  return person;
}

function checkNameFree(name: string, except?: FakePerson) {
  if (vault.persons.some((person) => person !== except && foldName(person.name) === foldName(name.trim()))) {
    throw defined("CONFLICT", "This person is already in the vault.");
  }
}

function giveSignIn(person: FakePerson, { email, password }: SignInDetails) {
  if (findByEmail(email)) throw defined("EMAIL_TAKEN", "An account with this email already exists.");
  person.signIn = { email: email.trim().toLowerCase(), password, role: "member" };
}

const fakeApi = {
  system: {
    info: async () => ({ name: "Document Vault", version: "1.2.3", maxUploadBytes: vault.maxUploadBytes }),
  },
  setup: {
    status: async () => {
      await reachable();
      return { needsSetup: !vault.persons.some((person) => person.signIn) };
    },
    createAdmin: async (input: NewAccount) => {
      await reachable();
      if (vault.persons.some((person) => person.signIn))
        throw defined("CONFLICT", "This vault is already set up.");
      return addAccount(input, "admin");
    },
  },
  me: {
    get: async () => {
      await reachable();
      return toMember(signedIn());
    },
    changePassword: async (input: { currentPassword: string; newPassword: string }) => {
      await reachable();
      const { signIn } = signedIn();
      if (signIn?.password !== input.currentPassword) {
        throw defined("WRONG_PASSWORD", "That is not your current password.");
      }
      signIn.password = input.newPassword;
    },
  },
  persons: {
    list: async () => {
      await reachable();
      signedIn();
      return vault.persons.map(({ id, name }) => ({ id, name })).sort(byName);
    },
    create: async ({ name }: { name: string }) => {
      await reachable();
      signedIn();
      checkNameFree(name);
      return addPerson(name.trim());
    },
  },
  people: {
    list: async () => {
      await reachable();
      adminOnly();
      return vault.persons.map(toDetails).sort(byName);
    },
    create: async ({ name, signIn }: { name: string; signIn?: SignInDetails }) => {
      await reachable();
      adminOnly();
      checkNameFree(name);
      if (signIn && findByEmail(signIn.email)) {
        throw defined("EMAIL_TAKEN", "An account with this email already exists.");
      }
      const person = existing(addPerson(name.trim()).id);
      if (signIn) giveSignIn(person, signIn);
      return toDetails(person);
    },
    rename: async ({ id, name }: { id: string; name: string }) => {
      await reachable();
      adminOnly();
      const person = existing(id);
      checkNameFree(name, person);
      person.name = name.trim();
    },
    allowSignIn: async ({ id, ...signIn }: { id: string } & SignInDetails) => {
      await reachable();
      adminOnly();
      const person = existing(id);
      if (person.signIn) throw defined("CONFLICT", "This person can already sign in.");
      giveSignIn(person, signIn);
    },
    setPassword: async ({ id, password }: { id: string; password: string }) => {
      await reachable();
      if (adminOnly().id === id)
        throw defined("FORBIDDEN", "Change your own password with your current one.");
      const { signIn } = existing(id);
      if (!signIn) throw defined("NOT_FOUND", "This person cannot sign in.");
      signIn.password = password;
    },
    stopSignIn: async ({ id }: { id: string }) => {
      await reachable();
      if (adminOnly().id === id) throw defined("FORBIDDEN", "The admin always signs in.");
      existing(id).signIn = null;
    },
    remove: async ({ id }: { id: string }) => {
      await reachable();
      if (adminOnly().id === id) throw defined("FORBIDDEN", "The admin cannot be removed.");
      const person = existing(id);
      if (vault.documents.some((document) => document.persons.some((person) => person.id === id))) {
        throw defined("CONFLICT", "This person still has documents, so they stay in the vault.");
      }
      vault.persons = vault.persons.filter((candidate) => candidate !== person);
    },
  },
  types: {
    list: async () => {
      await reachable();
      signedIn();
      return vault.types.map((type) => ({ ...type })).sort(byName);
    },
    create: async ({ name }: { name: string }) => {
      await reachable();
      signedIn();
      const trimmed = name.trim();
      if (vault.types.some((type) => foldName(type.name) === foldName(trimmed))) {
        throw defined("CONFLICT", "This type already exists.");
      }
      const type = { id: `type-${nextId++}`, name: trimmed };
      vault.types.push(type);
      return type;
    },
    rename: async ({ id, name }: { id: string; name: string }) => {
      await reachable();
      signedIn();
      const type = vault.types.find((candidate) => candidate.id === id);
      if (!type) throw defined("NOT_FOUND", "This type no longer exists.");
      const trimmed = name.trim();
      if (vault.types.some((other) => other !== type && foldName(other.name) === foldName(trimmed))) {
        throw defined("CONFLICT", "This type already exists.");
      }
      type.name = trimmed;
      for (const document of vault.documents) if (document.type.id === id) document.type = { ...type };
      return { ...type };
    },
    remove: async ({ id }: { id: string }) => {
      await reachable();
      signedIn();
      if (!vault.types.some((type) => type.id === id))
        throw defined("NOT_FOUND", "This type no longer exists.");
      if (vault.documents.some((document) => document.type.id === id)) {
        throw defined("CONFLICT", "Documents still have this type. Give them another type first.");
      }
      vault.types = vault.types.filter((type) => type.id !== id);
    },
  },
  tags: {
    list: async () => {
      await reachable();
      signedIn();
      const names = new Map(
        vault.documents.flatMap((document) => document.tags).map((tag) => [foldName(tag), tag]),
      );
      return [...names.values()].sort((a, b) => byName({ name: a }, { name: b }));
    },
  },
  documents: {
    list: async (input: DocumentFilter & { cursor?: string; limit?: number } = {}) => {
      await reachable();
      signedIn();
      const documents = filtered(input);
      const terms = wordsOf(input.q ?? "");
      const limit = input.limit ?? 48;
      const start = input.cursor ? documents.findIndex((document) => document.id === input.cursor) + 1 : 0;
      const page = documents.slice(start, start + limit);
      const more = start + limit < documents.length;
      return {
        items: page.map((document) => summaryOf(document, terms)),
        nextCursor: more ? (page.at(-1)?.id ?? null) : null,
      };
    },
    facets: async (input: DocumentFilter = {}): Promise<DocumentFacets> => {
      await reachable();
      signedIn();
      const everyone = filtered(input, "person");
      const persons = countBy(everyone, (document) => document.persons.map((person) => person.id));
      const types = countBy(filtered(input, "type"), (document) => [document.type.id]);
      const tags = countBy(filtered(input, "tag"), (document) => document.tags);
      const years = countBy(filtered(input, "year"), (document) =>
        document.date ? [document.date.slice(0, 4)] : [],
      );
      const mostUsedFirst = (a: { name: string; count: number }, b: { name: string; count: number }) =>
        b.count - a.count || byName(a, b);
      return {
        total: everyone.length,
        persons: vault.persons
          .map(({ id, name }) => ({ id, name, count: persons.get(id) ?? 0 }))
          .sort(byName),
        types: vault.types
          .flatMap((type) => (types.has(type.id) ? [{ ...type, count: types.get(type.id) ?? 0 }] : []))
          .sort(mostUsedFirst),
        tags: [...tags].map(([name, count]) => ({ name, count })).sort(mostUsedFirst),
        years: [...years]
          .map(([year, count]) => ({ year: Number(year), count }))
          .sort((a, b) => b.year - a.year),
      };
    },
    get: async ({ id }: { id: string }) => {
      await reachable();
      signedIn();
      return documentById(id);
    },
    create: async (input: NewDocument) => {
      await reachable();
      return saveDocument(signedIn().id, input);
    },
    text: async ({ id }: { id: string }) => {
      await reachable();
      signedIn();
      return storedDocument(id).text;
    },
    update: async ({ id, ...changes }: { id: string } & DocumentChanges) => {
      await reachable();
      signedIn();
      const document = storedDocument(id);
      const persons =
        changes.personIds && personsNamed(changes.personIds, "This person is no longer in the vault.");
      const type =
        changes.typeId === undefined
          ? null
          : vault.types.find((candidate) => candidate.id === changes.typeId);
      if (type === undefined) throw defined("NOT_FOUND", "This type no longer exists.");
      if (changes.title !== undefined) document.title = changes.title.trim();
      if (persons) document.persons = persons;
      if (type) document.type = { ...type };
      if (changes.date !== undefined) document.date = changes.date;
      if (changes.tags) document.tags = [...changes.tags].sort((a, b) => byName({ name: a }, { name: b }));
      return documentById(id);
    },
    addFiles: async ({ id, fileIds }: { id: string; fileIds: string[] }) => {
      await reachable();
      signedIn();
      const document = storedDocument(id);
      if (document.fileIds.length + fileIds.length > MAX_FILES_PER_DOCUMENT) {
        throw defined("CONFLICT", `A document holds up to ${MAX_FILES_PER_DOCUMENT} files.`);
      }
      for (const fileId of fileIds) {
        const file = vault.files.get(fileId);
        if (file?.documentId !== null) throw defined("NOT_FOUND", "A file is no longer uploaded.");
        file.documentId = id;
        if (PREVIEWED.test(file.name)) Object.assign(file, { preview: "pending", text: "pending" });
      }
      document.fileIds.push(...fileIds);
      return documentById(id);
    },
    reorderFiles: async ({ id, fileIds }: { id: string; fileIds: string[] }) => {
      await reachable();
      signedIn();
      const document = storedDocument(id);
      if ([...fileIds].sort().join() !== [...document.fileIds].sort().join()) {
        throw defined("CONFLICT", "The files of this document changed meanwhile. Reload and try again.");
      }
      document.fileIds = [...fileIds];
      return documentById(id);
    },
    removeFile: async ({ id, fileId }: { id: string; fileId: string }) => {
      await reachable();
      signedIn();
      const document = storedDocument(id);
      if (!document.fileIds.includes(fileId))
        throw defined("NOT_FOUND", "This file is no longer in the document.");
      if (document.fileIds.length === 1) {
        throw defined("CONFLICT", "A document keeps at least one file. Delete the document instead.");
      }
      document.fileIds = document.fileIds.filter((candidate) => candidate !== fileId);
      vault.files.delete(fileId);
      return documentById(id);
    },
    remove: async ({ id }: { id: string }) => {
      await reachable();
      signedIn();
      const document = storedDocument(id);
      for (const fileId of document.fileIds) vault.files.delete(fileId);
      vault.documents = vault.documents.filter((candidate) => candidate !== document);
    },
  },
  apiKey: {
    get: async () => {
      await reachable();
      adminOnly();
      return { key: vault.apiKey };
    },
    generate: async () => {
      await reachable();
      adminOnly();
      vault.apiKey = `dv_test-key-${nextId++}`;
      return { key: vault.apiKey };
    },
  },
};

export const api = fakeApi as unknown as ApiClient;

export const auth = {
  async signIn(email: string, password: string): Promise<SignInResult> {
    await reachable();
    if (vault.rateLimitedFor > 0)
      return { ok: false, reason: "too-many-attempts", retryAfterSeconds: vault.rateLimitedFor };
    const person = findByEmail(email);
    if (person?.signIn?.password !== password) return { ok: false, reason: "wrong-credentials" };
    vault.signedInId = person.id;
    return { ok: true };
  },
  async signOut(): Promise<void> {
    await reachable();
    vault.signedInId = undefined;
  },
};

export const uploads = {
  async send(file: File, options: UploadOptions = {}): Promise<UploadedFile> {
    await reachable();
    signedIn();
    options.onProgress?.(0.5);
    if (vault.holdUploads) {
      await new Promise<void>((resolve, reject) => {
        releaseHeld.push(resolve);
        options.signal?.addEventListener("abort", () =>
          reject(new DOMException("The upload was stopped.", "AbortError")),
        );
      });
    }
    if (vault.refuseUploadsWith) throw new UploadFailed(vault.refuseUploadsWith);
    options.onProgress?.(1);
    const uploaded = fakeFile(file.name, file.size);
    vault.files.set(uploaded.id, { ...uploaded, preview: "none", pages: 0, text: "none", documentId: null });
    return uploaded;
  },
};
