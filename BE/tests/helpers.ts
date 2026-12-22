import request from "supertest";
import { createApp } from "../src/app.js";
import { initDatabase, resetDb } from "../src/db/index.js";

export const app = createApp();

/** Opens the in-memory test database once per file and clears its rows. */
export async function freshDb() {
  await initDatabase("pglite:memory");
  await resetDb();
}

let counter = 0;
export interface TestUser {
  username: string;
  email: string;
  password: string;
  token: string;
  id: string;
  refreshCookie: string;
}

/** Registers a unique user via the real API and returns its access token and refresh cookie. */
export async function registerUser(prefix = "user"): Promise<TestUser> {
  counter += 1;
  const username = `${prefix}${counter}_${Date.now().toString(36)}`.slice(0, 30);
  const email = `${username}@example.com`;
  const password = "Password123!";
  const res = await request(app).post("/api/auth/register").send({ username, email, password });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return {
    username,
    email,
    password,
    token: res.body.accessToken,
    id: res.body.user.id,
    refreshCookie: extractRefreshCookie(res.headers["set-cookie"]),
  };
}

export function extractRefreshCookie(setCookie: string[] | string | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const found = list.find((c) => c.startsWith("fb_refresh="));
  if (!found) return "";
  return found.split(";")[0];
}

export function auth(user: TestUser) {
  return { Authorization: `Bearer ${user.token}` };
}
