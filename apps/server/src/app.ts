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
import { createRouteGuard } from "./modules/accounts/accounts.guards";
import { createAuth, type SignInLimit } from "./modules/accounts/auth";
import { authRoutes } from "./modules/accounts/auth.routes";
import { documentsRoutes } from "./modules/documents/documents.routes";
import {
  type DocumentsDeps,
  rebuildSearchIndexIfStale,
  reindexDocumentsWith,
  removeStaleUploads,
} from "./modules/documents/documents.service";
import { createJobQueue, createWorker } from "./modules/jobs/jobs.service";
import { previewJob } from "./modules/previews/previews.service";
import { statsRoutes } from "./modules/stats/stats.routes";
import type { StatsDeps } from "./modules/stats/stats.service";
import { textJob } from "./modules/text/text.service";
import { type ClientEnv, isAllowedOrigin, readClient, type TrustProxy } from "./platform/client";
import type { Db } from "./platform/db";
import type { Logger } from "./platform/logger";
import type { PreviewTools } from "./platform/preview-tools";
import { createStorage } from "./platform/storage";
import type { TextTools } from "./platform/text-tools";
import { webAppRoutes } from "./platform/web-app";
import { createRouter } from "./router";

export interface AppDeps {
  version: string;
  logger: Logger;
  /** The migrated database. */
  db: Db;
  /** The data folder, where originals, previews and uploads in progress live beside the database. */
  dataDir: string;
  /** The largest file accepted, in bytes. */
  maxUploadBytes: number;
  /** poppler and libheif, or a fake in tests. */
  previewTools: PreviewTools;
  /** poppler and Tesseract, or a fake in tests. */
  textTools: TextTools;
  /** Signs session cookies, and the API key is worked out from it; generated into the data folder on first start. */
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

/** Work the vault does on its own, outside any request. */
export interface Background {
  /**
   * Brings the search index up to date if it fell behind, starts the job
   * worker, and removes unclaimed uploads now and every hour.
   */
  start(): void;
  stop(): Promise<void>;
  /** Runs every job due at `now`, such as previews and reading text; returns how many ran. */
  runJobs(now?: number): Promise<number>;
  /** Removes uploads no document claimed within a day; returns how many. */
  removeStaleUploads(now?: number): Promise<number>;
}

export interface Vault {
  /** The HTTP app: the web app, the API and the byte routes. */
  app: Hono<ClientEnv>;
  background: Background;
}

/** How often unclaimed uploads are looked for. */
const CLEAN_UP_EVERY_MS = 60 * 60 * 1000;

/**
 * Builds the whole vault from its dependencies. main.ts calls it with real
 * ones and starts the background work; tests call it with temporary ones,
 * send requests with app.request() and run jobs when they choose.
 * Bun passes the connection's address as `socketAddress` in the app's env.
 */
export function createApp(deps: AppDeps): Vault {
  const auth = createAuth({
    db: deps.db,
    secret: deps.authSecret,
    logger: deps.logger,
    signInLimit: deps.signInLimit,
  });
  const storage = createStorage(deps.dataDir);
  const jobs = createJobQueue(deps.db);
  const documents: DocumentsDeps = { db: deps.db, storage, jobs, maxUploadBytes: deps.maxUploadBytes };
  // A person's and a type's names are in their documents' search entries.
  const accounts = {
    db: deps.db,
    auth,
    onRename: (personId: string) => reindexDocumentsWith(documents, { personId }),
  };
  const docTypes = {
    db: deps.db,
    onRename: (typeId: string) => reindexDocumentsWith(documents, { typeId }),
  };
  const stats: StatsDeps = {
    db: deps.db,
    documents,
    secret: deps.authSecret,
    allowedOrigins: deps.allowedOrigins,
  };
  const worker = createWorker({
    queue: jobs,
    logger: deps.logger,
    handlers: {
      preview: previewJob({ documents, storage, tools: deps.previewTools }),
      text: textJob({ documents, storage, tools: deps.textTools, previewTools: deps.previewTools }),
    },
  });
  const router = createRouter({
    db: deps.db,
    system: { version: deps.version, maxUploadBytes: deps.maxUploadBytes },
    accounts,
    docTypes,
    documents,
    stats,
  });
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

  // Before the address check below: it answers dashboards on any address, as only the key opens it.
  app.route("/", statsRoutes(stats));

  const knownAddressOnly = createMiddleware<ClientEnv>(async (c, next) => {
    const { origin } = c.var.client;
    if (isAllowedOrigin(origin, deps.allowedOrigins)) return next();
    deps.logger.warn("refused an API request to an address that is not PUBLIC_URL or LOCAL_URL", { origin });
    return c.json({ error: "UNKNOWN_ADDRESS" }, 421);
  });
  app.use("/api/*", knownAddressOnly);
  app.use("/rpc/*", knownAddressOnly);

  app.route("/api/auth", authRoutes(auth));
  app.route("/api", documentsRoutes(documents, createRouteGuard(accounts)));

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

  let cleanUpTimer: ReturnType<typeof setInterval> | undefined;
  const cleanUp = async (now?: number) => {
    const removed = await removeStaleUploads(documents, now);
    if (removed > 0) deps.logger.info("removed uploads no document claimed within a day", { removed });
    return removed;
  };

  const background: Background = {
    start() {
      const indexed = rebuildSearchIndexIfStale(documents);
      if (indexed > 0) deps.logger.info("rebuilt the search index", { documents: indexed });
      worker.start();
      const run = () =>
        cleanUp().catch((error) => deps.logger.error("cleaning up uploads failed", { error: String(error) }));
      void run();
      cleanUpTimer = setInterval(run, CLEAN_UP_EVERY_MS);
    },
    async stop() {
      clearInterval(cleanUpTimer);
      await worker.stop();
    },
    runJobs: (now) => worker.runDue(now),
    removeStaleUploads: cleanUp,
  };

  return { app, background };
}

function markCookiesSecure(headers: Headers): void {
  const cookies = headers.getSetCookie();
  if (cookies.length === 0) return;
  headers.delete("Set-Cookie");
  for (const cookie of cookies) {
    headers.append("Set-Cookie", /;\s*secure(;|$)/i.test(cookie) ? cookie : `${cookie}; Secure`);
  }
}
