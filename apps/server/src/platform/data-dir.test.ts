import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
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

  test("explains a folder it cannot write to", async () => {
    const parent = await mkdtemp(join(tmpdir(), "vault-data-"));
    created.push(parent);
    // A file where a folder should be blocks writing on every system, even for root.
    await writeFile(join(parent, "taken"), "");
    await expect(ensureWritableDataDir(join(parent, "taken", "data"))).rejects.toThrow(/not writable/);
  });
});
