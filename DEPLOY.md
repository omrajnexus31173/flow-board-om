# Deploying Flow Board

Flow Board is one Node.js service plus a static single-page app. In production the API
serves the built frontend from the same origin, so cookies, CORS and CSP stay simple.

> **Status:** this document describes how to deploy. No public deployment has been performed
> or verified from this repository. Verify each step on your own host before relying on it.

## 1. Architecture at a glance

| Piece | Location | Notes |
| --- | --- | --- |
| Frontend (React, Vite, Tailwind) | `FE/` → `FE/dist` | Static build, served by the API |
| API (Express, TypeScript) | `BE/` → `BE/dist` | Routes at `/api/*`, health at `/api/health` |
| Database (dev/self-contained) | SQLite file (`DB_PATH`) | Needs a **persistent disk** |
| Database (production option) | `BE/db/postgres/001_init.sql` | Schema for a **new** Supabase/PostgreSQL project |

The repository layer currently uses SQLite (`better-sqlite3`). The PostgreSQL schema is
provided so you can review it and move the repositories to Postgres when you decide to.
Running the app against Postgres is **not** implemented yet.

## 2. Requirements

- Node.js 22 LTS (tested with v22.22.3, npm 10).
- A C/C++ toolchain for `better-sqlite3` if prebuilt binaries are unavailable. If the build
  fails with a missing Node headers error, set `npm_config_nodedir` to your Node install.
- A host with a persistent filesystem for SQLite (for example a VM, Render/Railway/Fly
  disk, or a Docker volume). Serverless platforms without a persistent disk will lose data.

## 3. Environment variables

Set these on the host. Never commit real values; see `BE/.env.example`.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | yes | `development` | Set to `production` for deployments (enables secure cookies, secret checks). |
| `PORT` | no | `5001` | Port the API listens on (bound to `0.0.0.0`). |
| `ACCESS_TOKEN_SECRET` | **yes in production** | auto (dev only) | Signs 15-minute access tokens. ≥16 chars, random. |
| `REFRESH_TOKEN_SECRET` | **yes in production** | auto (dev only) | Signs refresh tokens. Use a different value from the access secret. |
| `DB_PATH` | yes in production | `data/flow-board.db` | Absolute path to the SQLite file on a persistent disk. |
| `CLIENT_ORIGIN` | only for cross-origin frontends | empty | Comma-separated allowed browser origins for CORS. Leave empty for same-origin. |
| `CROSS_ORIGIN` | no | `false` | `true` makes the refresh cookie `SameSite=None; Secure` (only if the SPA is on another domain). |
| `ACCESS_TOKEN_TTL` | no | `15m` | Access token lifetime. |
| `REFRESH_TOKEN_TTL_DAYS` | no | `7` | Refresh token and session lifetime. |
| `RATE_LIMIT_MAX` | no | `30` | Auth attempts per IP per 15 minutes (register and login). |
| `BCRYPT_ROUNDS` | no | `11` | Password hashing cost. |
| `FE_DIST` | no | `../FE/dist` | Built frontend directory served by the API. |
| `REFRESH_COOKIE_NAME` | no | `fb_refresh` | Name of the httpOnly refresh cookie. |

Generate secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Frontend build variables: none. The frontend always calls relative `/api` URLs.

## 4. Build and run (single host)

```bash
npm run install:all          # installs BE and FE dependencies (npm ci)
npm run build                # builds FE/dist and BE/dist
export NODE_ENV=production
export PORT=8080
export DB_PATH=/var/lib/flow-board/flow-board.db
export ACCESS_TOKEN_SECRET=...   # from your secret manager
export REFRESH_TOKEN_SECRET=...
npm start                    # node BE/dist/server.js
```

The API creates the database file and applies migrations on start (tracked in
`schema_migrations`). Create the parent directory first and make sure the process user
can write to it.

Health check: `GET /api/health` returns `{"message":"Flow Board API is running","status":"ok"}`.

## 5. Same-origin deployment (recommended)

Serve the API and the frontend from one origin, for example `https://flow.example.com`,
with a reverse proxy or the platform's routing. The API already serves `FE/dist` and falls
back to `index.html` for client routes, so one process is enough.

