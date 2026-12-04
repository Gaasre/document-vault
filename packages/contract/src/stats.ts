import { z } from "zod";
import { adminOnly } from "./accounts";

/**
 * The vault's numbers for a home dashboard. The dashboard reads them from the
 * plain route `GET /api/stats`, sending the API key as
 * `Authorization: Bearer <key>`. That key reads these numbers and nothing
 * else; the admin makes it and sees it in Settings.
 */

export const STATS_PATH = "/api/stats";

export const StatsSchema = z.object({
  /** Every document in the vault. */
  documents: z.number().int().nonnegative(),
  /** The size of every document's original files, in bytes. Previews are not counted. */
  storageBytes: z.number().int().nonnegative(),
  /** Documents whose previews or text the vault is still making. */
  processing: z.number().int().nonnegative(),
  /** Documents added on each of the last 7 days, today last, by the server's time zone. */
  addedLast7Days: z.array(z.object({ date: z.iso.date(), count: z.number().int().nonnegative() })),
  /** The newest documents, newest first, each with a link that opens it. */
  recent: z.array(z.object({ id: z.string(), title: z.string(), addedAt: z.iso.datetime(), url: z.url() })),
  /** The tags documents have. */
  tags: z.number().int().nonnegative(),
  /** The document types, the vault's closest thing to folders. */
  types: z.number().int().nonnegative(),
  /** The people documents belong to. */
  people: z.number().int().nonnegative(),
});

export type Stats = z.infer<typeof StatsSchema>;

/** The admin's API key for the stats route. */
export const apiKey = {
  /** The key, or null before the admin makes one. */
  get: adminOnly.output(z.object({ key: z.string().nullable() })),
  /** Makes a new key. The one before stops working at once. */
  generate: adminOnly.output(z.object({ key: z.string() })),
};
