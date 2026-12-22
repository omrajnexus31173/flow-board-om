# Flow Board

Flow Board is a team workspace for planning work. Create organizations, invite teammates by
username, run several Kanban boards per organization, and move task cards through
**Up Next → In Progress → Done**. Everything persists to a real database.

This repository is an independent reconstruction of the Flow Board product. It does not
modify or reuse the original project, its deployment, or its database.

## Repository layout

```
FE/                  React + Vite + TypeScript + Tailwind + dnd-kit frontend
  src/pages/public   Landing, About, Pricing, FAQ, Contact, Privacy, Login, Signup
  src/pages/app      Dashboard, Organizations, Organization detail, Board (Kanban), Account
  src/lib            Typed API client, auth/session context, theme, workspace context
  e2e/               Playwright end-to-end specs (run with a browser)
BE/                  Express + TypeScript API
  src/routes         Route table (/api/...)
  src/controllers    HTTP handlers and DTO mapping
  src/services       Business rules and permission checks
  src/repositories   SQL access (PostgreSQL via pg)
  src/middleware     Authentication, origin protection, JSON errors
  src/db             Migrations and connection
  db/postgres        Reference copy of the PostgreSQL schema (review only)
  tests/             Vitest + Supertest API tests (auth, sessions, orgs, boards, cards)
api/index.mjs        Vercel Function entry (wraps BE/dist/vercel.js)
vercel.json          Vercel build, function and rewrite settings
ARCHITECTURE.md      Architecture report, data model, API contract, security model
DEPLOY.md            Environment variables, build, deploy, troubleshooting
```

## Quick start (development)

Requirements: Node.js 22 LTS.

```bash
npm run install:all      # installs FE and BE dependencies
npm run dev:api          # API on http://localhost:5001 (PGlite data in ./BE/data/flow-board-dev)
npm run dev:web          # Vite on http://localhost:5173 (proxies /api to the API)
```

Open http://localhost:5173. Sign up, create an organization, add a board, and start adding cards.

## Build and run (production-like)

```bash
npm run build            # builds FE/dist and BE/dist
NODE_ENV=production ACCESS_TOKEN_SECRET=... REFRESH_TOKEN_SECRET=... DATABASE_URL=postgresql://... PORT=8080 npm start
```

The API serves the frontend from the same origin. See [DEPLOY.md](DEPLOY.md).

## Tests

```bash
npm run test             # API tests (60) + frontend component tests (10)
npm run lint             # frontend ESLint + backend typecheck
npm run test:e2e         # Playwright (needs Chromium; see FE/e2e/README.md)
```

What is covered:

- **API (Vitest + Supertest, in-memory PostgreSQL via PGlite):** registration and login, invalid credentials,
  refresh-token rotation, refresh-token reuse detection (revokes all sessions), logout and
  revocation, expired access tokens, expired sessions, origin rejection, organizations
  (create, list, invite, remove, update, delete with cascade), last-admin protection,
  boards (create, list, delete, cross-organization rejection), cards (create, edit,
  status change, delete, permissions, cascade on board delete), contact form, and
  persistence across database reopen, migration idempotency, token algorithm pinning,
  forged and unsigned tokens, SQL injection attempts, origin and CORS rules, cookie flags,
  hardening headers, error-message redaction, and the login rate limiter.
- **Frontend (Vitest + Testing Library):** landing page rendering, navigation and the Features
  menu, contact form validation and submission, login validation and server errors,
  password visibility toggle, signup password rules and confirmation, protected-route
  redirect, session restore from the refresh cookie, and theme switching.
- **End-to-end (Playwright, real Chromium, 3 projects: desktop, tablet touch, mobile):** public
  pages and navigation, login and signup validation, session persistence across refresh,
  logout and protected routes, organization create, switch, invite, remove and delete, boards,
  cards, mouse and touch drag-and-drop across all three columns, keyboard drag, rollback on
  failure, responsive layout with no horizontal overflow, and light, dark and system themes.
  Details and the latest results are in [docs/browser-testing.md](docs/browser-testing.md).

## Security summary

- Passwords hashed with bcrypt. Passwords need at least 8 characters, one letter, and one number.
- Access tokens (JWT, 15 min) sent as `Authorization: Bearer`; kept in memory on the client.
- Refresh tokens (JWT, 7 days) in an `httpOnly` cookie scoped to `/api/auth`, stored as hashes,
  rotated on every use. Reuse of a rotated token revokes all sessions for that user.
- Every access token is checked against its session on each request, so logout takes effect
  immediately.
- Authorization is enforced in the service layer for every organization, board, and card
  operation. Non-members get `404` (the resource is not revealed).
- Helmet headers, a CORS allowlist, an origin check on state-changing requests, rate limiting
  on auth and contact endpoints, and structured JSON errors.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full model and the known limitations.

Further docs: [Security audit](docs/SECURITY_AUDIT.md) · [Production readiness](docs/PRODUCTION_READINESS.md) · [Browser testing](docs/browser-testing.md) · [Deployment](DEPLOY.md).

## Known limitations

- Production storage is Supabase PostgreSQL. Browser and API tests run the same SQL on PGlite
  (PostgreSQL in WebAssembly), not on a Supabase project. See [Deployment](DEPLOY.md).
- Invitations add an existing user directly (no accept or decline step), matching the original
  product's behavior.
- No email verification or password reset yet.
- The account page covers profile details and sign-out. Password change and account deletion are
  not implemented.
- Rate limiting is per process (in memory).
- Browser-level end-to-end tests were written but could not be executed in the build sandbox
  (no Chromium available). Run them before release.
- No public deployment has been made or verified from this repository.
