import { z } from "zod";
import { adminOnly, NameSchema, PasswordSchema, RoleSchema, SignInDetailsSchema, signedIn } from "./accounts";

/**
 * Persons: who or what documents belong to, such as an adult, a child, the
 * car or the flat. Some of them can also sign in, and that is all an account
 * is. A person is a filter, never a permission: everyone who signs in sees
 * every document.
 */

export const PersonSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export type Person = z.infer<typeof PersonSchema>;

/** A person as the admin sees them in the People list: with how they sign in, if they do. */
export const PersonDetailsSchema = PersonSchema.extend({
  signIn: z.object({ email: z.string(), role: RoleSchema }).nullable(),
});

export type PersonDetails = z.infer<typeof PersonDetailsSchema>;

const NOT_FOUND = { message: "This person is no longer in the vault." };
const NAME_TAKEN = { message: "This person is already in the vault." };
/** A second code beside CONFLICT, so a form can tell which of its fields to mark. */
const EMAIL_TAKEN = { status: 409, message: "An account with this email already exists." };

const PersonIdSchema = z.object({ id: z.string() });

export const persons = {
  /** Every person, by name. */
  list: signedIn.output(z.array(PersonSchema)),
  /** Adds a person, as members do while adding a document. Names are unique, ignoring case. */
  create: signedIn
    .errors({ CONFLICT: NAME_TAKEN })
    .input(z.object({ name: NameSchema }))
    .output(PersonSchema),
};

/** The People list in Settings, where the admin manages persons and who of them can sign in. */
export const people = {
  /** Every person, by name. */
  list: adminOnly.output(z.array(PersonDetailsSchema)),
  /** Adds a person, who can sign in when `signIn` is given. */
  create: adminOnly
    .errors({ CONFLICT: NAME_TAKEN, EMAIL_TAKEN })
    .input(z.object({ name: NameSchema, signIn: SignInDetailsSchema.optional() }))
    .output(PersonDetailsSchema),
  rename: adminOnly
    .errors({ NOT_FOUND, CONFLICT: NAME_TAKEN })
    .input(PersonIdSchema.extend({ name: NameSchema }))
    .output(z.void()),
  /** Lets a person sign in with an email and a password the admin gives them. The app sends no email. */
  allowSignIn: adminOnly
    .errors({ NOT_FOUND, CONFLICT: { message: "This person can already sign in." }, EMAIL_TAKEN })
    .input(PersonIdSchema.extend(SignInDetailsSchema.shape))
    .output(z.void()),
  /**
   * Sets a new password for someone who forgot theirs, and signs them out
   * everywhere. The admin changes their own with `me.changePassword`.
   */
  setPassword: adminOnly
    .errors({ NOT_FOUND })
    .input(PersonIdSchema.extend({ password: PasswordSchema }))
    .output(z.void()),
  /** Ends the person's sessions and their sign-in. They stay in the vault, with their documents. */
  stopSignIn: adminOnly.errors({ NOT_FOUND }).input(PersonIdSchema).output(z.void()),
  /** Removes a person who no longer has documents, and their sign-in with them. */
  remove: adminOnly
    .errors({
      NOT_FOUND,
      CONFLICT: { message: "This person still has documents, so they stay in the vault." },
    })
    .input(PersonIdSchema)
    .output(z.void()),
};
