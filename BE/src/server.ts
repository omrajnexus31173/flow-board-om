import dotenv from "dotenv";
dotenv.config();

import { config } from "./config.js";
import { getDb } from "./db/index.js";
import { createApp } from "./app.js";
import { sessionRepo } from "./repositories/session.repository.js";

const db = getDb(config.dbPath);
sessionRepo.deleteExpired();

const app = createApp();
const server = app.listen(config.port, "0.0.0.0", () => {
  console.log(`Flow Board API listening on http://0.0.0.0:${config.port} (db: ${config.dbPath})`);
});

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
