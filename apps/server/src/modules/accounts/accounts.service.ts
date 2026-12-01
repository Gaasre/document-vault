import type { Member, NewAccount } from "@document-vault/contract";
import type { Db } from "../../platform/db";
import { countUsers, findUserByEmail, findUserById, listUsers } from "./accounts.repo";
import type { Auth } from "./auth";

/**
 * Accounts use cases. Better Auth owns passwords and sessions; these functions
 * own the household rules around them: one admin, created on the first run;
 * only the admin creates accounts, sets new passwords and removes accounts;
 * and the admin's own account cannot be removed.
 */

export interface AccountsDeps {
  db: Db;
  auth: Auth;
}

/** The admin making a change, with the request headers that carry their session. */
export interface Actor {
  member: Member;
  headers: Headers;
}

export type AccountErrorReason = "already-set-up" | "email-taken" | "not-found" | "admin-cannot-be-removed";

export class AccountError extends Error {
  constructor(readonly reason: AccountErrorReason) {
    super(reason);
    this.name = "AccountError";
  }
}

export function needsSetup(deps: AccountsDeps): boolean {
  return countUsers(deps.db) === 0;
}

/**
 * Creates the first account, the admin. It works only while no account exists.
 * If two setups race, the unique index on the admin role lets only one through.
 */
export async function createAdmin(deps: AccountsDeps, input: NewAccount): Promise<Member> {
  if (!needsSetup(deps)) throw new AccountError("already-set-up");
  try {
    // Called without a session: Better Auth allows that on the server, for exactly this.
    const { user } = await deps.auth.api.createUser({ body: { ...input, role: "admin" } });
    return toMember(user);
  } catch (error) {
    if (!needsSetup(deps)) throw new AccountError("already-set-up");
    throw error;
  }
}

/**
 * The member a request is signed in as, or undefined. Better Auth may renew the
 * session while checking it; the cookies it sets must reach the browser.
 */
export async function findSignedInMember(
  deps: AccountsDeps,
  headers: Headers,
): Promise<{ member: Member; setCookies: string[] } | undefined> {
  const result = await deps.auth.api.getSession({ headers, returnHeaders: true });
  if (!result.response) return undefined;
  return { member: toMember(result.response.user), setCookies: result.headers.getSetCookie() };
}

/** The name of the member with this id, or undefined once their account is removed. */
export function findMemberName(deps: Pick<AccountsDeps, "db">, id: string): string | undefined {
  return findUserById(deps.db, id)?.name;
}

export function listMembers(deps: AccountsDeps): Member[] {
  return listUsers(deps.db).map(toMember);
}

export async function createMember(deps: AccountsDeps, admin: Actor, input: NewAccount): Promise<Member> {
  if (findUserByEmail(deps.db, input.email)) throw new AccountError("email-taken");
  try {
    const { user } = await deps.auth.api.createUser({ body: input, headers: admin.headers });
    return toMember(user);
  } catch (error) {
    if (findUserByEmail(deps.db, input.email)) throw new AccountError("email-taken");
    throw error;
  }
}

/**
 * Sets a new password for a member who forgot theirs, and signs them out
 * everywhere. When the admin sets their own, only their other sessions end.
 */
export async function setMemberPassword(deps: AccountsDeps, admin: Actor, id: string, password: string) {
  if (!findUserById(deps.db, id)) throw new AccountError("not-found");
  const headers = admin.headers;
  await deps.auth.api.setUserPassword({ body: { userId: id, newPassword: password }, headers });
  if (id === admin.member.id) {
    await deps.auth.api.revokeOtherSessions({ headers });
  } else {
    await deps.auth.api.revokeUserSessions({ body: { userId: id }, headers });
  }
}

/** Removes an account and its sessions. The documents it added stay with the household. */
export async function removeMember(deps: AccountsDeps, admin: Actor, id: string) {
  if (id === admin.member.id) throw new AccountError("admin-cannot-be-removed");
  if (!findUserById(deps.db, id)) throw new AccountError("not-found");
  await deps.auth.api.removeUser({ body: { userId: id }, headers: admin.headers });
}

/** Better Auth calls a member a "user"; the vault calls them a member. */
function toMember(user: {
  id: string;
  name: string;
  email: string;
  role?: string | null;
  createdAt: Date;
}): Member {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "member",
    createdAt: user.createdAt,
  };
}
