/**
 * Files chosen or dropped on the library, on their way to the add screen,
 * which takes them when it opens.
 */
let waiting: File[] = [];

export function handOffFiles(files: readonly File[]): void {
  waiting = [...files];
}

/** The files handed over, once: a second call answers with none. */
export function takeHandedOffFiles(): File[] {
  const files = waiting;
  waiting = [];
  return files;
}
