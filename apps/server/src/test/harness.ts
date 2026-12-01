import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type ApiClient, fileUrls, type NewAccount, type UploadedFile } from "@document-vault/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { SimpleCsrfProtectionLinkPlugin } from "@orpc/client/plugins";
import { type AppDeps, createApp } from "../app";
import { migrateDatabase, openDatabase } from "../platform/db";
import { silentLogger } from "../platform/logger";
import { fakePreviewTools } from "./fake-preview-tools";
import { fakeTextTools } from "./fake-text-tools";

export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../migrations", import.meta.url));

/** Placeholder people for tests. Never use real names or addresses. */
export const testAdmin: NewAccount = {
  name: "Max Mustermann",
  email: "max@example.com",
  password: "correct horse battery staple",
};

export const testMember: NewAccount = {
  name: "Erika Mustermann",
  email: "erika@example.com",
  password: "erikas long passphrase",
};

/** The test member as the admin adds them to the People list: a person who can sign in. */
export const newTestMember = {
  name: testMember.name,
  signIn: { email: testMember.email, password: testMember.password },
};

/** Every test app's data folder, removed when the test run ends. */
const dataDirs: string[] = [];
process.once("exit", () => {
  for (const dir of dataDirs) rmSync(dir, { recursive: true, force: true });
});

/** Where requests come from unless a test says otherwise: the server's own machine. */
const LOCAL_ORIGIN = "http://localhost:8080";

export interface RequestOptions {
  /** Address of the client, as Bun would report the connection. */
  socketAddress?: string;
  /** Extra headers, such as a proxy's. */
  headers?: Record<string, string>;
  /** The URL origin the request is addressed to. */
  origin?: string;
}

/**
 * The server's main test seam: a real app on a real, migrated SQLite database
 * (in memory) and a temporary data folder, and the same typed client the web
 * app uses, calling it in-process with no network. Background jobs run only
 * when a test calls `runJobs()`.
 */
export function createTestApp(overrides: Partial<AppDeps> = {}) {
  const db = openDatabase(":memory:");
  migrateDatabase(db, { migrationsFolder: MIGRATIONS_FOLDER });
  const dataDir = mkdtempSync(join(tmpdir(), "vault-test-"));
  dataDirs.push(dataDir);

  const { app, background } = createApp({
    version: "0.0.0-test",
    logger: silentLogger,
    db,
    dataDir,
    maxUploadBytes: 95 * 1024 * 1024,
    previewTools: fakePreviewTools(),
    textTools: fakeTextTools(),
    authSecret: "test-secret-that-is-long-enough-for-better-auth",
    allowedOrigins: [],
    trustProxy: undefined,
    ...overrides,
  });

  /** Sends a request the way Bun would hand it to the app. */
  function request(path: string, init: RequestInit = {}, options: RequestOptions = {}) {
    const headers = new Headers(init.headers);
    for (const [name, value] of Object.entries(options.headers ?? {})) headers.set(name, value);
    return app.request(
      new URL(path, options.origin ?? LOCAL_ORIGIN),
      { ...init, headers },
      {
        socketAddress: options.socketAddress ?? "127.0.0.1",
      },
    );
  }

  /** A typed client; with a cookie, it is signed in. */
  function clientWith(cookie?: string): ApiClient {
    const link = new RPCLink({
      url: `${LOCAL_ORIGIN}/rpc`,
      headers: cookie ? { cookie } : {},
      fetch: (rpcRequest) =>
        Promise.resolve(app.request(rpcRequest, undefined, { socketAddress: "127.0.0.1" })),
      plugins: [new SimpleCsrfProtectionLinkPlugin()],
    });
    return createORPCClient(link);
  }

  /** Signs in through Better Auth's route, as the web app does. */
  function signInRequest(email: string, password: string, options: RequestOptions = {}) {
    return request(
      "/api/auth/sign-in/email",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      },
      options,
    );
  }

  /** Signs in and returns a client carrying the session, plus the cookie itself. */
  async function signIn(email: string, password: string) {
    const response = await signInRequest(email, password);
    if (!response.ok) throw new Error(`sign-in failed with ${response.status}: ${await response.text()}`);
    const cookie = sessionCookie(response);
    return { client: clientWith(cookie), cookie };
  }

  /** Runs the first-run setup with the test admin and signs in as them. */
  async function setUpAdmin(account: NewAccount = testAdmin) {
    await clientWith().setup.createAdmin(account);
    return signIn(account.email, account.password);
  }

  /** Sets up the admin, who adds a member who can sign in; returns both signed in. */
  async function setUpHousehold() {
    const admin = await setUpAdmin();
    const member = await admin.client.people.create(newTestMember);
    return { admin, member, memberSession: await signIn(testMember.email, testMember.password) };
  }

  /** Sends one file to the upload route, as the web app does. */
  function upload(cookie: string | undefined, bytes: Uint8Array | string, name: string) {
    return request(fileUrls.upload(name), {
      method: "PUT",
      headers: cookie ? { cookie } : {},
      body: bytes,
    });
  }

  /** Uploads a file that must be accepted, and returns what the server answered. */
  async function uploadFile(cookie: string, bytes: Uint8Array | string, name: string): Promise<UploadedFile> {
    const response = await upload(cookie, bytes, name);
    if (response.status !== 201)
      throw new Error(`upload failed with ${response.status}: ${await response.text()}`);
    return (await response.json()) as UploadedFile;
  }

  /** Fetches a byte route, signed in with the cookie. */
  function get(cookie: string | undefined, path: string, headers: Record<string, string> = {}) {
    return request(path, { headers: cookie ? { cookie, ...headers } : headers });
  }

  return {
    app,
    background,
    db,
    dataDir,
    request,
    upload,
    uploadFile,
    get,
    /** Runs the background jobs that are due, such as previews and reading text. */
    runJobs: (now?: number) => background.runJobs(now),
    client: clientWith(),
    clientWith,
    signInRequest,
    signIn,
    setUpAdmin,
    setUpHousehold,
  };
}

/** The "name=value" pair of the session cookie a response set, ready for a Cookie header. */
export function sessionCookie(response: Response): string {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("vault.session_token="));
  if (!cookie) throw new Error("the response set no session cookie");
  return cookie.split(";")[0] ?? "";
}
