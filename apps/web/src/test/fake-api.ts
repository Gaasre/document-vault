import {
  type ApiClient,
  type DocType,
  type Document,
  type DocumentFile,
  type DocumentSummary,
  foldName,
  type Member,
  type NewAccount,
  type NewDocument,
  type Person,
  type Role,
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

interface Account extends Member {
  password: string;
}

interface StoredDocument extends Omit<Document, "files"> {
  fileIds: string[];
}

const DEFAULT_TYPES = ["Invoice", "Contract", "ID", "Payslip", "Tax", "Medical", "Insurance", "Other"];

export const vault = {
  accounts: [] as Account[],
  signedInId: undefined as string | undefined,
  /** Seconds to wait before another sign-in, as the server's rate limit answers. */
  rateLimitedFor: 0,
  /** Makes the next calls fail as if the server could not be reached. */
  unreachable: false,
  maxUploadBytes: 95 * 1024 * 1024,
  persons: [] as Person[],
  types: [] as DocType[],
  /** Every file uploaded, saved in a document or not, by id. */
  files: new Map<string, DocumentFile & { documentId: string | null }>(),
  documents: [] as StoredDocument[],
  /** Uploads fail with this message, as when the vault refuses a file. */
  refuseUploadsWith: undefined as string | undefined,
  /** Uploads wait half sent until `releaseUploads()`. */
  holdUploads: false,
};

let nextId = 1;
let releaseHeld: (() => void)[] = [];

export function resetVault() {
  vault.accounts = [];
  vault.signedInId = undefined;
  vault.rateLimitedFor = 0;
  vault.unreachable = false;
  vault.maxUploadBytes = 95 * 1024 * 1024;
  vault.persons = [];
  vault.types = DEFAULT_TYPES.map((name) => ({ id: `type-${name.toLowerCase()}`, name }));
  vault.files = new Map();
  vault.documents = [];
  vault.refuseUploadsWith = undefined;
  vault.holdUploads = false;
  releaseHeld = [];
  nextId = 1;
}

resetVault();

/** Lets held uploads finish. */
export function releaseUploads() {
  vault.holdUploads = false;
  for (const release of releaseHeld.splice(0)) release();
}

export function addPerson(name: string): Person {
  const person = { id: `person-${nextId++}`, name };
  vault.persons.push(person);
  return person;
}

/**
 * Puts a saved document in the vault directly, as if it had been added
 * earlier. Its files' previews are ready unless the test says otherwise.
 */
export function addDocument(
  details: Partial<Omit<NewDocument, "fileIds">> & { title: string },
  files: Partial<DocumentFile>[] = [{}],
): Document {
  const person = vault.persons.find((candidate) => candidate.id === details.personId) ?? vault.persons[0];
  if (!person) throw new Error("add a person first");
  const fileIds = files.map((file) => {
    const stored = {
      ...fakeFile(file.name ?? "scan.pdf", 2048),
      preview: "ready" as const,
      pages: 1,
      ...file,
    };
    vault.files.set(stored.id, { ...stored, documentId: null });
    return stored.id;
  });
  return saveDocument(vault.signedInId ?? vault.accounts[0]?.id ?? "", {
    title: details.title,
    personId: person.id,
    typeId: details.typeId ?? "type-contract",
    date: details.date ?? null,
    tags: details.tags ?? [],
    fileIds,
  });
}

/** Makes every pending preview ready, as the vault's background work would, with this many pages each. */
export function finishPreviews(pages = 1) {
  for (const file of vault.files.values()) {
    if (file.preview === "pending") Object.assign(file, { preview: "ready", pages });
  }
}

/** Puts an account in the vault directly, as if it had been created earlier. */
export function addAccount(account: NewAccount, role: Role): Member {
  const created: Account = {
    ...account,
    email: account.email.trim().toLowerCase(),
    id: `account-${nextId++}`,
    role,
    createdAt: new Date(Date.UTC(2026, 11, 1, 12, nextId)),
  };
  vault.accounts.push(created);
  return toMember(created);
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

function toMember({ password: _password, ...member }: Account): Member {
  return member;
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
  const person = vault.persons.find((candidate) => candidate.id === input.personId);
  if (!person) throw defined("NOT_FOUND", "This person is no longer in the vault. Choose another one.");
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
  }
  vault.documents.unshift({
    id,
    title: input.title.trim(),
    date: input.date,
    person,
    type,
    tags: [...input.tags].sort((a, b) => byName({ name: a }, { name: b })),
    createdAt: new Date(Date.UTC(2026, 11, 1, 12, nextId)),
    addedBy: vault.accounts.find((account) => account.id === memberId)?.name ?? null,
    fileIds: [...input.fileIds],
  });
  return documentById(id);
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
  const document = vault.documents.find((candidate) => candidate.id === id);
  if (!document) throw defined("NOT_FOUND", "This document is no longer in the vault.");
  const { fileIds: _fileIds, ...fields } = document;
  return { ...fields, files: filesOf(document) };
}

function summaryOf(document: StoredDocument): DocumentSummary {
  const { fileIds: _fileIds, addedBy: _addedBy, ...fields } = document;
  const files = filesOf(document);
  const [cover] = files;
  if (!cover) throw new Error(`document ${document.id} has no files`);
  return { ...fields, cover, fileCount: files.length };
}

function findByEmail(email: string) {
  return vault.accounts.find((account) => account.email === email.trim().toLowerCase());
}

function signedIn(): Account {
  const account = vault.accounts.find((candidate) => candidate.id === vault.signedInId);
  if (!account) throw defined("UNAUTHORIZED", "Sign in to continue.");
  return account;
}

function adminOnly() {
  if (signedIn().role !== "admin") throw defined("FORBIDDEN", "Only the admin can do this.");
}

function existing(id: string): Account {
  const account = vault.accounts.find((candidate) => candidate.id === id);
  if (!account) throw defined("NOT_FOUND", "This account no longer exists.");
  return account;
}

const fakeApi = {
  system: {
    info: async () => ({ name: "Document Vault", version: "1.2.3", maxUploadBytes: vault.maxUploadBytes }),
  },
  setup: {
    status: async () => {
      await reachable();
      return { needsSetup: vault.accounts.length === 0 };
    },
    createAdmin: async (input: NewAccount) => {
      await reachable();
      if (vault.accounts.length > 0) throw defined("CONFLICT", "This vault is already set up.");
      return addAccount(input, "admin");
    },
  },
  me: {
    get: async () => {
      await reachable();
      return toMember(signedIn());
    },
  },
  members: {
    list: async () => {
      await reachable();
      adminOnly();
      return vault.accounts.map(toMember);
    },
    create: async (input: NewAccount) => {
      await reachable();
      adminOnly();
      if (findByEmail(input.email)) throw defined("CONFLICT", "An account with this email already exists.");
      return addAccount(input, "member");
    },
    setPassword: async ({ id, password }: { id: string; password: string }) => {
      await reachable();
      adminOnly();
      existing(id).password = password;
    },
    remove: async ({ id }: { id: string }) => {
      await reachable();
      adminOnly();
      const account = existing(id);
      if (account.role === "admin") throw defined("FORBIDDEN", "The admin's own account cannot be removed.");
      vault.accounts = vault.accounts.filter((candidate) => candidate !== account);
    },
  },
  persons: {
    list: async () => {
      await reachable();
      signedIn();
      return [...vault.persons].sort(byName);
    },
    create: async ({ name }: { name: string }) => {
      await reachable();
      signedIn();
      const trimmed = name.trim();
      if (vault.persons.some((person) => foldName(person.name) === foldName(trimmed))) {
        throw defined("CONFLICT", "This person is already in the vault.");
      }
      return addPerson(trimmed);
    },
  },
  types: {
    list: async () => {
      await reachable();
      signedIn();
      return [...vault.types].sort(byName);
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
    list: async (input: { cursor?: string; limit?: number } = {}) => {
      await reachable();
      signedIn();
      const limit = input.limit ?? 48;
      const start = input.cursor
        ? vault.documents.findIndex((document) => document.id === input.cursor) + 1
        : 0;
      const page = vault.documents.slice(start, start + limit);
      const more = start + limit < vault.documents.length;
      return { items: page.map(summaryOf), nextCursor: more ? (page.at(-1)?.id ?? null) : null };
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
  },
};

export const api = fakeApi as unknown as ApiClient;

export const auth = {
  async signIn(email: string, password: string): Promise<SignInResult> {
    await reachable();
    if (vault.rateLimitedFor > 0)
      return { ok: false, reason: "too-many-attempts", retryAfterSeconds: vault.rateLimitedFor };
    const account = findByEmail(email);
    if (!account || account.password !== password) return { ok: false, reason: "wrong-credentials" };
    vault.signedInId = account.id;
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
    vault.files.set(uploaded.id, { ...uploaded, preview: "none", pages: 0, documentId: null });
    return uploaded;
  },
};
