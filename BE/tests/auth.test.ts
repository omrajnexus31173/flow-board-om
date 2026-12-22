import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { app, freshDb, registerUser, extractRefreshCookie, auth } from "./helpers.js";
import { config } from "../src/config.js";

beforeEach(async () => {
  await freshDb();
});

describe("health", () => {
  it("reports the API is running", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Flow Board API is running");
  });
});

describe("routing", () => {
  it("returns a structured 404 for unknown API routes", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });
});

describe("registration and login", () => {
  it("registers a user, returns an access token, and sets an httpOnly refresh cookie", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ username: "alice", email: "Alice@Example.com", password: "Password123!" });
    expect(res.status).toBe(201);
    expect(res.body.user.username).toBe("alice");
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toBeTruthy();
    const cookie = res.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toContain("fb_refresh=");
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie).toContain("Path=/api/auth");
  });

  it("rejects duplicate username and email with 409", async () => {
    await request(app).post("/api/auth/register").send({ username: "bob", email: "bob@example.com", password: "Password123!" });
    const dupUser = await request(app).post("/api/auth/register").send({ username: "bob", email: "other@example.com", password: "Password123!" });
    expect(dupUser.status).toBe(409);
    const dupEmail = await request(app).post("/api/auth/register").send({ username: "bobby", email: "BOB@example.com", password: "Password123!" });
    expect(dupEmail.status).toBe(409);
  });

  it("requires a letter and a number in new passwords", async () => {
    const res = await request(app).post("/api/auth/register").send({ username: "nopass", email: "np@example.com", password: "onlyletters" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/letter and one number/);
  });

  it("validates input with structured 400 errors", async () => {
    const res = await request(app).post("/api/auth/register").send({ username: "x", email: "nope", password: "short" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_failed");
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(3);
  });

  it("logs in by email or username", async () => {
    await request(app).post("/api/auth/register").send({ username: "carol", email: "carol@example.com", password: "Password123!" });
    const byEmail = await request(app).post("/api/auth/login").send({ email: "carol@example.com", password: "Password123!" });
    expect(byEmail.status).toBe(200);
    const byName = await request(app).post("/api/auth/login").send({ email: "carol", password: "Password123!" });
    expect(byName.status).toBe(200);
  });

  it("rejects invalid credentials with 401 and a generic message", async () => {
    await request(app).post("/api/auth/register").send({ username: "dave", email: "dave@example.com", password: "Password123!" });
    const wrongPw = await request(app).post("/api/auth/login").send({ email: "dave@example.com", password: "WrongPassword" });
    const unknown = await request(app).post("/api/auth/login").send({ email: "ghost@example.com", password: "WrongPassword" });
    expect(wrongPw.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrongPw.body.error.message).toBe(unknown.body.error.message);
  });

  it("returns the current user from /me and rejects requests without a token", async () => {
    const user = await registerUser("erin");
    const me = await request(app).get("/api/auth/me").set(auth(user));
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(user.id);
    const anon = await request(app).get("/api/auth/me");
    expect(anon.status).toBe(401);
  });
});

describe("sessions, refresh rotation, and logout", () => {
  it("rotates the refresh token and issues a new access token", async () => {
    const user = await registerUser("frank");
    const res = await request(app).post("/api/auth/refresh-token").set("Cookie", user.refreshCookie);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    const newCookie = extractRefreshCookie(res.headers["set-cookie"]);
    expect(newCookie).toBeTruthy();
    expect(newCookie).not.toBe(user.refreshCookie);
  });

  it("rejects reuse of a rotated refresh token and revokes all sessions", async () => {
    const user = await registerUser("gina");
    const first = await request(app).post("/api/auth/refresh-token").set("Cookie", user.refreshCookie);
    const rotated = extractRefreshCookie(first.headers["set-cookie"]);

    // Replay the original (now rotated-out) token.
    const replay = await request(app).post("/api/auth/refresh-token").set("Cookie", user.refreshCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe("refresh_reuse_detected");

    // The legitimately rotated token must also be dead now.
    const after = await request(app).post("/api/auth/refresh-token").set("Cookie", rotated);
    expect(after.status).toBe(401);
    // And the previously issued access token no longer works.
    const me = await request(app).get("/api/auth/me").set(auth(user));
    expect(me.status).toBe(401);
  });

  it("rejects a missing or malformed refresh token", async () => {
    const none = await request(app).post("/api/auth/refresh-token");
    expect(none.status).toBe(401);
    const bad = await request(app).post("/api/auth/refresh-token").set("Cookie", "fb_refresh=not-a-jwt");
    expect(bad.status).toBe(401);
  });

  it("revokes the session on logout so access and refresh stop working", async () => {
    const user = await registerUser("hank");
    const out = await request(app).post("/api/auth/logout").set("Cookie", user.refreshCookie);
    expect(out.status).toBe(204);
    const me = await request(app).get("/api/auth/me").set(auth(user));
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe("session_revoked");
    const refresh = await request(app).post("/api/auth/refresh-token").set("Cookie", user.refreshCookie);
    expect(refresh.status).toBe(401);
  });

  it("rejects an expired access token", async () => {
    const user = await registerUser("ivy");
    const expired = jwt.sign({ sub: user.id, role: "user", sid: "x" }, config.accessTokenSecret, { expiresIn: -10 });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("token_expired");
  });

  it("rejects a session whose expiry has passed", async () => {
    const user = await registerUser("jack");
    const { getDb } = await import("../src/db/index.js");
    await getDb().query("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE user_id = $1", [user.id]);
    const me = await request(app).get("/api/auth/me").set(auth(user));
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe("session_revoked");
  });

  it("rejects cross-origin state-changing requests from disallowed origins", async () => {
    const res = await request(app).post("/api/auth/login").set("Origin", "https://evil.example").send({ email: "a@b.co", password: "x" });
    expect(res.status).toBe(403);
  });
});
