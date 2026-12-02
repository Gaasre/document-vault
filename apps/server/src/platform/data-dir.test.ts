import { afterAll, describe, expect, test } from "bun:test";
import { chmod, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWritableDataDir } from "./data-dir";

describe("ensureWritableDataDir", () => {
  const created: string[] = [];
  afterAll(async () => {
    for (const dir of created) await rm(dir, { recursive: true, force: true });
  });

  test("creates a missing data folder", async () => {
    const parent = await mkdtemp(join(tmpdir(), "vault-data-"));
    created.push(parent);
    const dataDir = join(parent, "nested", "data");
    await ensureWritableDataDir(dataDir);
    expect((await stat(dataDir)).isDirectory()).toBe(true);
  });

  // Root can write anywhere, and Windows ignores a folder's Unix permissions.
  test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "explains a folder it cannot write to",
    async () => {
      const dataDir = await mkdtemp(join(tmpdir(), "vault-data-"));
      created.push(dataDir);
      await chmod(dataDir, 0o500);
      await expect(ensureWritableDataDir(dataDir)).rejects.toThrow(/not writable/);
    },
  );
});
