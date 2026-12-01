import { z } from "zod";
import { signedIn } from "./accounts";

/**
 * Persons: who or what a document is about, such as an adult, a child, the
 * car or the flat. A person is a label for filtering, never an account and
 * never a permission.
 */

export const PersonNameSchema = z.string().trim().min(1).max(60);

export const PersonSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export type Person = z.infer<typeof PersonSchema>;

export const persons = {
  /** Every person, by name. */
  list: signedIn.output(z.array(PersonSchema)),
  /** Adds a person, as members do while uploading. Names are unique, ignoring case. */
  create: signedIn
    .errors({ CONFLICT: { message: "This person is already in the vault." } })
    .input(z.object({ name: PersonNameSchema }))
    .output(PersonSchema),
};
