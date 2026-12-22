import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { hashToken } from "./ids.js";
import type { UserRole } from "../types.js";

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  sid: string;
}

export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  typ: "refresh";
  /** Unique per token so every rotation yields a distinct value, even within one second. */
  jti: string;
}

/** The only JWT algorithm this service issues or accepts. */
const JWT_ALG = "HS256" as const;

export function signAccessToken(userId: string, role: UserRole, sessionId: string): string {
  const payload: AccessTokenPayload = { sub: userId, role, sid: sessionId };
  return jwt.sign(payload, config.accessTokenSecret, {
    algorithm: JWT_ALG,
    expiresIn: config.accessTokenTtl as jwt.SignOptions["expiresIn"],
  });
}

export function signRefreshToken(userId: string, sessionId: string): string {
  const payload: RefreshTokenPayload = { sub: userId, sid: sessionId, typ: "refresh", jti: crypto.randomUUID() };
  return jwt.sign(payload, config.refreshTokenSecret, { algorithm: JWT_ALG, expiresIn: config.refreshTokenTtlSeconds });
}

export type VerifyResult<T> =
  | { ok: true; payload: T }
  | { ok: false; reason: "malformed" | "expired" };

export function verifyAccessToken(token: string): VerifyResult<AccessTokenPayload> {
  try {
    const payload = jwt.verify(token, config.accessTokenSecret, { algorithms: [JWT_ALG] }) as AccessTokenPayload;
    if (!payload.sub || !payload.sid) return { ok: false, reason: "malformed" };
    return { ok: true, payload };
  } catch (err) {
    return { ok: false, reason: (err as jwt.TokenExpiredError).name === "TokenExpiredError" ? "expired" : "malformed" };
  }
}

export function verifyRefreshToken(token: string): VerifyResult<RefreshTokenPayload> {
  try {
    const payload = jwt.verify(token, config.refreshTokenSecret, { algorithms: [JWT_ALG] }) as RefreshTokenPayload;
    if (!payload.sub || !payload.sid || payload.typ !== "refresh") {
      return { ok: false, reason: "malformed" };
    }
    return { ok: true, payload };
  } catch (err) {
    return { ok: false, reason: (err as jwt.TokenExpiredError).name === "TokenExpiredError" ? "expired" : "malformed" };
  }
}

export { hashToken };
