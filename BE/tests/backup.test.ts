import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { openDb } from "../src/db/index.js";

const script = path.resolve(__dirname, "..", "scripts", "backup-db.mjs");

describe("SQLite backup script", () => {
  it("snapshots a live WAL database and the copy restores with the same data", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-backup-"));
    const live = path.join(dir, "live.db");
    const copy = path.join(dir, "backup.db");
    const db = openDb(live);
    db.prepare("INSERT INTO users (id, username, email, password_hash, role) VALUES (?,?,?,?,?)").run("u1", "backupuser", "b@example.com", "x", "user");
    // Keep the connection open: the backup is taken while the live database is still in use.
    execFileSync(process.execPath, [script, live, copy], { encoding: "utf8" });
    const restored = new Database(copy, { readonly: true });
    expect(restored.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(restored.prepare("SELECT username FROM users").all()).toEqual([{ username: "backupuser" }]);
    restored.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("refuses to overwrite an existing backup file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-backup-"));
    const live = path.join(dir, "live.db");
    const copy = path.join(dir, "backup.db");
    openDb(live).close();
    fs.writeFileSync(copy, "keep me");
    expect(() => execFileSync(process.execPath, [script, live, copy], { stdio: "pipe" })).toThrow();
    expect(fs.readFileSync(copy, "utf8")).toBe("keep me");
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
