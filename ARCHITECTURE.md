# Flow Board — Reconstruction Architecture

## 1. Reference inspection summary

Two references were inspected:

- **Live site** (`flow-board-xi-peach.vercel.app`): a minimal but polished marketing
  landing (hero "Your team's work, all in one board", three-step "everything your team
  needs" section, three-step "from first thought to finished work" section, final CTA,
  footer). The visual language is a light, spacious SaaS look built on **DM Sans** (text),
  **Space Grotesk** (display) and **DM Mono** (mono), with a blue primary (`#3a63f3` /
  `#6558e8`) on a light `#f6f8fb` canvas and a navy `#0e1726` dark theme.
- **Source repo** (`Tirth678/flow-board`, MIT/ISC-ish monorepo): Vite + React 19 + React
  Router + Tailwind v4 frontend and Express + MongoDB/Mongoose backend. It defines the full
  API contract, data model, and authorization rules that this reconstruction re-implements
  on a relational database with improved security.

### What can be reproduced (and was)
Public site (8 routes), auth (register/login/refresh/logout), organizations (CRUD +
members + invite-by-username), boards (CRUD), cards (CRUD + status moves across
`up_next` / `in_progress` / `done`), drag-and-drop, light/dark themes, responsive layouts.

### What required a better implementation (documented, not invented)
- **Relational DB instead of MongoDB**: the brief mandates a normalized relational schema.
  Production uses PostgreSQL (Supabase) through `pg`. Tests and local development run the
  same SQL on PGlite (PostgreSQL 16 compiled to WebAssembly). An earlier SQLite version was
  replaced because Vercel's serverless filesystem does not persist.
- **In-memory `localStorage` access tokens → HTTP-only cookie refresh + in-memory access
  token** with short TTL and silent refresh, eliminating token theft from `localStorage`.
- **Refresh-token rotation + reuse detection** (rotating hash per session; reuse revokes
  all sessions for the user).
- **Centralized validation, error handling, and authorization middleware** missing in parts
  of the original.
- **Same-origin architecture** (Vite dev proxy + single Node server in prod) to avoid the
  cross-origin cookie/CORS fragility in the original.

## 2. Technology stack

- **Frontend**: Vite 6, React 18, TypeScript, React Router 7 (declarative `BrowserRouter` with lazy-loaded routes),
  Tailwind CSS v4 (CSS-variable design tokens), Lucide icons, `@dnd-kit` (accessible,
  touch-friendly drag & drop).
- **Backend**: Node + Express + TypeScript (tsx in dev, compiled for prod), pg (PostgreSQL),
  bcryptjs (password hashing), jsonwebtoken (access + refresh tokens), helmet, cors,
  cookie-parser, express-rate-limit.
- **DB**: PostgreSQL (Supabase in production; PGlite for tests and local development).
  Schema and migrations in `BE/src/db/migrations.ts`, with row level security enabled on every table.
- **Tests**: Vitest for backend (supertest integration) and frontend (Testing Library +
  jsdom). Playwright config for E2E (run where browsers are available).

## 3. Project layout

```
flow-board-om/                # this repository (arena branch)
├── README.md                 # setup, env, run, test, deploy docs
├── ARCHITECTURE.md           # this file
├── docker/                   # Dockerfile + compose for single-server deploy
├── BE/                       # Express API + relational DB
│   ├── src/
│   │   ├── server.ts         # entry: API + optional static SPA serving
│   │   ├── app.ts            # express app (middlewares, routes, error handler)
│   │   ├── config.ts         # env config
│   │   ├── db/               # connection, migration runner, schema.sql
│   │   ├── middlewares/      # auth, validation, errorHandler, rateLimit, notFound
│   │   ├── routes/           # auth, organizations, boards, cards, health
│   │   ├── controllers/      # request handling
│   │   ├── services/         # business logic + authorization
│   │   ├── repositories/     # DB access layer
│   │   └── test/             # integration tests (vitest + supertest)
│   └── vercel.json
└── FE/                       # React SPA
    ├── src/
    │   ├── main.tsx, App.tsx # router
    │   ├── styles/           # tailwind + design tokens
    │   ├── lib/              # api client, auth context, utils
    │   ├── components/ui/    # button, input, card, modal, toast, ...
    │   ├── components/blocks/# landing sections
    │   ├── pages/public/     # /, /about, /pricing, /faq, /contact, /privacy, /login, /signup
    │   └── pages/app/        # /app, /app/organizations, board workspace
    └── vercel.json
```

## 4. Data model (relational)

`users` 1—N `organization_members` N—1 `organizations` 1—N `boards` 1—N `cards`,
plus `sessions` for refresh tokens (FK → users, cascade).

- `users(id, username UNIQUE, email UNIQUE, password_hash, role, created/updated_at)`
- `sessions(id, user_id FK, refresh_token_hash, ip, user_agent, revoked, expires_at, ...)`
- `organizations(id, name, description, created_by FK, created/updated_at)` UNIQUE(name, created_by)
- `organization_members(id, organization_id FK, user_id FK, role, created_at)` UNIQUE(org,user)
- `boards(id, name, description, organization_id FK, created_by FK, created/updated_at)`
- `cards(id, title, description, status, board_id FK, created_by FK, created/updated_at)`

FKs use `ON DELETE CASCADE` so deleting an org removes its members/boards/cards, and
deleting a board removes its cards — verifiable by tests.

## 5. API contract (same-origin `/api`)

Auth: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh-token`,
`POST /auth/logout`, `GET /auth/me`.
Organizations: `GET /organizations`, `POST /organizations`, `GET /organizations/:id`,
`PATCH /organizations/:id`, `DELETE /organizations/:id`, `GET /organizations/:id/members`,
`POST /organizations/:id/invite`, `DELETE /organizations/:id/members/:userId`,
`GET /organizations/summary`.
Boards: `POST /organizations/:orgId/boards`, `GET /organizations/:orgId/boards`,
`GET /boards/:boardId`, `DELETE /boards/:boardId`.
Cards: `POST /boards/:boardId/cards`, `GET /boards/:boardId/cards`,
`PATCH /cards/:cardId`, `DELETE /cards/:cardId`.
Health: `GET /health`.

Protected routes require `Authorization: Bearer <accessToken>`; refresh endpoints require
the HTTP-only refresh cookie.

## 6. Security

- bcrypt password hashing; separate access/refresh JWT secrets; 15-min access, 7-day
  refresh.
- Refresh token in HTTP-only cookie; rotation; reuse revocation; logout/session revocation.
- Access token kept in memory (React context), refreshed silently; never in `localStorage`.
- Rate limiting on auth endpoints; helmet; validation on every input; centralized errors
  with no secret leakage; authorization enforced per resource (cross-user access blocked).
- Secrets only in backend env; `.env` git-ignored; no service-role keys in frontend.

## 7. Phase plan

1. Reference inspection + architecture (done).
2. Design system + public site.
3. Auth + sessions.
4. Workspace layout + navigation.
5. Organizations + team management.
6. Boards + cards + drag & drop.
7. Backend + DB integration.
8. Security + authorization audit.
9. Automated tests (backend + frontend + e2e config).
10. Prod build + deployment prep + docs.
