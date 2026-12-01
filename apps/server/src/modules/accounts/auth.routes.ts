import { Hono } from "hono";
import type { Client, ClientEnv } from "../../platform/client";
import { type Auth, CLIENT_IP_HEADER } from "./auth";

/**
 * The only Better Auth endpoints a browser can reach: signing in and signing out.
 * Everything else Better Auth offers, such as sign-up, role changes or
 * impersonation, stays unreachable; accounts are managed through the members
 * procedures, which apply the household rules. Unlisted paths fall through to
 * the API's 404.
 */
export function authRoutes(auth: Auth): Hono<ClientEnv> {
  const routes = new Hono<ClientEnv>();
  const forward = async (request: Request, client: Client) => auth.handler(await forAuth(request, client));

  routes.post("/sign-in/email", (c) => forward(c.req.raw, c.var.client));
  routes.post("/sign-out", (c) => forward(c.req.raw, c.var.client));

  return routes;
}

/**
 * The request as Better Auth should see it: addressed to the origin the browser
 * used (https behind Cloudflare, though the tunnel connects over http), so its
 * same-origin check compares like with like, and carrying the client IP that
 * the sign-in rate limit counts by.
 */
async function forAuth(request: Request, client: Client): Promise<Request> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete(CLIENT_IP_HEADER);
  if (client.ip) headers.set(CLIENT_IP_HEADER, client.ip);
  return new Request(new URL(`${url.pathname}${url.search}`, client.origin).href, {
    method: request.method,
    headers,
    // Both routes take a small JSON body.
    body: await request.arrayBuffer(),
    signal: request.signal,
  });
}
