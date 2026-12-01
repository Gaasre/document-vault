import { type DocType, foldName } from "@document-vault/contract";
import type { Db } from "../../platform/db";
import {
  type DocTypeRow,
  findDocTypeRow,
  findDocTypeRows,
  insertDocType,
  listDocTypeRows,
} from "./doc-types.repo";

/**
 * Document type use cases. The list starts with the defaults the first
 * migration adds; members add their own. Two types never share a name,
 * ignoring case.
 */

export interface DocTypesDeps {
  db: Db;
}

export class DocTypeError extends Error {
  constructor(readonly reason: "name-taken") {
    super(reason);
    this.name = "DocTypeError";
  }
}

export function listDocTypes(deps: DocTypesDeps): DocType[] {
  return listDocTypeRows(deps.db).map(toDocType).sort(byName);
}

export function findDocType(deps: DocTypesDeps, id: string): DocType | undefined {
  const row = findDocTypeRow(deps.db, id);
  return row && toDocType(row);
}

/** The types with these ids, by id, for showing many documents at once. */
export function docTypesById(deps: DocTypesDeps, ids: readonly string[]): Map<string, DocType> {
  return new Map(findDocTypeRows(deps.db, ids).map((row) => [row.id, toDocType(row)]));
}

export function createDocType(deps: DocTypesDeps, name: string): DocType {
  const row = insertDocType(deps.db, {
    id: Bun.randomUUIDv7(),
    name,
    nameKey: foldName(name),
    createdAt: new Date(),
  });
  if (!row) throw new DocTypeError("name-taken");
  return toDocType(row);
}

function toDocType(row: DocTypeRow): DocType {
  return { id: row.id, name: row.name };
}

function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}
