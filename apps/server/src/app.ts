import { ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import {
  RequestHeadersPlugin,
  ResponseHeadersPlugin,
  SimpleCsrfProtectionHandlerPlugin,
} from "@orpc/server/plugins";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { secureHeaders } from "hono/secure-headers";
import { createAuth, type SignInLimit } from "./modules/accounts/auth";
import { authRoutes } from "./modules/accounts/auth.routes";
import { type ClientEnv, isAllowedOrigin, readClient, type TrustProxy } from "./platform/client";
import type { Db } from "./platform/db";
import type { Logger } from "./platform/logger";
import { webAppRoutes } from "./platform/web-app";
import { createRouter } from "./router";

export interface AppDeps {
  version: string;
  logger: Logger;
  /** The migrated database. */
  db: Db;
  /** Signs session cookies; generated into the data folder on first start. */
  authSecret: string;
  /** PUBLIC_URL and LOCAL_URL, those that are set. The API answers on these, or anywhere when empty. */
  allowedOrigins: readonly string[];
  /** Whose headers carry the real client IP and scheme, when the vault sits behind a proxy. */
  trustProxy: TrustProxy;
  /** Folder of the built web app. Left out in development, where Vite serves it. */
  webDir?: string | undefined;
  /** Overrides the sign-in rate limit, for tests. */
  signInLimit?: SignInLimit | undefined;
}

/**
 * Builds the whole HTTP app from its dependencies. main.ts calls it with real
 * ones; tests call it with temporary ones and send requests with app.request().
 * Bun passes the connection's address as `socketAddress` in the app's env.
 */
export function createApp(deps: AppDeps): Hono<ClientEnv> {
  const auth = createAuth({
    db: deps.db,
    secret: deps.authSecret,
    logger: deps.logger,
    signInLimit: deps.signInLimit,
  });
  const router = createRouter({ version: deps.version, accounts: { db: deps.db, auth } });
  const rpcHandler = new RPCHandler(router, {
    plugins: [
      new RequestHeadersPlugin(),
      new ResponseHeadersPlugin(),
      // Every call must carry a header a cross-site form cannot send.
      new SimpleCsrfProtectionHandlerPlugin(),
    ],
    interceptors: [
      // Expected errors (UNAUTHORIZED, CONFLICT…) are ORPCErrors; anything else is a bug worth a log line.
      onError((error) => {
        if (error instanceof ORPCError) return;
        deps.logger.error("procedure failed", {
          error: error instanceof Error ? (error.stack ?? error.message) : String(error),
        });
      }),
    ],
  });

  const app = new Hono<ClientEnv>();

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      referrerPolicy: "no-referrer",
      // Sent below, and only on requests that reached the vault over HTTPS.
      strictTransportSecurity: false,
    }),
  );

  app.use(async (c, next) => {
    const client = readClient(c.req.raw, c.env?.socketAddress, deps.trustProxy);
    c.set("client", client);
    await next();
    // Cookies stay usable on the plain-HTTP local address, and get Secure on HTTPS (ADR 17).
    if (client.https) {
      c.res.headers.set("Strict-Transport-Security", "max-age=31536000");
      markCookiesSecure(c.res.headers);
    }
  });

  app.get("/healthz", (c) => c.json({ status: "ok" }));

  const knownAddressOnly = createMiddleware<ClientEnv>(async (c, next) => {
    const { origin } = c.var.client;
    if (isAllowedOrigin(origin, deps.allowedOrigins)) return next();
    deps.logger.warn("refused an API request to an address that is not PUBLIC_URL or LOCAL_URL", { origin });
    return c.json({ error: "UNKNOWN_ADDRESS" }, 421);
  });
  app.use("/api/*", knownAddressOnly);
  app.use("/rpc/*", knownAddressOnly);

  app.route("/api/auth", authRoutes(auth));

  app.use("/rpc/*", async (c, next) => {
    const { matched, response } = await rpcHandler.handle(c.req.raw, { prefix: "/rpc", context: {} });
    if (matched) return c.newResponse(response.body, response);
    await next();
  });

  // Unknown API paths are errors, never the web app's index.html.
  app.all("/rpc/*", (c) => c.json({ error: "NOT_FOUND" }, 404));
  app.all("/api/*", (c) => c.json({ error: "NOT_FOUND" }, 404));

  if (deps.webDir) app.route("/", webAppRoutes(deps.webDir));

  app.onError((error, c) => {
    deps.logger.error("unhandled error", { path: c.req.path, error: String(error) });
    return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
  });

  return app;
}

function markCookiesSecure(headers: Headers): void {
  const cookies = headers.getSetCookie();
  if (cookies.length === 0) return;
  headers.delete("Set-Cookie");
  for (const cookie of cookies) {
    headers.append("Set-Cookie", /;\s*secure(;|$)/i.test(cookie) ? cookie : `${cookie}; Secure`);
  }
}
