import type { Member, NewAccount, PersonDetails, SignInDetails } from "@document-vault/contract";
import { isAPIError } from "better-auth/api";
import type { Db } from "../../platform/db";
import {
  createPerson,
  findPerson,
  findPersonByUserId,
  listPersonRecords,
  type PersonRecord,
  removePerson,
  setPersonAccount,
} from "../persons/persons.service";
import { countUsers, findUserByEmail, listUsers, type UserRow } from "./accounts.repo";
import type { Auth } from "./auth";

/**
 * Accounts use cases. An account is how a person signs in: Better Auth owns
 * passwords and sessions, the persons module owns the person, and these
 * functions keep the two together. There is one admin, created on the first
 * run, and only the admin lets people sign in, sets passwords, stops sign-in
 * and removes people. The admin always keeps their own sign-in. Everyone
 * changes their own password themselves, with their current one.
 */

export interface AccountsDeps {
  db: Db;
  auth: Auth;
  /** Keeps what holds a person's name in step when the admin renames them; see PersonsDeps. */
  onRename?: ((personId: string) => void) | undefined;
}

/** The member making a change, with the request headers that carry their session. */
export interface Actor {
  member: Member;
  headers: Headers;
}

export type AccountErrorReason =
  | "already-set-up"
  | "email-taken"
  | "not-found"
  | "no-sign-in"
  | "already-signs-in"
  | "is-admin"
  | "is-self"
  | "wrong-password";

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
 * Creates the first person and their account, the admin. It works only while
 * no account exists. If two setups race, the unique index on the admin role
 * lets only one through.
 */
export async function createAdmin(deps: AccountsDeps, input: NewAccount): Promise<Member> {
  if (!needsSetup(deps)) throw new AccountError("already-set-up");
  let user: { id: string; email: string };
  try {
    // Called without a session: Better Auth allows that on the server, for exactly this.
    ({ user } = await deps.auth.api.createUser({ body: { ...input, role: "admin" } }));
  } catch (error) {
    if (!needsSetup(deps)) throw new AccountError("already-set-up");
    throw error;
  }
  const person = createPerson(deps, input.name, user.id);
  return { id: person.id, name: person.name, email: user.email, role: "admin" };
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
  const { user } = result.response;
  const person = findPersonByUserId(deps, user.id);
  if (!person) return undefined;
  const member: Member = { id: person.id, name: person.name, email: user.email, role: roleOf(user) };
  return { member, setCookies: result.headers.getSetCookie() };
}

/** Every person, by name, with how they sign in if they do. */
export function listPeople(deps: AccountsDeps): PersonDetails[] {
  const users = new Map(listUsers(deps.db).map((user) => [user.id, user]));
  return listPersonRecords(deps).map((person) => toDetails(person, users));
}

/** Adds a person, and lets them sign in when sign-in details are given. */
export async function addPerson(
  deps: AccountsDeps,
  admin: Actor,
  input: { name: string; signIn?: SignInDetails | undefined },
): Promise<PersonDetails> {
  if (input.signIn && findUserByEmail(deps.db, input.signIn.email)) throw new AccountError("email-taken");
  const person = createPerson(deps, input.name);
  if (input.signIn) {
    try {
      await allowSignIn(deps, admin, person.id, input.signIn);
    } catch (error) {
      removePerson(deps, person.id);
      throw error;
    }
  }
  const users = new Map(listUsers(deps.db).map((user) => [user.id, user]));
  return toDetails(existing(deps, person.id), users);
}

/** Gives a person an account, with an email and a password the admin tells them. */
export async function allowSignIn(deps: AccountsDeps, admin: Actor, id: string, signIn: SignInDetails) {
  const person = existing(deps, id);
  if (person.userId) throw new AccountError("already-signs-in");
  if (findUserByEmail(deps.db, signIn.email)) throw new AccountError("email-taken");
  let userId: string;
  try {
    // Better Auth wants a name too; the vault always shows the person's.
    const { user } = await deps.auth.api.createUser({
      body: { name: person.name, ...signIn },
      headers: admin.headers,
    });
    userId = user.id;
  } catch (error) {
    if (findUserByEmail(deps.db, signIn.email)) throw new AccountError("email-taken");
    throw error;
  }
  setPersonAccount(deps, id, userId);
}

/**
 * Sets a new password for a person who forgot theirs, and signs them out
 * everywhere. The admin's own password is changed like anyone's, with the
 * current one (see changeOwnPassword).
 */
export async function setPassword(deps: AccountsDeps, admin: Actor, id: string, password: string) {
  if (id === admin.member.id) throw new AccountError("is-self");
  const userId = existing(deps, id).userId;
  if (!userId) throw new AccountError("no-sign-in");
  const headers = admin.headers;
  await deps.auth.api.setUserPassword({ body: { userId, newPassword: password }, headers });
  await deps.auth.api.revokeUserSessions({ body: { userId }, headers });
}

/**
 * Changes the signed-in member's own password, once their current one checks
 * out, and signs out their other devices. This one stays signed in.
 */
export async function changeOwnPassword(
  deps: AccountsDeps,
  member: Actor,
  passwords: { currentPassword: string; newPassword: string },
) {
  const headers = member.headers;
  try {
    await deps.auth.api.changePassword({ body: passwords, headers });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "INVALID_PASSWORD")
      throw new AccountError("wrong-password");
    throw error;
  }
  await deps.auth.api.revokeOtherSessions({ headers });
}

/**
 * Removes a person's account, which signs them out everywhere. The person
 * stays, with their documents; the database unlinks the account.
 */
export async function stopSignIn(deps: AccountsDeps, admin: Actor, id: string) {
  if (id === admin.member.id) throw new AccountError("is-admin");
  const userId = existing(deps, id).userId;
  if (userId) await deps.auth.api.removeUser({ body: { userId }, headers: admin.headers });
}

/** Removes a person who has no documents left, and their account if they have one. */
export async function removePersonAndSignIn(deps: AccountsDeps, admin: Actor, id: string) {
  if (id === admin.member.id) throw new AccountError("is-admin");
  const { userId } = existing(deps, id);
  removePerson(deps, id);
  if (userId) await deps.auth.api.removeUser({ body: { userId }, headers: admin.headers });
}

function existing(deps: AccountsDeps, id: string): PersonRecord {
  const person = findPerson(deps, id);
  if (!person) throw new AccountError("not-found");
  return person;
}

function toDetails(person: PersonRecord, users: Map<string, UserRow>): PersonDetails {
  const user = person.userId ? users.get(person.userId) : undefined;
  return {
    id: person.id,
    name: person.name,
    signIn: user ? { email: user.email, role: roleOf(user) } : null,
  };
}

/** Better Auth calls a member a "user"; the vault calls them a member. */
function roleOf(user: { role?: string | null }): Member["role"] {
  return user.role === "admin" ? "admin" : "member";
}
