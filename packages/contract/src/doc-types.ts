import { z } from "zod";
import { signedIn } from "./accounts";

/**
 * Document types: an editable list that starts with Invoice, Contract, ID,
 * Payslip, Tax, Medical, Insurance and Other. Members add their own, such as
 * "Bank statement". Every document has exactly one.
 */

export const DocTypeNameSchema = z.string().trim().min(1).max(40);

export const DocTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export type DocType = z.infer<typeof DocTypeSchema>;

export const types = {
  /** Every type, by name. */
  list: signedIn.output(z.array(DocTypeSchema)),
  /** Adds a type. Names are unique, ignoring case. */
  create: signedIn
    .errors({ CONFLICT: { message: "This type already exists." } })
    .input(z.object({ name: DocTypeNameSchema }))
    .output(DocTypeSchema),
};
