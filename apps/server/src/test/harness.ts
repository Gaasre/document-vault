import type { ApiClient } from "@document-vault/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { Hono } from "hono";
import { type AppDeps, createApp } from "../app";
import { silentLogger } from "../platform/logger";

/**
 * The server's main test seam: a real app with test dependencies, and the same
 * typed client the web app uses, calling it in-process with no network.
 */
export function createTestApp(overrides: Partial<AppDeps> = {}): { app: Hono; client: ApiClient } {
  const app = createApp({ version: "0.0.0-test", logger: silentLogger, ...overrides });
  const link = new RPCLink({
    url: "http://vault.test/rpc",
    fetch: (request) => Promise.resolve(app.request(request)),
  });
  return { app, client: createORPCClient(link) };
}
