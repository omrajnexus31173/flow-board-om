import { getDb } from "../db/index.js";
import { hashToken } from "../lib/ids.js";

export interface SessionRow {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  ip: string | null;
  user_agent: string | null;
  revoked: number;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export const sessionRepo = {
  /** Creates a session. Expiry is computed by SQLite so it matches datetime('now'). */
  create(input: {
    id: string;
    userId: string;
    refreshToken: string;
    ip: string | null;
    userAgent: string | null;
    ttlSeconds: number;
  }): void {
    getDb()
      .prepare(
        `INSERT INTO sessions (id, user_id, refresh_token_hash, ip, user_agent, expires_at)
         VALUES (?, ?, ?, ?, ?, datetime('now', '+' || ? || ' seconds'))`,
      )
      .run(
        input.id,
        input.userId,
        hashToken(input.refreshToken),
        input.ip,
        input.userAgent,
        input.ttlSeconds,
      );
  },

  /** Stores the hash of a freshly rotated refresh token for an existing session. */
  rotate(sessionId: string, refreshToken: string, ttlSeconds: number): void {
    getDb()
      .prepare(
        `UPDATE sessions SET refresh_token_hash = ?, updated_at = datetime('now'),
           expires_at = datetime('now', '+' || ? || ' seconds')
         WHERE id = ?`,
      )
      .run(hashToken(refreshToken), ttlSeconds, sessionId);
  },

  findById(sessionId: string): SessionRow | null {
    return (getDb().prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId) as SessionRow | undefined) ?? null;
  },

  revoke(sessionId: string): void {
    getDb()
      .prepare("UPDATE sessions SET revoked = 1, updated_at = datetime('now') WHERE id = ?")
      .run(sessionId);
  },

  /** Revokes every session for a user (used on refresh-token reuse detection). */
  revokeAllForUser(userId: string): void {
    getDb()
      .prepare("UPDATE sessions SET revoked = 1, updated_at = datetime('now') WHERE user_id = ?")
      .run(userId);
  },

  deleteExpired(): void {
    getDb().prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
  },
};
