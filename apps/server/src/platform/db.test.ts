import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MIGRATIONS_FOLDER } from "../test/harness";
import { migrateDatabase, openDatabase } from "./db";

describe("migrateDatabase", () => {
  let dir: string;
  let migrationsFolder: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "vault-db-"));
    migrationsFolder = join(dir, "migrations");
    await cp(MIGRATIONS_FOLDER, migrationsFolder, { recursive: true });
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Adds a migration after the real ones, as the next release would. */
  async function addMigration(name: string, sql: string) {
    const journalPath = join(migrationsFolder, "meta", "_journal.json");
    const journal = await Bun.file(journalPath).json();
    const last = journal.entries.at(-1);
    journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1000, tag: name });
    await writeFile(journalPath, JSON.stringify(journal));
    await writeFile(join(migrationsFolder, `${name}.sql`), sql);
  }

  test("creates every table on a new database, with no backup to take", () => {
    const db = openDatabase(join(dir, "vault.db"));

    const result = migrateDatabase(db, { migrationsFolder, backupPath: join(dir, "vault.db.bak-1") });

    expect(result.applied).toBeGreaterThan(0);
    expect(result.backupPath).toBeUndefined();
    expect(Bun.file(join(dir, "vault.db.bak-1")).size).toBe(0);
  });

  test("does nothing when the database is up to date", () => {
    const db = openDatabase(join(dir, "vault.db"));
    migrateDatabase(db, { migrationsFolder });

    expect(migrateDatabase(db, { migrationsFolder, backupPath: join(dir, "vault.db.bak-1") })).toEqual({
      applied: 0,
    });
  });

  test("copies the database before an upgrade, so it can be put back", async () => {
    const db = openDatabase(join(dir, "vault.db"));
    migrateDatabase(db, { migrationsFolder });
    db.$client.run("CREATE TABLE note (text TEXT)");
    db.$client.run("INSERT INTO note VALUES ('kept')");
    await addMigration("0001_upgrade", "ALTER TABLE note ADD COLUMN added INTEGER;");

    const result = migrateDatabase(db, { migrationsFolder, backupPath: join(dir, "vault.db.bak-2") });

    expect(result).toEqual({ applied: 1, backupPath: join(dir, "vault.db.bak-2") });
    const backup = openDatabase(join(dir, "vault.db.bak-2"));
    expect(backup.$client.query("SELECT * FROM note").all()).toEqual([{ text: "kept" }]);
  });

  test("leaves the database unchanged when an upgrade fails", async () => {
    const db = openDatabase(join(dir, "vault.db"));
    migrateDatabase(db, { migrationsFolder });
    await addMigration(
      "0001_broken",
      "CREATE TABLE half_done (id TEXT);\n--> statement-breakpoint\nTHIS IS NOT SQL;",
    );

    expect(() => migrateDatabase(db, { migrationsFolder })).toThrow();
    const tables = db.$client.query("SELECT name FROM sqlite_master WHERE name = 'half_done'").all();
    expect(tables).toEqual([]);
  });
});

describe("openDatabase", () => {
  test("turns on foreign keys and write-ahead logging", async () => {
    const dir = await mkdtemp(join(tmpdir(), "vault-db-"));
    const db = openDatabase(join(dir, "vault.db"));
    expect(db.$client.query("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    expect(db.$client.query("PRAGMA journal_mode").get()).toEqual({ journal_mode: "wal" });
    db.$client.close();
    await rm(dir, { recursive: true, force: true });
  });
});
