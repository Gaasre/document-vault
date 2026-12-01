import type { NewAccount } from "@document-vault/contract";
import { api, auth, type SignInResult } from "../../lib/api";

/** Creates the admin on a fresh install, then signs them in with the same details. */
export async function createAdminAndSignIn(account: NewAccount): Promise<SignInResult> {
  await api.setup.createAdmin(account);
  return auth.signIn(account.email, account.password);
}

export function signIn(email: string, password: string): Promise<SignInResult> {
  return auth.signIn(email, password);
}

/** What to tell the person when signing in did not work. */
export function signInProblem(result: Exclude<SignInResult, { ok: true }>): string {
  switch (result.reason) {
    case "wrong-credentials":
      return "That email and password do not match.";
    case "too-many-attempts":
      return `Too many tries. Wait ${result.retryAfterSeconds} seconds and try again.`;
    case "failed":
      return "Could not sign in. Try again in a moment.";
  }
}
