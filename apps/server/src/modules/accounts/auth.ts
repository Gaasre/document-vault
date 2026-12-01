import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@document-vault/contract";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { isAPIError } from "better-auth/api";
import { admin } from "better-auth/plugins";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import { account, session, user, verification } from "./accounts.tables";

/**
 * The header the server sets to the client IP it worked out (see platform/client.ts)
 * before a request reaches Better Auth. Any copy sent by a client is removed first.
 */
export const CLIENT_IP_HEADER = "x-vault-client-ip";

export interface SignInLimit {
  /** Length of the window, in seconds. */
  window: number;
  /** Attempts allowed per client IP within the window. */
  max: number;
}

/** Ten attempts a minute per IP, the default Vaultwarden uses for its sign-in. */
export const DEFAULT_SIGN_IN_LIMIT: SignInLimit = { window: 60, max: 10 };

export interface AuthDeps {
  db: Db;
  secret: string;
  logger: Logger;
  signInLimit?: SignInLimit | undefined;
}

/**
 * Better Auth, set up for one household: email and password only, no public
 * sign-up, sessions in the database, and the admin plugin for managing accounts.
 *
 * Two things are deliberately left to the HTTP layer in app.ts, because the vault
 * answers on two addresses (ADR 17): there is no fixed baseURL, so Better Auth
 * takes the origin from each request and only trusts calls from that same
 * origin; and cookies are not marked Secure here, but on HTTPS responses only.
 */
export function createAuth(deps: AuthDeps) {
  const signInLimit = deps.signInLimit ?? DEFAULT_SIGN_IN_LIMIT;

  return betterAuth({
    appName: "Document Vault",
    basePath: "/api/auth",
    secret: deps.secret,
    database: drizzleAdapter(deps.db, {
      provider: "sqlite",
      schema: { user, session, account, verification },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },
    session: {
      // Signed in for 30 days, renewed once a day while in use. No cookie cache:
      // every request checks the database, so a removed account is signed out at once.
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: { "/sign-in/email": signInLimit },
      customStorage: createMemoryRateLimitStorage(),
    },
    advanced: {
      // Better Auth skips its origin check under NODE_ENV=test; tests must see what production does.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      cookiePrefix: "vault",
      useSecureCookies: false,
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      database: { generateId: () => Bun.randomUUIDv7() },
    },
    onAPIError: {
      // Wrong passwords and refused origins are answered with 4xx and need no log line; anything else does.
      onError: (error) => {
        if (isAPIError(error) && error.status !== "INTERNAL_SERVER_ERROR") {
          deps.logger.debug(`auth: ${error.message}`);
          return;
        }
        deps.logger.error("auth: request failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      },
    },
    plugins: [admin()],
    telemetry: { enabled: false },
    logger: {
      level: "warn",
      log: (level, message) => {
        // Expected: the vault answers on two addresses, so baseURL is unset on purpose.
        if (message.includes("Base URL is not set")) return;
        deps.logger[level === "error" ? "error" : "warn"](`auth: ${message}`);
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * Rate limit counters for one app instance. Better Auth's built-in memory store
 * is shared by every instance in the process, which would let tests leak
 * attempts into each other. One process serves the vault, so memory is enough.
 */
function createMemoryRateLimitStorage() {
  const windows = new Map<string, { count: number; resetsAt: number }>();

  return {
    async consume(key: string, rule: { window: number; max: number }) {
      const now = Date.now();
      for (const [entryKey, entry] of windows) {
        if (entry.resetsAt <= now) windows.delete(entryKey);
      }

      const entry = windows.get(key);
      if (!entry) {
        windows.set(key, { count: 1, resetsAt: now + rule.window * 1000 });
        return { allowed: true, retryAfter: null };
      }
      if (entry.count >= rule.max) {
        return { allowed: false, retryAfter: Math.ceil((entry.resetsAt - now) / 1000) };
      }
      entry.count += 1;
      return { allowed: true, retryAfter: null };
    },
  };
}
