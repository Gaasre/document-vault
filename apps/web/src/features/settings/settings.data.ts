import type { SignInDetails } from "@document-vault/contract";
import { action, createMemo, refresh } from "solid-js";
import { api } from "../../lib/api";
import { refreshLibrary } from "../../lib/library-refresh";

/** The People list, for the admin, and the changes the admin can make to it. */
export function createPeople() {
  const people = createMemo(() => api.people.list());

  const add = action(function* (input: { name: string; signIn?: SignInDetails }) {
    yield api.people.create(input);
    refresh(people);
  });

  const rename = action(function* (id: string, name: string) {
    yield api.people.rename({ id, name });
    refresh(people);
  });

  const allowSignIn = action(function* (id: string, signIn: SignInDetails) {
    yield api.people.allowSignIn({ id, ...signIn });
    refresh(people);
  });

  const setPassword = action(function* (id: string, password: string) {
    yield api.people.setPassword({ id, password });
  });

  const stopSignIn = action(function* (id: string) {
    yield api.people.stopSignIn({ id });
    refresh(people);
  });

  const remove = action(function* (id: string) {
    yield api.people.remove({ id });
    refresh(people);
  });

  return { people, add, rename, allowSignIn, setPassword, stopSignIn, remove };
}

export type PeopleActions = Omit<ReturnType<typeof createPeople>, "people">;

/** Changes the signed-in member's own password; the server checks the current one. */
export const changeOwnPassword = action(function* (passwords: {
  currentPassword: string;
  newPassword: string;
}) {
  yield api.me.changePassword(passwords);
});

/** The types documents can have, how many documents have each, and the changes to them. */
export function createTypes() {
  const types = createMemo(() => api.types.list());
  const facets = createMemo(() => api.documents.facets());
  /** How many documents have the type. */
  const count = (id: string) => facets().types.find((type) => type.id === id)?.count ?? 0;

  const add = action(function* (name: string) {
    yield api.types.create({ name });
    refresh(types);
  });

  const rename = action(function* (id: string, name: string) {
    yield api.types.rename({ id, name });
    refresh(types);
    // The library shows types on its cards and in its filters.
    refreshLibrary();
  });

  const remove = action(function* (id: string) {
    yield api.types.remove({ id });
    refresh(types);
  });

  return { types, count, add, rename, remove };
}

/** The admin's API key, null until one is made, and making a new one. */
export function createApiKey() {
  const current = createMemo(() => api.apiKey.get());

  const generate = action(function* () {
    yield api.apiKey.generate();
    refresh(current);
  });

  return { key: () => current().key, generate };
}

/** The vault's version, for the line at the bottom of Settings. */
export function createSystemInfo() {
  return createMemo(() => api.system.info());
}
