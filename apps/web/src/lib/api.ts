import {
  type ApiClient,
  fileUrls,
  UploadErrorSchema,
  type UploadedFile,
  UploadedFileSchema,
} from "@document-vault/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { SimpleCsrfProtectionLinkPlugin } from "@orpc/client/plugins";
import { UploadFailed } from "./errors";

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

export interface UploadOptions {
  /** Called as bytes leave the browser, with the share sent so far, from 0 to 1. */
  onProgress?: (sent: number) => void;
  signal?: AbortSignal;
}

/**
 * Files go to the vault's upload route, not through the API client: an
 * XMLHttpRequest reports how much has been sent, which fetch cannot yet.
 */
export const uploads = {
  send(file: File, options: UploadOptions = {}): Promise<UploadedFile> {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("PUT", fileUrls.upload(file.name));
      request.responseType = "json";
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) options.onProgress?.(event.loaded / event.total);
      };
      request.onload = () => {
        const uploaded = UploadedFileSchema.safeParse(request.response);
        if (request.status === 201 && uploaded.success) return resolve(uploaded.data);
        const refused = UploadErrorSchema.safeParse(request.response);
        reject(
          new UploadFailed(refused.success ? refused.data.message : "The vault did not take this file."),
        );
      };
      // Like fetch, a network failure is a TypeError, which errorMessage explains.
      request.onerror = () => reject(new TypeError("Failed to upload"));
      request.onabort = () => reject(new DOMException("The upload was stopped.", "AbortError"));
      options.signal?.addEventListener("abort", () => request.abort(), { once: true });
      request.send(file);
    });
  },
};
