import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MIGRATIONS_FOLDER } from "../test/harness";
import { type Db, migrateDatabase, openDatabase } from "./db";

describe("migrateDatabase", () => {
  let dir: string;
  let migrationsFolder: string;
  let opened: Db[];

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "vault-db-"));
    migrationsFolder = join(dir, "migrations");
    opened = [];
    await cp(MIGRATIONS_FOLDER, migrationsFolder, { recursive: true });
  });

  afterEach(async () => {
    for (const db of opened) db.$client.close();
    await rm(dir, { recursive: true, force: true });
  });

  /** Opens a database in the test's folder, closed afterwards so Windows can delete the folder. */
  function open(name: string) {
    const db = openDatabase(join(dir, name));
    opened.push(db);
    return db;
  }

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
    const db = open("vault.db");

    const result = migrateDatabase(db, { migrationsFolder, backupPath: join(dir, "vault.db.bak-1") });

    expect(result.applied).toBeGreaterThan(0);
    expect(result.backupPath).toBeUndefined();
    expect(Bun.file(join(dir, "vault.db.bak-1")).size).toBe(0);
  });

  test("does nothing when the database is up to date", () => {
    const db = open("vault.db");
    migrateDatabase(db, { migrationsFolder });

    expect(migrateDatabase(db, { migrationsFolder, backupPath: join(dir, "vault.db.bak-1") })).toEqual({
      applied: 0,
    });
  });

  test("copies the database before an upgrade, so it can be put back", async () => {
    const db = open("vault.db");
    migrateDatabase(db, { migrationsFolder });
    db.$client.run("CREATE TABLE note (text TEXT)");
    db.$client.run("INSERT INTO note VALUES ('kept')");
    await addMigration("0001_upgrade", "ALTER TABLE note ADD COLUMN added INTEGER;");

    const result = migrateDatabase(db, { migrationsFolder, backupPath: join(dir, "vault.db.bak-2") });

    expect(result).toEqual({ applied: 1, backupPath: join(dir, "vault.db.bak-2") });
    const backup = open("vault.db.bak-2");
    expect(backup.$client.query("SELECT * FROM note").all()).toEqual([{ text: "kept" }]);
  });

  test("keeps every document, with its person, files and tags, when documents get several persons", async () => {
    // The vault as v0.1.0 left it: migrated up to 0002, with one document.
    const journalPath = join(migrationsFolder, "meta", "_journal.json");
    const journal = await Bun.file(journalPath).json();
    await writeFile(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 3) }));
    const db = open("vault.db");
    migrateDatabase(db, { migrationsFolder });
    db.$client.run(`
      INSERT INTO person (id, name, name_key, created_at) VALUES ('p1', 'Flat', 'flat', 0);
      INSERT INTO document (id, title, person_id, type_id, added_by, created_at, updated_at)
        SELECT 'd1', 'Rental contract', 'p1', id, 'p1', 0, 0 FROM doc_type WHERE name = 'Contract';
      INSERT INTO file (id, document_id, name, size, media_type, sha256, created_at)
        VALUES ('f1', 'd1', 'lease.pdf', 1, 'application/pdf', 'x', 0);
      INSERT INTO tag (id, name, name_key) VALUES ('t1', 'Flat', 'flat');
      INSERT INTO document_tag (document_id, tag_id) VALUES ('d1', 't1');
    `);

    await writeFile(journalPath, JSON.stringify(journal));
    migrateDatabase(db, { migrationsFolder, backupPath: join(dir, "vault.db.bak") });

    const rows = (query: string) => db.$client.query(query).all();
    expect(rows("SELECT document_id, person_id FROM document_person")).toEqual([
      { document_id: "d1", person_id: "p1" },
    ]);
    expect(rows("SELECT id FROM document")).toEqual([{ id: "d1" }]);
    expect(rows("SELECT id, document_id FROM file")).toEqual([{ id: "f1", document_id: "d1" }]);
    expect(rows("SELECT document_id FROM document_tag")).toEqual([{ document_id: "d1" }]);
  });

  test("refuses an upgrade that would leave rows pointing at nothing", async () => {
    const db = open("vault.db");
    migrateDatabase(db, { migrationsFolder });
    await addMigration(
      "0001_dangling",
      "INSERT INTO document_tag (document_id, tag_id) VALUES ('gone', 'gone');",
    );

    expect(() => migrateDatabase(db, { migrationsFolder })).toThrow("pointing at rows that do not exist");
    expect(db.$client.query("SELECT * FROM document_tag").all()).toEqual([]);
  });

  test("leaves the database unchanged when an upgrade fails", async () => {
    const db = open("vault.db");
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
