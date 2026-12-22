import { getDb } from "../db/index.js";
import { isUuid, iso } from "../db/values.js";
import type { User, UserRole } from "../types.js";

interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    createdAt: iso(row.created_at),
  };
}

export const userRepo = {
  async findByUsername(username: string): Promise<User | null> {
    const rows = await getDb().query<UserRow>("SELECT * FROM users WHERE username = $1", [username]);
    return rows[0] ? mapUser(rows[0]) : null;
  },

  async findByEmail(email: string): Promise<User | null> {
    const rows = await getDb().query<UserRow>("SELECT * FROM users WHERE lower(email) = lower($1)", [email]);
    return rows[0] ? mapUser(rows[0]) : null;
  },

  async findById(id: string): Promise<User | null> {
    if (!isUuid(id)) return null;
    const rows = await getDb().query<UserRow>("SELECT * FROM users WHERE id = $1", [id]);
    return rows[0] ? mapUser(rows[0]) : null;
  },

  /** Looks up by username or email, and returns the password hash (never expose to clients). */
  async findByLogin(identifier: string): Promise<(User & { passwordHash: string }) | null> {
    const login = identifier.trim();
    const rows = await getDb().query<UserRow>(
      "SELECT * FROM users WHERE username = $1 OR lower(email) = lower($1)",
      [login],
    );
    return rows[0] ? { ...mapUser(rows[0]), passwordHash: rows[0].password_hash } : null;
  },

  async create(input: { id: string; username: string; email: string; passwordHash: string; role?: UserRole }): Promise<User> {
    await getDb().query("INSERT INTO users (id, username, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)", [
      input.id,
      input.username,
      input.email,
      input.passwordHash,
      input.role ?? "user",
    ]);
    return (await this.findById(input.id))!;
  },
};
