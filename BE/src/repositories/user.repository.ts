import { getDb } from "../db/index.js";
import type { User, UserRole } from "../types.js";

interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

function mapUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

export const userRepo = {
  findByUsername(username: string): User | null {
    const row = getDb()
      .prepare("SELECT * FROM users WHERE username = ?")
      .get(username) as UserRow | undefined;
    return row ? mapUser(row) : null;
  },

  findByEmail(email: string): User | null {
    const row = getDb()
      .prepare("SELECT * FROM users WHERE lower(email) = lower(?)")
      .get(email) as UserRow | undefined;
    return row ? mapUser(row) : null;
  },

  findById(id: string): User | null {
    const row = getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
    return row ? mapUser(row) : null;
  },

  /** Returns the user row including the password hash (never expose to clients). */
  findWithPasswordByUsername(username: string): (User & { passwordHash: string }) | null {
    const row = getDb()
      .prepare("SELECT * FROM users WHERE username = ?")
      .get(username) as UserRow | undefined;
    return row ? { ...mapUser(row), passwordHash: row.password_hash } : null;
  },

  findByLogin(identifier: string): (User & { passwordHash: string }) | null {
    const login = identifier.trim();
    const row = getDb()
      .prepare("SELECT * FROM users WHERE username = ? OR lower(email) = lower(?)")
      .get(login, login) as UserRow | undefined;
    return row ? { ...mapUser(row), passwordHash: row.password_hash } : null;
  },

  create(input: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    role?: UserRole;
  }): User {
    getDb()
      .prepare(
        "INSERT INTO users (id, username, email, password_hash, role) VALUES (?, ?, ?, ?, ?)",
      )
      .run(input.id, input.username, input.email, input.passwordHash, input.role ?? "user");
    return this.findById(input.id)!;
  },
};
