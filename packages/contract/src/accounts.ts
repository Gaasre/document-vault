import { oc } from "@orpc/contract";
import { z } from "zod";

/**
 * Accounts: the first-run setup and the member who is signed in. An account is
 * a person who can sign in (see persons.ts); the admin manages that from the
 * People list, and each member changes their own password. Signing in and out
 * are Better Auth's own routes under /api/auth, not procedures, because they
 * set and clear the session cookie.
 */

/** Long enough to resist guessing over the internet, short enough to type on a phone. */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/** A person's name, which is also how someone who signs in is shown. */
export const NameSchema = z.string().trim().min(1).max(60);

/** Emails are compared in lowercase, as Better Auth stores them. */
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const PasswordSchema = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);

export const RoleSchema = z.enum(["admin", "member"]);

export type Role = z.infer<typeof RoleSchema>;

/** Someone signed in. The id is their person's id. */
export const MemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: RoleSchema,
});

export type Member = z.infer<typeof MemberSchema>;

export const NewAccountSchema = z.object({
  name: NameSchema,
  email: EmailSchema,
  password: PasswordSchema,
});

export type NewAccount = z.infer<typeof NewAccountSchema>;

/** What a person signs in with. */
export const SignInDetailsSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});

export type SignInDetails = z.infer<typeof SignInDetailsSchema>;

/** The errors the server's guards answer with, before a procedure runs. */
export const AUTH_ERRORS = {
  UNAUTHORIZED: { message: "Sign in to continue." },
  FORBIDDEN: { message: "Only the admin can do this." },
} as const;

/** The base of every procedure a member calls once signed in. */
export const signedIn = oc.errors({ UNAUTHORIZED: AUTH_ERRORS.UNAUTHORIZED });

/** The base of every procedure only the admin may call. */
export const adminOnly = signedIn.errors({ FORBIDDEN: AUTH_ERRORS.FORBIDDEN });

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
  /**
   * Changes their own password. It needs the current one, so a browser left
   * signed in is not enough to take the account. Their other devices are signed out.
   */
  changePassword: signedIn
    .errors({ WRONG_PASSWORD: { status: 400, message: "That is not your current password." } })
    .input(
      z.object({
        currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
        newPassword: PasswordSchema,
      }),
    )
    .output(z.void()),
};
