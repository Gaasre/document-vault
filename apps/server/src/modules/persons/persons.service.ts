import { foldName, type Person } from "@document-vault/contract";
import { type Db, inTransaction } from "../../platform/db";
import {
  deletePersonRow,
  findPersonRow,
  findPersonRowByUserId,
  findPersonRows,
  insertPerson,
  listPersonRows,
  type PersonRow,
  renamePersonRow,
  setPersonUser,
} from "./persons.repo";

/**
 * Persons use cases. A person is who or what a document belongs to. Some
 * persons can sign in: they are linked to one account, which the accounts
 * module manages. Two persons never share a name, ignoring case, and a person
 * who still has documents cannot be removed.
 */

export interface PersonsDeps {
  db: Db;
  /**
   * Runs inside a rename's transaction, so what holds a person's name, such
   * as the search index, changes with it.
   */
  onRename?: ((personId: string) => void) | undefined;
}

/** A person with the account they sign in with, for the accounts module. */
export interface PersonRecord extends Person {
  userId: string | null;
}

export type PersonErrorReason = "name-taken" | "not-found" | "has-documents";

export class PersonError extends Error {
  constructor(readonly reason: PersonErrorReason) {
    super(reason);
    this.name = "PersonError";
  }
}

export function listPersons(deps: PersonsDeps): Person[] {
  return listPersonRecords(deps).map(toPerson);
}

/** Every person with their account, by name. */
export function listPersonRecords(deps: PersonsDeps): PersonRecord[] {
  return listPersonRows(deps.db).map(toRecord).sort(byName);
}

export function findPerson(deps: PersonsDeps, id: string): PersonRecord | undefined {
  const row = findPersonRow(deps.db, id);
  return row && toRecord(row);
}

/** The person who signs in with this account. */
export function findPersonByUserId(deps: PersonsDeps, userId: string): PersonRecord | undefined {
  const row = findPersonRowByUserId(deps.db, userId);
  return row && toRecord(row);
}

/** The persons with these ids, by id, for showing many documents at once. */
export function personsById(deps: PersonsDeps, ids: readonly string[]): Map<string, Person> {
  return new Map(findPersonRows(deps.db, ids).map((row) => [row.id, toPerson(row)]));
}

export function createPerson(deps: PersonsDeps, name: string, userId: string | null = null): PersonRecord {
  const row = insertPerson(deps.db, {
    id: Bun.randomUUIDv7(),
    name,
    nameKey: foldName(name),
    userId,
    createdAt: new Date(),
  });
  if (!row) throw new PersonError("name-taken");
  return toRecord(row);
}

export function renamePerson(deps: PersonsDeps, id: string, name: string) {
  inTransaction(deps.db, () => {
    if (!findPersonRow(deps.db, id)) throw new PersonError("not-found");
    if (!renamePersonRow(deps.db, id, name, foldName(name))) throw new PersonError("name-taken");
    deps.onRename?.(id);
  });
}

/** Links a person to the account they sign in with, or unlinks them with null. */
export function setPersonAccount(deps: PersonsDeps, id: string, userId: string | null) {
  setPersonUser(deps.db, id, userId);
}

export function removePerson(deps: PersonsDeps, id: string) {
  if (!findPersonRow(deps.db, id)) throw new PersonError("not-found");
  if (!deletePersonRow(deps.db, id)) throw new PersonError("has-documents");
}

function toRecord(row: PersonRow): PersonRecord {
  return { id: row.id, name: row.name, userId: row.userId };
}

function toPerson(record: Pick<PersonRecord, "id" | "name">): Person {
  return { id: record.id, name: record.name };
}

function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}
