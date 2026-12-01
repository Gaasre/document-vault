import { access, constants, mkdir } from "node:fs/promises";

/**
 * Creates the data folder if needed and checks that the server can write to it,
 * so a volume mounted with the wrong owner fails at start with a clear message
 * instead of at the first upload.
 */
export async function ensureWritableDataDir(dataDir: string): Promise<void> {
  try {
    await mkdir(dataDir, { recursive: true });
    await access(dataDir, constants.R_OK | constants.W_OK);
  } catch (cause) {
    throw new Error(
      `The data folder ${dataDir} is not writable by this process (uid ${process.getuid?.() ?? "unknown"}). ` +
        "Check the owner of the mounted volume.",
      { cause },
    );
  }
}
