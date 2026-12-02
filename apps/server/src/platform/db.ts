import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { type BunSQLiteDatabase, drizzle } from "drizzle-orm/bun-sqlite";
import { readMigrationFiles } from "drizzle-orm/migrator";

/** The vault's database: Drizzle over bun:sqlite. Modules query their own tables through it. */
export type Db = BunSQLiteDatabase & { $client: Database };

/**
 * Opens the SQLite database with the settings every connection needs.
 * Pass ":memory:" for a throwaway database, as tests do.
 */
export function openDatabase(path: string): Db {
  const sqlite = new Database(path, { create: true, strict: true });
  // WAL lets readers work while a write is in progress; an in-memory database ignores it.
  sqlite.run("PRAGMA journal_mode = WAL");
  sqlite.run("PRAGMA synchronous = NORMAL");
  sqlite.run("PRAGMA foreign_keys = ON");
  sqlite.run("PRAGMA busy_timeout = 5000");
  return drizzle({ client: sqlite });
}

/**
 * Runs fn as one SQLite transaction: every write in it lands, or none does.
 * Repos keep using the same connection inside it. Bun's SQLite is synchronous,
 * so fn must not await anything.
 */
export function inTransaction<T>(db: Db, fn: () => T): T {
  return db.$client.transaction(fn)();
}

export interface MigrateOptions {
  /** Folder of SQL migrations written by drizzle-kit. */
  migrationsFolder: string;
  /** Where to copy an existing database before upgrading it. */
  backupPath?: string | undefined;
}

export interface MigrateResult {
  applied: number;
  /** The copy taken before upgrading, when there was data to protect. */
  backupPath?: string | undefined;
}

/** Where applied migrations are recorded, in the table and shape drizzle-kit's own migrator uses. */
const MIGRATIONS_TABLE = "__drizzle_migrations";

/**
 * Applies pending migrations, all in one transaction, so a failed upgrade
 * leaves the database as it was. When the database already holds data and an
 * upgrade is pending, a consistent copy is written to backupPath first, so the
 * previous version can be restored by putting the copy back.
 *
 * Migrations run the way SQLite asks for schema changes: foreign keys off,
 * then checked before the transaction commits. drizzle-kit drops a column by
 * rebuilding its table, and dropping a table with foreign keys on would delete
 * every row that points at it, such as a document's files.
 */
export function migrateDatabase(db: Db, options: MigrateOptions): MigrateResult {
  const sqlite = db.$client;
  const migrations = readMigrationFiles({ migrationsFolder: options.migrationsFolder });
  const lastApplied = lastAppliedMigration(sqlite);
  const pending = migrations.filter(
    (migration) => lastApplied === undefined || migration.folderMillis > lastApplied,
  );
  if (pending.length === 0) return { applied: 0 };

  let backupPath: string | undefined;
  // A backup from an earlier, failed attempt at the same upgrade is already the right copy.
  if (lastApplied !== undefined && options.backupPath && !existsSync(options.backupPath)) {
    sqlite.run("VACUUM INTO ?", [options.backupPath]);
    backupPath = options.backupPath;
  }

  sqlite.run(
    `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`,
  );
  // SQLite ignores this inside a transaction, so it is set around it.
  sqlite.run("PRAGMA foreign_keys = OFF");
  try {
    sqlite.transaction(() => {
      for (const migration of pending) {
        for (const statement of migration.sql) sqlite.run(statement);
        sqlite.run(`INSERT INTO ${MIGRATIONS_TABLE} (hash, created_at) VALUES (?, ?)`, [
          migration.hash,
          migration.folderMillis,
        ]);
      }
      const broken = sqlite.query("PRAGMA foreign_key_check").all();
      if (broken.length > 0) {
        throw new Error(`The upgrade would leave ${broken.length} rows pointing at rows that do not exist`);
      }
    })();
  } finally {
    sqlite.run("PRAGMA foreign_keys = ON");
  }
  return { applied: pending.length, backupPath };
}

/** When the newest applied migration was written, as drizzle-kit records it; undefined on a new database. */
function lastAppliedMigration(sqlite: Database): number | undefined {
  const table = sqlite
    .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(MIGRATIONS_TABLE);
  if (!table) return undefined;
  const row = sqlite.query<{ created_at: number }, []>(
    `SELECT created_at FROM ${MIGRATIONS_TABLE} ORDER BY created_at DESC LIMIT 1`,
  );
  const last = row.get();
  return last ? Number(last.created_at) : undefined;
}
