import { RPCHandler } from "@orpc/server/fetch";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { Logger } from "./platform/logger";
import { webAppRoutes } from "./platform/web-app";
import { createRouter } from "./router";

export interface AppDeps {
  version: string;
  logger: Logger;
  /** Folder of the built web app. Left out in development, where Vite serves it. */
  webDir?: string | undefined;
}

/**
 * Builds the whole HTTP app from its dependencies. main.ts calls it with real
 * ones; tests call it with temporary ones and send requests with app.request().
 */
export function createApp(deps: AppDeps): Hono {
  const app = new Hono();
  const rpcHandler = new RPCHandler(createRouter({ version: deps.version }));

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
      // HSTS is sent only on requests that reached us over HTTPS, which needs
      // the proxy trust settings (TRUST_PROXY). It lands with sign-in.
      strictTransportSecurity: false,
    }),
  );

  app.get("/healthz", (c) => c.json({ status: "ok" }));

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
