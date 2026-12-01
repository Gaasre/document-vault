import type { ApiClient } from "@document-vault/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { SimpleCsrfProtectionLinkPlugin } from "@orpc/client/plugins";

/** The typed API client. The contract package gives it its types, so a renamed field breaks the build. */
export function createApiClient(origin: string = window.location.origin): ApiClient {
  return createORPCClient(
    new RPCLink({
      url: `${origin}/rpc`,
      // Sends the header the server requires on every call, which a cross-site form cannot.
      plugins: [new SimpleCsrfProtectionLinkPlugin()],
    }),
  );
}

export const api = createApiClient();

export type SignInResult =
  | { ok: true }
  | { ok: false; reason: "wrong-credentials" | "failed" }
  | { ok: false; reason: "too-many-attempts"; retryAfterSeconds: number };

/**
 * Signing in and out are Better Auth's own routes, not procedures, because
 * they set and clear the session cookie. The browser sends the Origin header
 * that the server checks.
 */
export const auth = {
  async signIn(email: string, password: string): Promise<SignInResult> {
    const response = await postJson("/api/auth/sign-in/email", { email, password });
    if (response.ok) return { ok: true };
    if (response.status === 401) return { ok: false, reason: "wrong-credentials" };
    if (response.status === 429) {
      const retryAfterSeconds = Number(response.headers.get("x-retry-after")) || 60;
      return { ok: false, reason: "too-many-attempts", retryAfterSeconds };
    }
    return { ok: false, reason: "failed" };
  },

  async signOut(): Promise<void> {
    const response = await postJson("/api/auth/sign-out", {});
    if (!response.ok) throw new Error(`Signing out failed with status ${response.status}.`);
  },
};

function postJson(path: string, body: unknown): Promise<Response> {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
}
