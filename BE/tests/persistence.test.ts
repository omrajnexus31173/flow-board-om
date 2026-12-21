import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { openDb } from "../src/db/index.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("persistence across restarts (file-backed database)", () => {
  it("keeps users, organizations, boards, and cards after reopening the database", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-persist-"));
    const file = path.join(dir, "test.db");

    // Use a dedicated connection through the same app layer by pointing the singleton at a file.
    const { getDb, closeDb } = await import("../src/db/index.js");
    getDb(file);
    const app = createApp();
    const reg = await request(app).post("/api/auth/register").send({ username: "persist1", email: "p1@example.com", password: "Password123!" });
    const token = reg.body.accessToken;
    const org = await request(app).post("/api/org/create").set("Authorization", `Bearer ${token}`).send({ orgName: "Durable" });
    const board = await request(app).post(`/api/board/${org.body.organization.id}`).set("Authorization", `Bearer ${token}`).send({ name: "Kept" });
    await request(app).post(`/api/card/${board.body.board.id}`).set("Authorization", `Bearer ${token}`).send({ title: "Survives" });
    closeDb();

    const reopened = openDb(file);
    const card = reopened.prepare("SELECT title, status FROM cards").get() as { title: string; status: string };
    expect(card).toEqual({ title: "Survives", status: "up_next" });
    expect((reopened.prepare("SELECT COUNT(*) AS c FROM organization_members").get() as { c: number }).c).toBe(1);
    reopened.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
