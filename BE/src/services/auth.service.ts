import bcrypt from "bcryptjs";
import { config } from "../config.js";
import { hashToken, newId } from "../lib/ids.js";
import { AppError, errors } from "../lib/errors.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../lib/tokens.js";
import { sessionRepo } from "../repositories/session.repository.js";
import { userRepo } from "../repositories/user.repository.js";
import type { User } from "../types.js";

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export interface AuthResult {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

async function startSession(user: User, meta: RequestMeta): Promise<AuthResult> {
  const sessionId = newId();
  const refreshToken = signRefreshToken(user.id, sessionId);
  await sessionRepo.create({
    id: sessionId,
    userId: user.id,
    refreshToken,
    ip: meta.ip,
    userAgent: meta.userAgent,
    ttlSeconds: config.refreshTokenTtlSeconds,
  });
  const accessToken = signAccessToken(user.id, user.role, sessionId);
  return { user, accessToken, refreshToken };
}

export const authService = {
  async register(input: { username: string; email: string; password: string }, meta: RequestMeta): Promise<AuthResult> {
    if (await userRepo.findByUsername(input.username)) {
      throw errors.conflict("Username is already taken");
    }
    if (await userRepo.findByEmail(input.email)) {
      throw errors.conflict("Email is already registered");
    }
    const passwordHash = await bcrypt.hash(input.password, config.bcryptRounds);
    const user = await userRepo.create({
      id: newId(),
      username: input.username,
      email: input.email.toLowerCase(),
      passwordHash,
    });
    return await startSession(user, meta);
  },

  async login(input: { identifier: string; password: string }, meta: RequestMeta): Promise<AuthResult> {
    const record = await userRepo.findByLogin(input.identifier);
    // Always run a bcrypt comparison to keep timing consistent for unknown users.
    const hash = record?.passwordHash ?? "$2a$11$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv";
    const ok = await bcrypt.compare(input.password, hash);
    if (!record || !ok) throw errors.invalidCredentials();
    const { passwordHash: _ignored, ...user } = record;
    return await startSession(user, meta);
  },

  /**
   * Rotates the refresh token. Presenting a token whose hash no longer matches
   * the session (i.e. an already-rotated token) is treated as theft: every
   * session for that user is revoked.
   */
  async refresh(refreshToken: string | undefined, meta: RequestMeta): Promise<RefreshResult & { user: User }> {
    if (!refreshToken) throw errors.unauthorized("Refresh token missing");
    const verified = verifyRefreshToken(refreshToken);
    if (!verified.ok) {
      throw new AppError(
        "Refresh token invalid or expired",
        401,
        verified.reason === "expired" ? "refresh_expired" : "invalid_refresh_token",
      );
    }
    const session = await sessionRepo.findById(verified.payload.sid);
    if (!session || session.userId !== verified.payload.sub) {
      throw errors.unauthorized("Session not found");
    }
    if (session.revoked) {
      throw errors.unauthorized("Session has been revoked");
    }
    if (session.refreshTokenHash !== hashToken(refreshToken)) {
      // Reuse detected: a previously rotated token was presented again.
      await sessionRepo.revokeAllForUser(session.userId);
      throw new AppError(
        "Refresh token reuse detected. All sessions were revoked.",
        401,
        "refresh_reuse_detected",
      );
    }
    const user = await userRepo.findById(session.userId);
    if (!user) throw errors.unauthorized("User not found");

    const nextRefresh = signRefreshToken(user.id, session.id);
    await sessionRepo.rotate(session.id, nextRefresh, config.refreshTokenTtlSeconds);
    const accessToken = signAccessToken(user.id, user.role, session.id);
    return { user, accessToken, refreshToken: nextRefresh };
  },

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const verified = verifyRefreshToken(refreshToken);
    if (!verified.ok) return;
    await sessionRepo.revoke(verified.payload.sid);
  },
};

