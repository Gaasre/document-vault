import type { NewAccount } from "@document-vault/contract";
import { action, createMemo, refresh } from "solid-js";
import { api } from "../../lib/api";

/** The household's accounts, for the admin, and the changes the admin can make to them. */
export function createMembers() {
  const members = createMemo(() => api.members.list());

  const add = action(function* (account: NewAccount) {
    yield api.members.create(account);
    refresh(members);
  });

  const setPassword = action(function* (id: string, password: string) {
    yield api.members.setPassword({ id, password });
  });

  const remove = action(function* (id: string) {
    yield api.members.remove({ id });
    refresh(members);
  });

  return { members, add, setPassword, remove };
}
