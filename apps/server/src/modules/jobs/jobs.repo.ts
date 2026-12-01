import { and, asc, eq, lte, min } from "drizzle-orm";
import type { Db } from "../../platform/db";
import { job } from "./jobs.tables";

export type JobRow = typeof job.$inferSelect;

export function insertJob(db: Db, row: Pick<JobRow, "id" | "kind" | "subjectId" | "runAfter">): void {
  const now = new Date();
  db.insert(job)
    .values({ ...row, createdAt: now, updatedAt: now })
    .run();
}

/** The queued job that has waited longest among those due at `now`, marked running, with its attempt counted. */
export function claimNextDueJob(db: Db, now: number): JobRow | undefined {
  const next = db
    .select()
    .from(job)
    .where(and(eq(job.status, "queued"), lte(job.runAfter, new Date(now))))
    .orderBy(asc(job.runAfter), asc(job.id))
    .limit(1)
    .get();
  if (!next) return undefined;
  const claimed = { ...next, status: "running" as const, attempts: next.attempts + 1, updatedAt: new Date() };
  db.update(job)
    .set({ status: claimed.status, attempts: claimed.attempts, updatedAt: claimed.updatedAt })
    .where(eq(job.id, next.id))
    .run();
  return claimed;
}

export function deleteJob(db: Db, id: string): void {
  db.delete(job).where(eq(job.id, id)).run();
}

export function retryJobLater(db: Db, id: string, runAfter: number, error: string): void {
  db.update(job)
    .set({ status: "queued", runAfter: new Date(runAfter), lastError: error, updatedAt: new Date() })
    .where(eq(job.id, id))
    .run();
}

export function markJobFailed(db: Db, id: string, error: string): void {
  db.update(job)
    .set({ status: "failed", lastError: error, updatedAt: new Date() })
    .where(eq(job.id, id))
    .run();
}

/** Jobs a stopped server left running go back in the queue; their attempt still counts. */
export function requeueRunningJobs(db: Db): number {
  return db
    .update(job)
    .set({ status: "queued", updatedAt: new Date() })
    .where(eq(job.status, "running"))
    .returning({ id: job.id })
    .all().length;
}

/** When the next queued job is due, or undefined when none is queued. */
export function nextDueTime(db: Db): number | undefined {
  const row = db
    .select({ at: min(job.runAfter) })
    .from(job)
    .where(eq(job.status, "queued"))
    .get();
  return row?.at ? row.at.getTime() : undefined;
}

export function listJobs(db: Db): JobRow[] {
  return db.select().from(job).orderBy(asc(job.id)).all();
}
