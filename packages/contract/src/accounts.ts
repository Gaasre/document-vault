import { oc } from "@orpc/contract";
import { z } from "zod";

/**
 * Accounts: the first-run setup, the signed-in member, and the admin's list of
 * household members. Signing in and out are Better Auth's own routes under
 * /api/auth, not procedures, because they set and clear the session cookie.
 */

/** Long enough to resist guessing over the internet, short enough to type on a phone. */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

export const NameSchema = z.string().trim().min(1).max(100);

/** Emails are compared in lowercase, as Better Auth stores them. */
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const PasswordSchema = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);

export const RoleSchema = z.enum(["admin", "member"]);

export type Role = z.infer<typeof RoleSchema>;

export const MemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: RoleSchema,
  createdAt: z.date(),
});

export type Member = z.infer<typeof MemberSchema>;

export const NewAccountSchema = z.object({
  name: NameSchema,
  email: EmailSchema,
  password: PasswordSchema,
});

export type NewAccount = z.infer<typeof NewAccountSchema>;

/** The errors the server's guards answer with, before a procedure runs. */
export const AUTH_ERRORS = {
  UNAUTHORIZED: { message: "Sign in to continue." },
  FORBIDDEN: { message: "Only the admin can do this." },
} as const;

/** The base of every procedure a member calls once signed in. */
export const signedIn = oc.errors({ UNAUTHORIZED: AUTH_ERRORS.UNAUTHORIZED });

const adminOnly = signedIn.errors({ FORBIDDEN: AUTH_ERRORS.FORBIDDEN });

/** First run. Both procedures are public: they work only while no account exists. */
export const setup = {
  status: oc.output(z.object({ needsSetup: z.boolean() })),
  createAdmin: oc
    .errors({ CONFLICT: { message: "This vault is already set up." } })
    .input(NewAccountSchema)
    .output(MemberSchema),
};

/** The member who is signed in. */
export const me = {
  get: signedIn.output(MemberSchema),
};

/** The household's accounts, managed by the admin. */
export const members = {
  list: adminOnly.output(z.array(MemberSchema)),
  create: adminOnly
    .errors({ CONFLICT: { message: "An account with this email already exists." } })
    .input(NewAccountSchema)
    .output(MemberSchema),
  /** Sets a new password and ends the member's other sessions. The app sends no email. */
  setPassword: adminOnly
    .errors({ NOT_FOUND: { message: "This account no longer exists." } })
    .input(z.object({ id: z.string(), password: PasswordSchema }))
    .output(z.void()),
  /** Removes an account and ends its sessions. Its documents stay with the household. */
  remove: adminOnly
    .errors({ NOT_FOUND: { message: "This account no longer exists." } })
    .input(z.object({ id: z.string() }))
    .output(z.void()),
};