- Keep `CLIENT_ORIGIN` empty and `CROSS_ORIGIN=false`.
- Terminate TLS at the proxy. In production the app sets `trust proxy` to `1` (one proxy
  hop), so the client IP for rate limiting comes from the `X-Forwarded-For` entry that your
  proxy adds. With more than one proxy hop, change this setting before go-live.
- The refresh cookie is `HttpOnly; Secure; SameSite=Lax; Path=/api/auth`.

## 6. Cross-origin deployment (optional)

If the SPA is hosted separately (for example a Vercel project for `FE` and another host
for `BE`):

1. Set `CLIENT_ORIGIN=https://your-frontend.example` on the API.
2. Set `CROSS_ORIGIN=true` so the cookie is `SameSite=None; Secure`.
3. Point the frontend's `/api` requests at the API (rewrite or proxy). The client code
   uses relative URLs, so a rewrite on the frontend host is the simplest approach.

Cross-site cookies are fragile in some browsers. Prefer the same-origin setup.

## 7. Database

- **SQLite (current):** the database runs in WAL mode. Do not copy the `.db` file alone while
  the service is running. Take a consistent snapshot instead. The script uses SQLite's online
  backup API and verifies the copy with `PRAGMA integrity_check`:

  ```bash
  cd BE && npm run db:backup -- /var/lib/flow-board/flow-board.db /var/backups/flow-board-$(date +%F-%H%M).db
  ```

  The script refuses to overwrite an existing file and deletes the copy if the check fails.
  To restore: stop the service, move the current `.db`, `-wal` and `-shm` files aside, copy
  the backup into `DB_PATH`, start the service, and check `/api/health`.
- **PostgreSQL / Supabase (prepared, not applied, not executed):** `BE/db/postgres/001_init.sql`
  mirrors the SQLite schema, including per-creator org-name uniqueness. RLS is enabled with no
  policies, so the public anon key cannot read data. The API must connect with a role that
  bypasses RLS. The SQL has not been run against a live PostgreSQL server in this repository.
  Apply it only to a **new, dedicated** project. Do not apply it to an existing database
  without verifying ownership and getting explicit approval. The API repositories still use
  SQLite, so running the API on PostgreSQL is not implemented.

## 8. Verification checklist before going live

Run these on the target host with production settings:

1. `npm run test` passes (API tests on an in-memory database; frontend component tests).
2. `npm run lint` and `npm run build` pass.
3. `curl -s https://<host>/api/health` returns `status: ok`.
4. Register, log in, log out, and refresh work in a browser.
5. Opening `https://<host>/app/organizations` directly after login works (SPA fallback).
6. The `Set-Cookie` for `fb_refresh` shows `HttpOnly; Secure; SameSite=Lax; Path=/api/auth`.
7. A cross-origin POST from another site returns `403`.
8. Two separate accounts cannot see each other's organizations, boards, or cards.
9. Restarting the service keeps the data (persistent disk works).
10. Run the Playwright suite against the deployed URL: `E2E_BASE_URL=https://<host> npm run test:e2e --prefix FE`.

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Service exits: "Missing or too short required environment variable" | Secrets not set in production | Set `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` (≥16 chars). |
| Logged out after every restart | Secrets regenerated (dev mode) or secret changed | Set fixed secrets in production; changing them invalidates sessions. |
| Login works, page refresh logs you out | Refresh cookie not sent | Check the cookie `Path=/api/auth`, `Secure` over HTTPS, and same-origin serving. |
| `403 Request origin is not allowed` | Browser sends an `Origin` the API does not know | Add the origin to `CLIENT_ORIGIN`, or serve the SPA from the API origin. |
| `429 rate_limited` on login | Too many attempts from one IP | Wait 15 minutes or raise `RATE_LIMIT_MAX`. Behind a proxy, confirm `trust proxy` sees the real client IP. |
| `better-sqlite3` fails to install | No prebuilt binary and no toolchain / Node headers | Install build tools, or set `npm_config_nodedir` to the Node install directory. |
| Data disappears after redeploy | SQLite file on an ephemeral disk | Mount a persistent volume and point `DB_PATH` at it. |
| Blank page on deep link | Frontend not built or `FE_DIST` wrong | Run `npm run build` and check `FE_DIST` points to `FE/dist`. |
| `Route not found` JSON on `/api/...` | Typo in endpoint path | Compare with the route table in `BE/src/routes/index.ts`. |
