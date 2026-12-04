import { STATS_PATH } from "@document-vault/contract";
import { Hono } from "hono";
import type { ClientEnv } from "../../platform/client";
import { isApiKey, readStats, type StatsDeps } from "./stats.service";

/**
 * The stats route a home dashboard polls, with the API key as a Bearer token.
 * app.ts mounts it before the check that a request is addressed to
 * PUBLIC_URL or LOCAL_URL: a dashboard often calls the vault by its container
 * name or IP address, and that check keeps out DNS rebinding, which gets
 * nowhere here without the key.
 */
export function statsRoutes(deps: StatsDeps): Hono<ClientEnv> {
  const routes = new Hono<ClientEnv>();

  routes.get(STATS_PATH, (c) => {
    const key = /^Bearer\s+(\S+)\s*$/i.exec(c.req.header("authorization") ?? "")?.[1];
    if (!key || !isApiKey(deps, key)) {
      c.header("WWW-Authenticate", "Bearer");
      return c.json({ error: "UNAUTHORIZED", message: "Send the vault's API key as a Bearer token." }, 401);
    }
    c.header("Cache-Control", "no-store");
    return c.json(readStats(deps, { now: new Date(), origin: c.var.client.origin }));
  });

  return routes;
}
