// Consistent SQLite backup using the online backup API (safe while the server is running in WAL mode).
// Usage: node scripts/backup-db.mjs <source.db> <destination.db>
// The destination is verified with PRAGMA integrity_check and must not already exist.
import Database from "better-sqlite3";
import fs from "node:fs";

const [source, destination] = process.argv.slice(2);
if (!source || !destination) {
  console.error("Usage: node scripts/backup-db.mjs <source.db> <destination.db>");
  process.exit(2);
}
if (!fs.existsSync(source)) {
  console.error(`Source database not found: ${source}`);
  process.exit(1);
}
if (fs.existsSync(destination)) {
  console.error(`Refusing to overwrite existing file: ${destination}`);
  process.exit(1);
}

try {
  const db = new Database(source, { readonly: true, fileMustExist: true });
  await db.backup(destination);
  db.close();
} catch (err) {
  console.error(`Backup failed: ${err.message}`);
  fs.rmSync(destination, { force: true });
  process.exit(1);
}

const check = new Database(destination, { readonly: true, fileMustExist: true });
const result = check.pragma("integrity_check", { simple: true });
const tables = check.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE type='table'").get().c;
check.close();
if (result !== "ok") {
  console.error(`Backup failed integrity check: ${result}`);
  fs.rmSync(destination, { force: true });
  process.exit(1);
}
console.log(`Backup written and verified: ${destination} (integrity ok, ${tables} tables)`);
