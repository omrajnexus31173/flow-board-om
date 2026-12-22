// Local PostgreSQL-protocol server for browser tests and local development.
// It runs PGlite (PostgreSQL 16 compiled to WebAssembly) behind a TCP socket, so the
// production `pg` driver code path is exercised exactly as it is against Supabase.
// Usage: node scripts/local-postgres.mjs <port> [dataDir]   (omit dataDir for memory)
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = Number(process.argv[2] ?? 55432);
const dataDir = process.argv[3];
const db = new PGlite(dataDir);
await db.waitReady;
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1" });
await server.start();
console.log(`local postgres listening on 127.0.0.1:${port} (${dataDir ?? "memory"})`);

const stop = async () => {
  await server.stop().catch(() => undefined);
  await db.close().catch(() => undefined);
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
