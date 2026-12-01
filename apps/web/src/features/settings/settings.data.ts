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
