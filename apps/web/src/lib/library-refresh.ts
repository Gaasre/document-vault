import { createSignal } from "solid-js";

/**
 * Tells the library, which stays on the page under the other screens, that
 * its documents changed, such as after one is added.
 */
const [version, setVersion] = createSignal(0);

/** Read it inside the library's own reads so they ask again after a change. */
export const libraryVersion = version;

export function refreshLibrary(): void {
  setVersion((value) => value + 1);
}
