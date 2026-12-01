import { AUTH_ERRORS, type Member } from "@document-vault/contract";
import { ORPCError } from "@orpc/server";
import { createMiddleware } from "hono/factory";
import { os, type RequestContext } from "../../orpc";
import type { ClientEnv } from "../../platform/client";
import { type AccountsDeps, findSignedInMember } from "./accounts.service";

/**
 * Middleware every feature router puts in front of its procedures: `signedIn`
 * for anything a member does, `adminOnly` for managing accounts. Both add the
 * signed-in member to the procedure's context.
 */
export function createAuthGuards(deps: AccountsDeps) {
  async function authenticate(context: RequestContext): Promise<Member> {
    const found = await findSignedInMember(deps, context.reqHeaders ?? new Headers());
    if (!found) throw new ORPCError("UNAUTHORIZED", AUTH_ERRORS.UNAUTHORIZED);
    for (const cookie of found.setCookies) context.resHeaders?.append("set-cookie", cookie);
    return found.member;
  }

  const signedIn = os.middleware(async ({ context, next }) => {
    const member = await authenticate(context);
    return next({ context: { member } });
  });

  const adminOnly = os.middleware(async ({ context, next }) => {
    const member = await authenticate(context);
    if (member.role !== "admin") throw new ORPCError("FORBIDDEN", AUTH_ERRORS.FORBIDDEN);
    return next({ context: { member } });
  });

  return { signedIn, adminOnly };
}

export type AuthGuards = ReturnType<typeof createAuthGuards>;

/** Hono's environment for plain HTTP routes behind sign-in: the client, and the member it is signed in as. */
export interface MemberEnv {
  Bindings: ClientEnv["Bindings"];
  Variables: ClientEnv["Variables"] & { member: Member };
}

/**
 * The same check for the plain HTTP routes that carry bytes, such as uploads
 * and downloads: 401 without a session, else the member is in `c.var.member`.
 */
export function createRouteGuard(deps: AccountsDeps) {
  return createMiddleware<MemberEnv>(async (c, next) => {
    const found = await findSignedInMember(deps, c.req.raw.headers);
    if (!found) return c.json({ error: "UNAUTHORIZED", message: AUTH_ERRORS.UNAUTHORIZED.message }, 401);
    c.set("member", found.member);
    await next();
    for (const cookie of found.setCookies) c.res.headers.append("set-cookie", cookie);
  });
}

export type RouteGuard = ReturnType<typeof createRouteGuard>;
