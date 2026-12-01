import { foldName, type Person } from "@document-vault/contract";
import type { Db } from "../../platform/db";
import { findPersonRow, findPersonRows, insertPerson, listPersonRows, type PersonRow } from "./persons.repo";

/**
 * Persons use cases. A person is who or what a document is about; members add
 * them while uploading. Two persons never share a name, ignoring case.
 */

export interface PersonsDeps {
  db: Db;
}

export class PersonError extends Error {
  constructor(readonly reason: "name-taken") {
    super(reason);
    this.name = "PersonError";
  }
}

export function listPersons(deps: PersonsDeps): Person[] {
  return listPersonRows(deps.db).map(toPerson).sort(byName);
}

export function findPerson(deps: PersonsDeps, id: string): Person | undefined {
  const row = findPersonRow(deps.db, id);
  return row && toPerson(row);
}

/** The persons with these ids, by id, for showing many documents at once. */
export function personsById(deps: PersonsDeps, ids: readonly string[]): Map<string, Person> {
  return new Map(findPersonRows(deps.db, ids).map((row) => [row.id, toPerson(row)]));
}

export function createPerson(deps: PersonsDeps, name: string): Person {
  const row = insertPerson(deps.db, {
    id: Bun.randomUUIDv7(),
    name,
    nameKey: foldName(name),
    createdAt: new Date(),
  });
  if (!row) throw new PersonError("name-taken");
  return toPerson(row);
}

function toPerson(row: PersonRow): Person {
  return { id: row.id, name: row.name };
}

function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}
