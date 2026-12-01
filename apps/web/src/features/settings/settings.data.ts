import type { SignInDetails } from "@document-vault/contract";
import { action, createMemo, refresh } from "solid-js";
import { api } from "../../lib/api";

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

/** The types documents can have, and adding one. */
export function createTypes() {
  const types = createMemo(() => api.types.list());

  const add = action(function* (name: string) {
    yield api.types.create({ name });
    refresh(types);
  });

  return { types, add };
}

/** The vault's version, for the line at the bottom of Settings. */
export function createSystemInfo() {
  return createMemo(() => api.system.info());
}
