# 10. SQLite through bun:sqlite with Drizzle; migrations on start after a backup copy

- Status: Accepted
- Date: 2026-12-01

## Context

One household stores a few thousand documents. The app must be light, easy to back up, and update itself without manual database steps.

## Decision

Use SQLite through Bun's built-in `bun:sqlite`, with Drizzle ORM and drizzle-kit migrations. SQLite runs in WAL mode with foreign keys on. On start, the server copies `vault.db` to `vault.db.bak-<version>`, runs pending migrations in a transaction, and only then accepts requests.

## Consequences

- One file, no second container, no native module to build.
- A failed migration leaves the database unchanged and the container exits with a clear log line.
- Migrations run with foreign keys off, checked before they commit, as SQLite asks for schema changes: drizzle-kit drops a column by rebuilding its table, and with foreign keys on, dropping that table would delete the rows pointing at it. The server runs them itself, recording them in drizzle's own table.
- Backing up means copying the database and the originals folder.
