import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadOrCreateSecret } from "./secret";

describe("loadOrCreateSecret", () => {
  let dataDir: string;

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "vault-secret-"));
  });

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  // Windows has no Unix file permissions to check.
  test.skipIf(process.platform === "win32")(
    "generates a secret on first start, readable by its owner only",
    async () => {
      const secret = await loadOrCreateSecret(dataDir);

      expect(secret.length).toBeGreaterThanOrEqual(32);
      expect((await stat(join(dataDir, "secret.key"))).mode & 0o777).toBe(0o600);
    },
  );

  test("returns the same secret on every later start", async () => {
    const first = await loadOrCreateSecret(dataDir);
    expect(await loadOrCreateSecret(dataDir)).toBe(first);
  });

  test("refuses a secret too short to be safe", async () => {
    await writeFile(join(dataDir, "secret.key"), "short\n");
    await expect(loadOrCreateSecret(dataDir)).rejects.toThrow(/shorter than 32/);
  });
});
