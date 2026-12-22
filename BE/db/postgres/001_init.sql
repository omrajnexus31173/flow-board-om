-- Flow Board: PostgreSQL schema (version 1).
-- The API applies this same DDL on startup through BE/src/db/migrations.ts (tracked in
-- schema_migrations). Keep the two in sync. This file is for review and manual setup only.
--
-- Target: a DEDICATED database. The app uses CREATE TABLE IF NOT EXISTS, so it will not
-- alter a table that already exists with a different shape. Do not point DATABASE_URL at a
-- database that holds another schema (for example, a table named "users" with a "password"
-- column) until that schema has been reconciled or replaced.
--
-- Access model: the API connects with a server-side role (never shipped to the browser).
-- Row Level Security is enabled on every table with NO policies, so the public anon key
-- cannot read or write data directly; all authorization happens in the API layer.

-- gen_random_uuid() is built into PostgreSQL 13+, so no extension is required.
create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  username      text not null,
  email         text not null,
  password_hash text not null,
  role          text not null default 'user' check (role in ('user', 'admin')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists users_username_key on users (username);
create unique index if not exists users_email_key on users (lower(email));

create table if not exists sessions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references users (id) on delete cascade,
  refresh_token_hash text not null,
  ip                 text,
  user_agent         text,
  revoked            boolean not null default false,
  expires_at         timestamptz not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists sessions_user_idx on sessions (user_id);

create table if not exists organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text not null default '',
  created_by  uuid not null references users (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Org names are unique per creator, case-insensitively (matches SQLite migration v3).
create unique index if not exists organizations_owner_name_key on organizations (created_by, lower(name));

create table if not exists organization_members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id         uuid not null references users (id) on delete cascade,
  role            text not null default 'user' check (role in ('user', 'admin')),
  created_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index if not exists org_members_user_idx on organization_members (user_id);

create table if not exists boards (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  description     text not null default '',
  organization_id uuid not null references organizations (id) on delete cascade,
  created_by      uuid not null references users (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists boards_org_idx on boards (organization_id);

create table if not exists cards (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text not null default '',
  status      text not null default 'up_next' check (status in ('up_next', 'in_progress', 'done')),
  board_id    uuid not null references boards (id) on delete cascade,
  created_by  uuid not null references users (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists cards_board_status_idx on cards (board_id, status);

create table if not exists contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  message    text not null,
  ip         text,
  created_at timestamptz not null default now()
);

-- Lock the tables down for the public anon/authenticated API roles.
-- Note: enabling RLS without policies denies anon/authenticated roles. The API must connect as a
-- role that bypasses RLS (table owner or a role with BYPASSRLS). Verify this before go-live.
alter table users               enable row level security;
alter table sessions            enable row level security;
alter table organizations       enable row level security;
alter table organization_members enable row level security;
alter table boards              enable row level security;
alter table cards               enable row level security;
alter table contact_messages    enable row level security;
