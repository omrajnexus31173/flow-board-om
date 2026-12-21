import Database from "better-sqlite3";
import { migrations } from "./migrations.js";

export type DB = Database.Database;

/**
 * Open (or create) a SQLite database, enable foreign keys, and apply any
 * pending migrations. An in-memory database (":memory:") is used by tests.
 */
export function openDb(filePath: string): DB {
  const db = new Database(filePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const applied = db
    .prepare("SELECT version FROM schema_migrations")
    .all()
    .map((row: any) => row.version as number);

  for (const migration of migrations) {
    if (applied.includes(migration.version)) continue;
    const tx = db.transaction(() => {
      db.exec(migration.sql);
      db.prepare(
        "INSERT INTO schema_migrations (version, name) VALUES (?, ?)",
      ).run(migration.version, migration.name);
    });
    tx();
  }

  return db;
}

/** Remove all rows from every table (used by tests that share a database). */
export function resetDb(db: DB): void {
  // Wipes every table. Never allowed in production, even if something calls it by mistake.
  if (process.env.NODE_ENV === "production") throw new Error("resetDb is not available in production");
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name <> 'schema_migrations'",
    )
    .all() as { name: string }[];
  db.pragma("foreign_keys = OFF");
  for (const { name } of tables) db.exec(`DELETE FROM "${name}"`);
  db.pragma("foreign_keys = ON");
}

let singleton: DB | null = null;

/**
 * Lazily initialize the application database. Pass a path to override (tests
 * pass ":memory:" to get a fresh in-process database).
 */
export function getDb(filePath?: string): DB {
  if (singleton) return singleton;
  const path = filePath ?? process.env.DB_PATH ?? ":memory:";
  singleton = openDb(path);
  return singleton;
}

export function closeDb(): void {
  if (singleton) {
    singleton.close();
    singleton = null;
  }
}


