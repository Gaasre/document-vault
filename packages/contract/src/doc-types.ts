import { z } from "zod";
import { signedIn } from "./accounts";

/**
 * Document types: an editable list that starts with Invoice, Contract, ID,
 * Payslip, Tax, Medical, Insurance and Other. Members add their own, such as
 * "Bank statement", rename them and remove those no document has. Every
 * document has exactly one.
 */

export const DocTypeNameSchema = z.string().trim().min(1).max(40);

export const DocTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export type DocType = z.infer<typeof DocTypeSchema>;

const NOT_FOUND = { message: "This type no longer exists." };
const NAME_TAKEN = { message: "This type already exists." };

const DocTypeIdSchema = z.object({ id: z.string() });

export const types = {
  /** Every type, by name. */
  list: signedIn.output(z.array(DocTypeSchema)),
  /** Adds a type. Names are unique, ignoring case. */
  create: signedIn
    .errors({ CONFLICT: NAME_TAKEN })
    .input(z.object({ name: DocTypeNameSchema }))
    .output(DocTypeSchema),
  /** Renames a type; its documents keep it. */
  rename: signedIn
    .errors({ NOT_FOUND, CONFLICT: NAME_TAKEN })
    .input(DocTypeIdSchema.extend({ name: DocTypeNameSchema }))
    .output(DocTypeSchema),
  /** Removes a type no document has. */
  remove: signedIn
    .errors({
      NOT_FOUND,
      CONFLICT: { message: "Documents still have this type. Give them another type first." },
    })
    .input(DocTypeIdSchema)
    .output(z.void()),
};
