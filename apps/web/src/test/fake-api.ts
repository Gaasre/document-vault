import type { ApiClient, Member, NewAccount, Role } from "@document-vault/contract";
import { ORPCError } from "@orpc/client";
import type { SignInResult } from "../lib/api";

/**
 * An in-memory vault that stands in for lib/api in the web app's tests. It
 * keeps the household rules the server enforces, so pages can be tested
 * against realistic answers without a network. Tests replace lib/api with
 * this module and call `resetVault()` between runs.
 */

interface Account extends Member {
  password: string;
}

export const vault = {
  accounts: [] as Account[],
  signedInId: undefined as string | undefined,
  /** Seconds to wait before another sign-in, as the server's rate limit answers. */
  rateLimitedFor: 0,
  /** Makes the next calls fail as if the server could not be reached. */
  unreachable: false,
};

let nextId = 1;

export function resetVault() {
  vault.accounts = [];
  vault.signedInId = undefined;
  vault.rateLimitedFor = 0;
  vault.unreachable = false;
  nextId = 1;
}

/** Puts an account in the vault directly, as if it had been created earlier. */
export function addAccount(account: NewAccount, role: Role): Member {
  const created: Account = {
    ...account,
    email: account.email.trim().toLowerCase(),
    id: `account-${nextId++}`,
    role,
    createdAt: new Date(Date.UTC(2026, 11, 1, 12, nextId)),
  };
  vault.accounts.push(created);
  return toMember(created);
}

export function signInAs(email: string) {
  vault.signedInId = findByEmail(email)?.id;
}

function defined(code: string, message: string) {
  return new ORPCError(code, { defined: true, message });
}

async function reachable() {
  await Promise.resolve();
  if (vault.unreachable) throw new TypeError("Failed to fetch");
}

function toMember({ password: _password, ...member }: Account): Member {
  return member;
}

function findByEmail(email: string) {
  return vault.accounts.find((account) => account.email === email.trim().toLowerCase());
}

function signedIn(): Account {
  const account = vault.accounts.find((candidate) => candidate.id === vault.signedInId);
  if (!account) throw defined("UNAUTHORIZED", "Sign in to continue.");
  return account;
}

function adminOnly() {
  if (signedIn().role !== "admin") throw defined("FORBIDDEN", "Only the admin can do this.");
}

function existing(id: string): Account {
  const account = vault.accounts.find((candidate) => candidate.id === id);
  if (!account) throw defined("NOT_FOUND", "This account no longer exists.");
  return account;
}

const fakeApi = {
  system: {
    info: async () => ({ name: "Document Vault", version: "1.2.3" }),
  },
  setup: {
    status: async () => {
      await reachable();
      return { needsSetup: vault.accounts.length === 0 };
    },
    createAdmin: async (input: NewAccount) => {
      await reachable();
      if (vault.accounts.length > 0) throw defined("CONFLICT", "This vault is already set up.");
      return addAccount(input, "admin");
    },
  },
  me: {
    get: async () => {
      await reachable();
      return toMember(signedIn());
    },
  },
  members: {
    list: async () => {
      await reachable();
      adminOnly();
      return vault.accounts.map(toMember);
    },
    create: async (input: NewAccount) => {
      await reachable();
      adminOnly();
      if (findByEmail(input.email)) throw defined("CONFLICT", "An account with this email already exists.");
      return addAccount(input, "member");
    },
    setPassword: async ({ id, password }: { id: string; password: string }) => {
      await reachable();
      adminOnly();
      existing(id).password = password;
    },
    remove: async ({ id }: { id: string }) => {
      await reachable();
      adminOnly();
      const account = existing(id);
      if (account.role === "admin") throw defined("FORBIDDEN", "The admin's own account cannot be removed.");
      vault.accounts = vault.accounts.filter((candidate) => candidate !== account);
    },
  },
};

export const api = fakeApi as unknown as ApiClient;

export const auth = {
  async signIn(email: string, password: string): Promise<SignInResult> {
    await reachable();
    if (vault.rateLimitedFor > 0)
      return { ok: false, reason: "too-many-attempts", retryAfterSeconds: vault.rateLimitedFor };
    const account = findByEmail(email);
    if (!account || account.password !== password) return { ok: false, reason: "wrong-credentials" };
    vault.signedInId = account.id;
    return { ok: true };
  },
  async signOut(): Promise<void> {
    await reachable();
    vault.signedInId = undefined;
  },
};
