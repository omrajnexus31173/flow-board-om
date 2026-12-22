import dotenv from "dotenv";
dotenv.config();

import { config } from "./config.js";
import { closeDb, initDatabase } from "./db/index.js";
import { diagnoseCaCert } from "./db/tls.js";
import { createApp } from "./app.js";
import { sessionRepo } from "./repositories/session.repository.js";

const ca = diagnoseCaCert(config.databaseCaCert);
console.log(`[boot] database TLS: caCert=${ca.status} certificates=${ca.certificates}`);
const db = await initDatabase(config.databaseUrl, { sslCa: config.databaseCaCert || undefined });
await sessionRepo.deleteExpired();

const app = createApp();
const server = app.listen(config.port, "0.0.0.0", () => {
  console.log(`Flow Board API listening on http://0.0.0.0:${config.port} (db: ${db.kind})`);
});

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    closeDb().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
