import { type DocType, foldName, type Person } from "@document-vault/contract";
import { ORPCError } from "@orpc/client";
import { createMemo, createSignal } from "solid-js";
import { api } from "./api";
import { errorMessage } from "./errors";

interface Named {
  id: string;
  name: string;
}

/**
 * What a document's details choose from, on the add screen and on a saved
 * document: persons and types, and the size limit for its files. Persons and
 * types added while filling in the details join their lists at once.
 */
export function createChoices() {
  const info = createMemo(() => api.system.info());
  const savedPersons = createMemo(() => api.persons.list());
  const savedTypes = createMemo(() => api.types.list());
  const [addedPersons, setAddedPersons] = createSignal<Person[]>([]);
  const [addedTypes, setAddedTypes] = createSignal<DocType[]>([]);

  const persons = createMemo(() => joined(savedPersons(), addedPersons()));
  const types = createMemo(() => joined(savedTypes(), addedTypes()));

  return {
    maxUploadBytes: () => info().maxUploadBytes,
    persons,
    types,
    /** Adds a person and resolves with its id. A name already there, in any case, resolves with that one. */
    addPerson: (name: string) =>
      addNamed(
        name,
        persons,
        () => api.persons.create({ name }),
        (person) => setAddedPersons((list) => [...list, person]),
      ),
    addType: (name: string) =>
      addNamed(
        name,
        types,
        () => api.types.create({ name }),
        (type) => setAddedTypes((list) => [...list, type]),
      ),
  };
}

async function addNamed<T extends Named>(
  name: string,
  list: () => readonly T[],
  create: () => Promise<T>,
  remember: (item: T) => void,
): Promise<string> {
  const existing = () => list().find((item) => foldName(item.name) === foldName(name.trim()));
  try {
    const created = await create();
    remember(created);
    return created.id;
  } catch (error) {
    // The name is in the list already, in another case: choose that one.
    const found = error instanceof ORPCError && error.code === "CONFLICT" ? existing() : undefined;
    if (found) return found.id;
    throw new Error(errorMessage(error));
  }
}

function joined<T extends Named>(saved: readonly T[], added: readonly T[]): T[] {
  const ids = new Set(saved.map((item) => item.id));
  return [...saved, ...added.filter((item) => !ids.has(item.id))].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

export type Choices = ReturnType<typeof createChoices>;
