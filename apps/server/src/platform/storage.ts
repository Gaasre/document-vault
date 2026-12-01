import { join } from "node:path";

/**
 * Where the vault keeps bytes inside the data folder. Files on disk are named
 * by id only, never by what the member called them:
 *
 *   staging/<id>          an upload while it arrives; moved to originals/ when complete
 *   originals/<xy>/<id>   the bytes as uploaded, never changed (<xy>: the id's last two characters)
 *   derived/<id>/         page-<n>.webp and thumb.webp, rebuilt from the original when needed
 *
 * The database and originals/ are everything that cannot be rebuilt.
 */
export interface Storage {
  stagingDir: string;
  derivedRoot: string;
  stagingPath(id: string): string;
  originalPath(id: string): string;
  derivedDir(id: string): string;
  pagePath(id: string, page: number): string;
  thumbPath(id: string): string;
}

/** The ids the vault generates: UUIDs. Anything else never becomes a path. */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function createStorage(dataDir: string): Storage {
  const stagingDir = join(dataDir, "staging");
  const derivedRoot = join(dataDir, "derived");

  return {
    stagingDir,
    derivedRoot,
    stagingPath: (id) => join(stagingDir, checked(id)),
    // UUIDv7s start with the time, so the last characters spread files evenly over 256 folders.
    originalPath: (id) => join(dataDir, "originals", checked(id).slice(-2), id),
    derivedDir: (id) => join(derivedRoot, checked(id)),
    pagePath: (id, page) => join(derivedRoot, checked(id), `page-${Math.trunc(page)}.webp`),
    thumbPath: (id) => join(derivedRoot, checked(id), "thumb.webp"),
  };
}

function checked(id: string): string {
  if (!ID.test(id)) throw new Error(`not a file id: ${JSON.stringify(id)}`);
  return id;
}
