import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { app, freshDb } from "./helpers.js";
import { getDb } from "../src/db/index.js";

beforeEach(() => freshDb());

describe("contact form", () => {
  it("stores a valid message in the database", async () => {
    const res = await request(app).post("/api/contact").send({ name: "Ana", email: "ana@example.com", message: "Hello, how does pricing work?" });
    expect(res.status).toBe(201);
    const row = getDb().prepare("SELECT name, email FROM contact_messages").get();
    expect(row).toEqual({ name: "Ana", email: "ana@example.com" });
  });

  it("rejects invalid messages with field errors", async () => {
    const res = await request(app).post("/api/contact").send({ name: "", email: "bad", message: "hi" });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: any) => d.field).sort()).toEqual(["email", "message", "name"]);
  });
});
