import { createEffect, createMemo, refresh, type SourceAccessor } from "solid-js";

/** How often a page asks again about previews the vault is still making. */
export const PREVIEW_POLL_MS = 2000;

/**
 * Asks the vault again every few seconds while `waiting()` is true, such as
 * while previews are being made, and stops as soon as the answer says it is
 * done. The refresh is quiet: what is on screen stays until the new answer.
 */
export function refreshWhile<T>(
  waiting: () => boolean,
  data: SourceAccessor<T>,
  everyMs = PREVIEW_POLL_MS,
): void {
  const isWaiting = createMemo(waiting);
  createEffect(isWaiting, (wait) => {
    if (!wait) return;
    const timer = setInterval(() => refresh(data), everyMs);
    return () => clearInterval(timer);
  });
}
