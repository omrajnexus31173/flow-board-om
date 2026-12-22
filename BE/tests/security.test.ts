import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { app, freshDb, registerUser, auth, extractRefreshCookie } from "./helpers.js";
import { config } from "../src/config.js";
import { mapError } from "../src/lib/errors.js";
import { getDb } from "../src/db/index.js";

/** Builds an unsigned JWT ("alg": "none") by hand; jsonwebtoken refuses to produce one. */
function unsignedToken(payload: Record<string, unknown>): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "none", typ: "JWT" })}.${enc(payload)}.`;
}

beforeEach(async () => {
  await freshDb();
});

describe("token verification", () => {
  it("rejects an unsigned token (alg none)", async () => {
    const token = unsignedToken({ sub: "u", sid: "s", role: "admin", exp: Math.floor(Date.now() / 1000) + 600 });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("invalid_token");
  });

  it("rejects a token signed with a different secret", async () => {
    const forged = jwt.sign({ sub: "u", sid: "s", role: "admin" }, "attacker-secret-attacker-secret", {
      algorithm: "HS256",
      expiresIn: 600,
    });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${forged}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("invalid_token");
  });

  it("rejects a refresh token presented as an access token (separate keys)", async () => {
    const user = await registerUser("sec_a");
    const refresh = extractRefreshCookie(
      (await request(app).post("/api/auth/refresh-token").set("Cookie", user.refreshCookie)).headers["set-cookie"],
    );
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${refresh.split("=")[1]}`);
    expect(res.status).toBe(401);
  });

  it("rejects an access token that is not HS256 even if the secret matches", async () => {
    const user = await registerUser("sec_b");
    const hs512 = jwt.sign({ sub: user.id, sid: "x", role: "user" }, config.accessTokenSecret, { algorithm: "HS512", expiresIn: 600 });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${hs512}`);
    expect(res.status).toBe(401);
  });

  it("rejects an expired access token with token_expired", async () => {
    const user = await registerUser("sec_c");
    const expired = jwt.sign({ sub: user.id, sid: "x", role: "user", exp: Math.floor(Date.now() / 1000) - 10 }, config.accessTokenSecret, {
      algorithm: "HS256",
    });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("token_expired");
  });
});

describe("SQL injection", () => {
  it("does not authenticate with an injected identifier", async () => {
    const user = await registerUser("sec_inj");
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "' OR '1'='1' --", password: "anything-at-all" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("invalid_credentials");
    expect(user.id).toBeTruthy();
  });

  it("stores injection text in organization names literally and keeps the table intact", async () => {
    const user = await registerUser("sec_org");
    const name = "x'); DROP TABLE organizations; --";
    const created = await request(app).post("/api/org/create").set(auth(user)).send({ orgName: name });
    expect(created.status).toBe(201);
    expect(created.body.organization.orgName).toBe(name);
    const list = await request(app).get("/api/org/").set(auth(user));
    expect(list.status).toBe(200);
    const names = JSON.stringify(list.body);
    expect(names).toContain("DROP TABLE organizations");
    const [count] = await getDb().query<{ c: number }>("SELECT COUNT(*)::int AS c FROM organizations");
    expect(count.c).toBe(1);
  });

  it("treats injected path ids as plain values (404, never 500)", async () => {
    const user = await registerUser("sec_path");
    const res = await request(app)
      .get("/api/org/%27%20OR%201%3D1--/members")
      .set(auth(user));
    expect([400, 404]).toContain(res.status);
    const card = await request(app).patch("/api/card/1%20OR%201%3D1/status").set(auth(user)).send({ status: "done" });
    expect(card.status).toBe(404);
  });

  it("rejects an injected status value at validation, before any query", async () => {
    const user = await registerUser("sec_status");
    const org = await request(app).post("/api/org/create").set(auth(user)).send({ orgName: "Status org" });
    const board = await request(app).post(`/api/board/${org.body.organization.id}`).set(auth(user)).send({ name: "B" });
    const card = await request(app).post(`/api/card/${board.body.board.id}`).set(auth(user)).send({ title: "T" });
    const res = await request(app).patch(`/api/card/${card.body.card.id}/status`).set(auth(user)).send({ status: "done' OR '1'='1" });
    expect(res.status).toBe(400);
  });
});

describe("origin protection and CORS", () => {
  it("rejects a state-changing request from a foreign origin", async () => {
    const res = await request(app).post("/api/auth/logout").set("Origin", "https://evil.example");
    expect(res.status).toBe(403);
  });

  it("allows the configured client origin", async () => {
    const res = await request(app).post("/api/auth/logout").set("Origin", "http://localhost:5173");
    expect(res.status).toBe(204);
  });

  it("does not grant CORS to unknown origins", async () => {
    const res = await request(app).get("/api/health").set("Origin", "https://evil.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("grants CORS with credentials only to configured origins", async () => {
    const res = await request(app).get("/api/health").set("Origin", "http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });
});

describe("refresh cookie and headers", () => {
  it("sets the refresh cookie httpOnly, scoped to /api/auth, SameSite=Lax", async () => {
    const res = await request(app).post("/api/auth/register").send({
      username: "sec_cookie",
      email: "sec_cookie@example.com",
      password: "Password123",
    });
    const raw = ([] as string[]).concat(res.headers["set-cookie"] ?? []).find((c) => c.startsWith("fb_refresh="));
    expect(raw).toBeDefined();
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/Path=\/api\/auth/);
    expect(raw).toMatch(/SameSite=Lax/i);
  });

  it("never sets a secret in the non-httpOnly session hint cookie", async () => {
    const res = await request(app).post("/api/auth/register").send({
      username: "sec_hint",
      email: "sec_hint@example.com",
      password: "Password123",
    });
    const hint = ([] as string[]).concat(res.headers["set-cookie"] ?? []).find((c) => c.startsWith("fb_session="));
    expect(hint).toBeDefined();
    expect(hint).not.toMatch(/HttpOnly/i);
    expect(hint).toMatch(/^fb_session=1;/);
  });

  it("sends the standard hardening headers", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toMatch(/default-src 'self'/);
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("information exposure", () => {
  it("maps unexpected errors to a generic message without internal details", () => {
    const mapped = mapError(new Error("SQLITE_ERROR: no such column: secret_column near SELECT"));
    expect(mapped.statusCode).toBe(500);
    expect(mapped.code).toBe("internal_error");
    expect(mapped.message).toBe("An unexpected error occurred");
    expect(mapped.message).not.toMatch(/SQL|column|secret/i);
  });

  it("returns 404 for unknown API routes without a stack trace", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.js/);
  });

  it("returns the same 401 for a wrong password and an unknown account", async () => {
    const user = await registerUser("sec_enum");
    const wrong = await request(app).post("/api/auth/login").send({ email: user.username, password: "WrongPassword1" });
    const unknown = await request(app).post("/api/auth/login").send({ email: "nobody_here_x", password: "WrongPassword1" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });
});

describe("rate limiting", () => {
  it("answers over-limit login attempts with 429 rate_limited", async () => {
    // The shared test app uses a high limit; build a second app from the same route factory with limit 3.
    const { buildRouter } = await import("../src/routes/index.js");
    const { default: express } = await import("express");
    const { default: cookieParser } = await import("cookie-parser");
    const limited = express();
    limited.use(express.json());
    limited.use(cookieParser());
    limited.use("/api", buildRouter({ authLimit: 3 }));
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      statuses.push((await request(limited).post("/api/auth/login").send({ email: "nobody_x", password: "WrongPassword1" })).status);
    }
    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(statuses.slice(3)).toEqual([429, 429]);
  });
});

describe("content security policy", () => {
  it("restricts scripts and frames to the same origin", async () => {
    const res = await request(app).get("/api/health");
    const csp = String(res.headers["content-security-policy"]);
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp).toMatch(/script-src 'self'/);
    expect(csp).toMatch(/frame-ancestors 'self'/);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-eval/);
  });
});
