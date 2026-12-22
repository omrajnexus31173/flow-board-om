import path from "node:path";
import crypto from "node:crypto";
import { normalizePem } from "./db/tls.js";

function env(name: string, fallback?: string): string {
  const value = process.env[name];
  return value && value.length > 0 ? value : (fallback ?? "");
}

const nodeEnv = env("NODE_ENV", "development").toLowerCase();
const isProduction = nodeEnv === "production";

function secret(name: string): string {
  const value = process.env[name];
  if (value && value.length >= 16) return value;
  if (isProduction) {
    throw new Error(
      `Missing or too short required environment variable ${name} (production needs >= 16 chars)`,
    );
  }
  // Development-only generated secret so local runs work without env files.
  const generated = crypto.randomBytes(32).toString("hex");
  console.warn(
    `[config] Using an auto-generated dev secret for ${name}. Set ${name} in production.`,
  );
  return generated;
}

const cwd = process.cwd();

// Access and refresh tokens must never share a key: a leaked access secret must not mint refresh tokens.
if (isProduction && process.env.ACCESS_TOKEN_SECRET && process.env.ACCESS_TOKEN_SECRET === process.env.REFRESH_TOKEN_SECRET) {
  throw new Error("ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different in production");
}

// Database. Production requires a PostgreSQL URL (Supabase). Local development uses a persistent
// PGlite data directory by default; tests set "pglite:memory" explicitly.
const databaseUrl = env("DATABASE_URL", isProduction ? "" : `pglite:${path.join(process.cwd(), "data", "flow-board-dev")}`);
if (isProduction && !/^postgres(ql)?:\/\//.test(databaseUrl)) {
  throw new Error("DATABASE_URL must be a postgres:// or postgresql:// connection string in production");
}

const clientOrigins = env("CLIENT_ORIGIN")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

export const config = {
  nodeEnv,
  isProduction,
  port: Number(env("PORT", "5001")) || 5001,
  databaseUrl,
  // Optional PEM CA certificate for verifying the database TLS certificate (Supabase CA).
  // Literal "\n" escapes from single-line environment variables are normalised by normalizePem.
  databaseCaCert: normalizePem(env("DATABASE_CA_CERT", "")),
  accessTokenSecret: secret("ACCESS_TOKEN_SECRET"),
  refreshTokenSecret: secret("REFRESH_TOKEN_SECRET"),
  accessTokenTtl: env("ACCESS_TOKEN_TTL", "15m"),
  refreshTokenTtlSeconds: Number(env("REFRESH_TOKEN_TTL_DAYS", "7")) * 24 * 60 * 60,
  clientOrigins,
  // Public base URL of the site. Used to decide whether HTTPS-only browser directives apply.
  publicUrl: env("PUBLIC_URL", ""),
  // Cross-origin means the frontend and API are on different domains (e.g. two
  // Vercel projects). Same-origin deployments can use the safer "lax" cookie.
  crossOrigin: env("CROSS_ORIGIN", "false").toLowerCase() === "true",
  cookieName: env("REFRESH_COOKIE_NAME", "fb_refresh"),
  // Where the built SPA lives so the API server can also serve it in production.
  feDist: env("FE_DIST", path.resolve(cwd, "..", "FE", "dist")),
  rateLimit: {
    windowMs: 15 * 60 * 1000,
    max: Number(env("RATE_LIMIT_MAX", "30")),
  },
  bcryptRounds: Number(env("BCRYPT_ROUNDS", "11")),
};

export type AppConfig = typeof config;
