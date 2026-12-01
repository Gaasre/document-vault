import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import {
  claimNextDueJob,
  deleteJob,
  insertJob,
  type JobRow,
  markJobFailed,
  nextDueTime,
  requeueRunningJobs,
  retryJobLater,
} from "./jobs.repo";

/**
 * Background work that runs in the server's own process, one job at a time,
 * so the household server stays responsive while previews are made. Jobs live
 * in SQLite, so they survive a restart. A failed job is tried again three
 * times, each after a longer wait, then kept as failed (ADR 12).
 */

/** Every kind of job the vault runs: making a file's previews, and reading its text. */
export type JobKind = "preview" | "text";

export interface JobHandler {
  /** Does the work for one subject, such as a file id. Throwing fails this attempt. */
  run(subjectId: string): Promise<void>;
  /** Runs once the last attempt has failed, to record that for the subject. */
  failed?(subjectId: string, error: unknown): void | Promise<void>;
}

/** Waits before the second, third and fourth attempt. */
export const RETRY_DELAYS_MS = [30_000, 5 * 60_000, 30 * 60_000] as const;

/** Where services put work. Writes join the caller's transaction, if any. */
export interface JobQueue {
  readonly db: Db;
  enqueue(kind: JobKind, subjectId: string): void;
  /** Hears about new jobs, so a waiting worker starts at once. Returns the unsubscribe function. */
  onEnqueue(listener: () => void): () => void;
}

export function createJobQueue(db: Db): JobQueue {
  const listeners = new Set<() => void>();
  return {
    db,
    enqueue(kind, subjectId) {
      insertJob(db, { id: Bun.randomUUIDv7(), kind, subjectId, runAfter: new Date() });
      // After the current task, so a transaction around the enqueue has committed first.
      setTimeout(() => {
        for (const listener of listeners) listener();
      }, 0);
    },
    onEnqueue(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export interface Worker {
  /** Runs due jobs now, new ones as they arrive, and retries when they come due. */
  start(): void;
  /** Stops taking jobs and waits for the one running. */
  stop(): Promise<void>;
  /** Runs every job due at `now`, one after another; returns how many ran. Tests drive the worker with it. */
  runDue(now?: number): Promise<number>;
}

export interface WorkerDeps {
  queue: JobQueue;
  handlers: Record<JobKind, JobHandler>;
  logger: Logger;
}

export function createWorker(deps: WorkerDeps): Worker {
  const db = deps.queue.db;
  let started = false;
  let running: Promise<unknown> | undefined;
  let wokenWhileRunning = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe: (() => void) | undefined;

  async function runDue(now = Date.now()): Promise<number> {
    let count = 0;
    for (let job = claimNextDueJob(db, now); job; job = claimNextDueJob(db, now)) {
      await runOne(job, now);
      count += 1;
    }
    return count;
  }

  async function runOne(job: JobRow, now: number): Promise<void> {
    const handler = deps.handlers[job.kind as JobKind] as JobHandler | undefined;
    const about = { kind: job.kind, subjectId: job.subjectId, attempt: job.attempts };
    try {
      if (!handler) throw new Error(`no handler for jobs of kind "${job.kind}"`);
      await handler.run(job.subjectId);
      deleteJob(db, job.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const delay = RETRY_DELAYS_MS[job.attempts - 1];
      if (delay !== undefined) {
        retryJobLater(db, job.id, now + delay, message);
        deps.logger.warn("a background job failed and will be tried again", { ...about, error: message });
        return;
      }
      markJobFailed(db, job.id, message);
      deps.logger.error("a background job failed for good", { ...about, error: message });
      try {
        await handler?.failed?.(job.subjectId, error);
      } catch (failure) {
        deps.logger.error("recording a failed job failed", { ...about, error: String(failure) });
      }
    }
  }

  /** Runs what is due unless a run is going on, then sleeps until the next retry is due. */
  function wake(): void {
    if (!started) return;
    if (running) {
      wokenWhileRunning = true;
      return;
    }
    clearTimeout(timer);
    running = runDue()
      .catch((error) => deps.logger.error("the job worker stopped on an error", { error: String(error) }))
      .finally(() => {
        running = undefined;
        if (wokenWhileRunning) {
          wokenWhileRunning = false;
          wake();
          return;
        }
        sleepUntilNextDue();
      });
  }

  function sleepUntilNextDue(): void {
    if (!started) return;
    const next = nextDueTime(db);
    if (next === undefined) return;
    timer = setTimeout(wake, Math.max(0, next - Date.now()));
  }

  return {
    start() {
      if (started) return;
      started = true;
      const interrupted = requeueRunningJobs(db);
      if (interrupted > 0)
        deps.logger.info("resuming background jobs a restart interrupted", { interrupted });
      unsubscribe = deps.queue.onEnqueue(wake);
      wake();
    },
    async stop() {
      started = false;
      unsubscribe?.();
      clearTimeout(timer);
      await running;
    },
    runDue,
  };
}
