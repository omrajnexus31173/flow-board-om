import { getDb } from "../db/index.js";
import { isUuid, iso } from "../db/values.js";
import { hashToken } from "../lib/ids.js";

export interface SessionRow {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  ip: string | null;
  user_agent: string | null;
  revoked: boolean;
  expires_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  revoked: boolean;
  expiresAt: string;
}

function mapSession(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    refreshTokenHash: row.refresh_token_hash,
    revoked: row.revoked,
    expiresAt: iso(row.expires_at),
  };
}

export const sessionRepo = {
  /** Creates a session. Expiry is computed by the database clock. */
  async create(input: {
    id: string;
    userId: string;
    refreshToken: string;
    ip: string | null;
    userAgent: string | null;
    ttlSeconds: number;
  }): Promise<void> {
    await getDb().query(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, ip, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + make_interval(secs => $6))`,
      [input.id, input.userId, hashToken(input.refreshToken), input.ip, input.userAgent, input.ttlSeconds],
    );
  },

  /** Stores the hash of a freshly rotated refresh token for an existing session. */
  async rotate(sessionId: string, refreshToken: string, ttlSeconds: number): Promise<void> {
    await getDb().query(
      `UPDATE sessions SET refresh_token_hash = $1, updated_at = now(),
         expires_at = now() + make_interval(secs => $2)
       WHERE id = $3`,
      [hashToken(refreshToken), ttlSeconds, sessionId],
    );
  },

  async findById(sessionId: string): Promise<SessionRecord | null> {
    if (!isUuid(sessionId)) return null;
    const rows = await getDb().query<SessionRow>("SELECT * FROM sessions WHERE id = $1", [sessionId]);
    return rows[0] ? mapSession(rows[0]) : null;
  },

  async revoke(sessionId: string): Promise<void> {
    if (!isUuid(sessionId)) return;
    await getDb().query("UPDATE sessions SET revoked = TRUE, updated_at = now() WHERE id = $1", [sessionId]);
  },

  /** Revokes every session for a user (used on refresh-token reuse detection). */
  async revokeAllForUser(userId: string): Promise<void> {
    if (!isUuid(userId)) return;
    await getDb().query("UPDATE sessions SET revoked = TRUE, updated_at = now() WHERE user_id = $1", [userId]);
  },

  async deleteExpired(): Promise<void> {
    await getDb().query("DELETE FROM sessions WHERE expires_at <= now()");
  },
};
