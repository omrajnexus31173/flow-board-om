// PostgreSQL schema for Flow Board. Applied by `migrate()` in db/index.ts and tracked in
// `schema_migrations`. The same DDL is kept in `BE/db/postgres/001_init.sql` for review.
//
// Row Level Security is enabled on every table with NO policies. The API connects as the
// table owner (a server-side role), which bypasses RLS, so the browser never reaches the
// tables directly. A role without BYPASSRLS would see no rows, which is the intended
// fail-closed behavior for the public anon/authenticated roles.

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

const INITIAL_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY,
  username      TEXT NOT NULL,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users (username);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  id                 UUID PRIMARY KEY,
  user_id            UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL,
  ip                 TEXT,
  user_agent         TEXT,
  revoked            BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at         TIMESTAMPTZ NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS organizations (
  id          UUID PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_by  UUID NOT NULL REFERENCES users (id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Names are unique per creator, case-insensitively. A global index would let one user's name
-- block everyone else and reveal other users' organization names.
CREATE UNIQUE INDEX IF NOT EXISTS idx_orgs_owner_name ON organizations (created_by, lower(name));

CREATE TABLE IF NOT EXISTS organization_members (
  id              UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role            TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_members_unique ON organization_members (organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members (user_id);

CREATE TABLE IF NOT EXISTS boards (
  id              UUID PRIMARY KEY,
  name            TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  created_by      UUID NOT NULL REFERENCES users (id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_boards_org ON boards (organization_id);

CREATE TABLE IF NOT EXISTS cards (
  id          UUID PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'up_next' CHECK (status IN ('up_next', 'in_progress', 'done')),
  board_id    UUID NOT NULL REFERENCES boards (id) ON DELETE CASCADE,
  created_by  UUID NOT NULL REFERENCES users (id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cards_board_status ON cards (board_id, status);

CREATE TABLE IF NOT EXISTS contact_messages (
  id         UUID PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  message    TEXT NOT NULL,
  ip         TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions            ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE boards              ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards               ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_messages    ENABLE ROW LEVEL SECURITY;
`;

export const migrations: Migration[] = [{ version: 1, name: "initial_postgres_schema", sql: INITIAL_SCHEMA }];
