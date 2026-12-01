import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SECRET_FILE = "secret.key";
const MIN_SECRET_LENGTH = 32;

/**
 * Reads the auth secret from the data folder, or generates one on first start.
 * It signs session cookies, so self-hosters never have to invent one, and it
 * lives next to the database it belongs to. The file is readable by its owner only.
 */
export async function loadOrCreateSecret(dataDir: string): Promise<string> {
  const path = join(dataDir, SECRET_FILE);
  const existing = await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });

  if (existing !== undefined) {
    const secret = existing.trim();
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new Error(
        `${path} holds a secret shorter than ${MIN_SECRET_LENGTH} characters. Delete it to generate a new one.`,
      );
    }
    return secret;
  }

  const secret = randomBytes(32).toString("base64url");
  // "wx" fails if another process created the file in the meantime, instead of overwriting it.
  await writeFile(path, `${secret}\n`, { mode: 0o600, flag: "wx" });
  return secret;
}
