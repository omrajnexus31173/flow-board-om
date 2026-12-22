import pg from "pg";
import { migrations } from "./migrations.js";
import { buildRemoteConnection, explainDatabaseError } from "./tls.js";

/**
 * Database access layer. Production uses PostgreSQL (Supabase) through `pg`.
 * Tests and local development can use PGlite, which is PostgreSQL itself compiled
 * to WebAssembly, so the same SQL runs in both places.
 */

export interface Queryable {
  query<R extends object = Record<string, any>>(text: string, params?: unknown[]): Promise<R[]>;
  /** Runs one or more parameterless statements (migrations). */
  exec(sql: string): Promise<void>;
}

export interface Database extends Queryable {
  readonly kind: "postgres" | "pglite";
  /** Runs one or more SQL statements with no parameters (used for migrations). */
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface OpenOptions {
  /** TLS CA certificate (PEM) used to verify the database server. Optional. */
  sslCa?: string;
}

/** Wraps a `pg` pool. */
function fromPgPool(pool: pg.Pool): Database {
  const query = async <R extends object>(text: string, params?: unknown[]): Promise<R[]> => {
    const result = await pool.query(text, params as unknown[]);
    return result.rows as R[];
  };
  return {
    kind: "postgres",
    query,
    async exec(sql: string) {
      await pool.query(sql);
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const tx: Queryable = {
          query: async <R extends object>(text: string, params?: unknown[]) =>
            (await client.query(text, params as unknown[])).rows as R[],
          exec: async (sql: string) => {
            await client.query(sql);
          },
        };
        const result = await fn(tx);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

/** Wraps an in-process PGlite instance (tests and local development only). */
async function fromPglite(dataDir?: string): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pgl = new PGlite(dataDir);
  await pgl.waitReady;
  const query = async <R extends object>(text: string, params?: unknown[]): Promise<R[]> => {
    const result = await pgl.query<R>(text, params as unknown[]);
    return result.rows;
  };
  return {
    kind: "pglite",
    query,
    async exec(sql: string) {
      await pgl.exec(sql);
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      return pgl.transaction(async (tx) => {
        const queryable: Queryable = {
          query: async <R extends object>(text: string, params?: unknown[]) =>
            (await tx.query<R>(text, params as unknown[])).rows,
          exec: async (sql: string) => {
            await tx.exec(sql);
          },
        };
        return fn(queryable);
      });
    },
    async close() {
      await pgl.close();
    },
  };
}

/**
 * Opens a database from a URL:
 *  - `postgres://` or `postgresql://` → PostgreSQL via pg (TLS is required unless the host is local).
 *  - `pglite:memory` → fresh in-memory PostgreSQL (tests).
 *  - `pglite:<dir>` → PostgreSQL data directory on disk (local development only).
 */
export async function openDatabase(url: string, options: OpenOptions = {}): Promise<Database> {
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    const host = new URL(url).hostname;
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
    const max = Number(process.env.DB_POOL_MAX) || 5;
    // Remote hosts always use verified TLS with the explicit config from buildRemoteConnection.
    // Passing the URL through untouched would let `sslmode` in the URL replace that config.
    const conn = local
      ? { connectionString: url, ssl: undefined }
      : buildRemoteConnection(url, options.sslCa);
    const pool = new pg.Pool({ connectionString: conn.connectionString, ssl: conn.ssl, max, idleTimeoutMillis: 10_000 });
    pool.on("error", (err) => console.error("[db] idle client error", err.message));
    return fromPgPool(pool);
  }
  if (url === "pglite:memory") return fromPglite(undefined);
  if (url.startsWith("pglite:")) return fromPglite(url.slice("pglite:".length));
  throw new Error("Unsupported DATABASE_URL: expected postgres:// or pglite:");
}

/**
 * Applies pending migrations. A transaction-scoped advisory lock stops two
 * cold-started serverless instances from migrating at the same time.
 */
export async function migrate(db: Database): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(727274)");
    await tx.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    await tx.query("ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY");
    const applied = (await tx.query<{ version: number }>("SELECT version FROM schema_migrations")).map((r) => r.version);
    for (const migration of migrations) {
      if (applied.includes(migration.version)) continue;
      await tx.exec(migration.sql);
      await tx.query("INSERT INTO schema_migrations (version, name) VALUES ($1, $2)", [migration.version, migration.name]);
    }
  });
}

let singleton: Database | null = null;

/** Opens and migrates the application database, once per process. */
export async function initDatabase(url: string, options: OpenOptions = {}): Promise<Database> {
  if (singleton) return singleton;
  const db = await openDatabase(url, options);
  try {
    await migrate(db);
  } catch (err) {
    await db.close().catch(() => undefined);
    throw explainDatabaseError(err, options.sslCa);
  }
  singleton = db;
  return db;
}

export function getDb(): Database {
  if (!singleton) throw new Error("Database is not initialized. Call initDatabase() first.");
  return singleton;
}

export async function closeDb(): Promise<void> {
  if (!singleton) return;
  const db = singleton;
  singleton = null;
  await db.close();
}

/**
 * Removes all application rows. Used only by tests. Refuses to run in production.
 */
export async function resetDb(): Promise<void> {
  if (process.env.NODE_ENV === "production") throw new Error("resetDb is not available in production");
  const db = getDb();
  await db.query(
    "TRUNCATE contact_messages, sessions, organization_members, cards, boards, organizations, users RESTART IDENTITY CASCADE",
  );
}
