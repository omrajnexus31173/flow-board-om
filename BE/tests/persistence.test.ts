import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closeDb, getDb, initDatabase, migrate, openDatabase } from "../src/db/index.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("persistence across restarts (file-backed database)", () => {
  it("keeps users, organizations, boards, and cards after reopening the database", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-persist-"));
    const url = `pglite:${path.join(dir, "data")}`;

    await closeDb();
    await initDatabase(url);
    const app = createApp();
    const reg = await request(app)
      .post("/api/auth/register")
      .send({ username: "persist1", email: "p1@example.com", password: "Password123!" });
    const token = reg.body.accessToken;
    const org = await request(app).post("/api/org/create").set("Authorization", `Bearer ${token}`).send({ orgName: "Durable" });
    const board = await request(app)
      .post(`/api/board/${org.body.organization.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Kept" });
    await request(app).post(`/api/card/${board.body.board.id}`).set("Authorization", `Bearer ${token}`).send({ title: "Survives" });
    await closeDb();

    // Reopen the same data directory and confirm everything is still there.
    const reopened = await openDatabase(url);
    await migrate(reopened);
    const cards = await reopened.query<{ title: string; status: string }>("SELECT title, status FROM cards");
    expect(cards).toEqual([{ title: "Survives", status: "up_next" }]);
    const members = await reopened.query<{ c: number }>("SELECT COUNT(*)::int AS c FROM organization_members");
    expect(members[0].c).toBe(1);
    await reopened.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("does not re-apply migrations that are already recorded", async () => {
    await initDatabase("pglite:memory");
    await migrate(getDb());
    const rows = await getDb().query<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version");
    expect(rows.map((r) => r.version)).toEqual([1]);
  });
});
