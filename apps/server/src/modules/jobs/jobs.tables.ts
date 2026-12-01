import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

export const JOB_STATUSES = ["queued", "running", "failed"] as const;

/**
 * Background work, such as making a file's previews. Jobs run in the server's
 * own process, one at a time; a finished job is deleted, and one that failed
 * every attempt stays with its last error for the logs and the admin.
 */
export const job = sqliteTable(
  "job",
  {
    id: text("id").primaryKey(),
    /** Which handler runs it, such as "preview". */
    kind: text("kind").notNull(),
    /** What it works on, such as a file id. */
    subjectId: text("subject_id").notNull(),
    status: text("status", { enum: JOB_STATUSES }).notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    /** Not before this time: retries wait a little longer each time. */
    runAfter: time("run_after").notNull(),
    lastError: text("last_error"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [index("job_due_idx").on(table.status, table.runAfter)],
);
