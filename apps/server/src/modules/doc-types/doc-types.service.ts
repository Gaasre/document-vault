import { type DocType, foldName } from "@document-vault/contract";
import { type Db, inTransaction } from "../../platform/db";
import {
  type DocTypeRow,
  deleteDocTypeRow,
  findDocTypeRow,
  findDocTypeRows,
  insertDocType,
  listDocTypeRows,
  renameDocTypeRow,
} from "./doc-types.repo";

/**
 * Document type use cases. The list starts with the defaults the first
 * migration adds; members add their own, rename them, and remove those no
 * document has. Two types never share a name, ignoring case.
 */

export interface DocTypesDeps {
  db: Db;
  /**
   * Runs inside a rename's transaction, so what holds a type's name, such as
   * the search index, changes with it.
   */
  onRename?: ((typeId: string) => void) | undefined;
}

export class DocTypeError extends Error {
  constructor(readonly reason: "name-taken" | "not-found" | "in-use") {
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

export function renameDocType(deps: DocTypesDeps, id: string, name: string): DocType {
  return inTransaction(deps.db, () => {
    if (!findDocTypeRow(deps.db, id)) throw new DocTypeError("not-found");
    const row = renameDocTypeRow(deps.db, id, name, foldName(name));
    if (!row) throw new DocTypeError("name-taken");
    deps.onRename?.(id);
    return toDocType(row);
  });
}

export function removeDocType(deps: DocTypesDeps, id: string): void {
  if (!findDocTypeRow(deps.db, id)) throw new DocTypeError("not-found");
  if (!deleteDocTypeRow(deps.db, id)) throw new DocTypeError("in-use");
}

function toDocType(row: DocTypeRow): DocType {
  return { id: row.id, name: row.name };
}

function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}
