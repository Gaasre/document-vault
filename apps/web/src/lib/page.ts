/**
 * Loads a page from scratch, dropping everything the app holds in memory.
 * Used after signing out, so nothing of the last session stays behind on a
 * shared computer. Its own module so tests can replace it.
 */
export function loadPage(path: string): void {
  window.location.assign(path);
}
