# Deploying Flow Board

Flow Board runs as a static React app plus an Express API. The API talks to **PostgreSQL**
(Supabase in production). Production has no SQLite and no local file storage.

| Piece | Location | Where it runs |
| --- | --- | --- |
| Frontend (React, Vite, Tailwind) | `FE/` → `FE/dist` | Static files (Vercel CDN) |
| API (Express, TypeScript) | `BE/` → `BE/dist` | Vercel Function at `/api/*` (`api/index.mjs`) |
| Database | PostgreSQL (Supabase) via `DATABASE_URL` | Supabase, connected through the pooler |

The browser always calls relative `/api` URLs, so the frontend and API share one origin.
Cookies, CORS and CSP stay simple.

## 1. Environment variables

Set these in the Vercel project (Settings → Environment Variables, scope **Production**).
Never commit real values. See `BE/.env.example` for the full list.

| Variable | Required | Value | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | set by Vercel | `production` | Enables secure cookies and production checks. |
| `ACCESS_TOKEN_SECRET` | **yes** | random, ≥ 16 chars | Signs 15-minute access tokens. Mark as *sensitive*. |
| `REFRESH_TOKEN_SECRET` | **yes** | random, ≥ 16 chars, different from the access secret | Signs refresh tokens. Mark as *sensitive*. |
| `DATABASE_URL` | **yes** | `postgresql://…` from Supabase | Database connection. Must be a Postgres URL in production. Mark as *sensitive*. |
| `PUBLIC_URL` | recommended | `https://<your-domain>` | Enables the HTTPS-only CSP directive. |
| `DATABASE_CA_CERT` | **yes for Supabase** | PEM text of the Supabase CA (Database → Settings → SSL Configuration) | Trusted in addition to the default roots so the TLS chain verifies. Real line breaks or literal `\n` escapes both work. Verification stays on. Without it, the API returns 503 with `self-signed certificate in certificate chain`. Mark as *sensitive*. |
| `DB_POOL_MAX` | no | `5` | Connections per warm function instance. Keep small. |
| `ACCESS_TOKEN_TTL` | no | `15m` | Access token lifetime. |
| `REFRESH_TOKEN_TTL_DAYS` | no | `7` | Refresh token and session lifetime. |
| `RATE_LIMIT_MAX` | no | `30` | Auth attempts per IP per 15 minutes. |
| `BCRYPT_ROUNDS` | no | `11` | Password hashing cost. |

Generate secrets locally (do not paste them into chat or logs):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Boot logs `[boot] database TLS: caCert=missing|invalid|valid`, and `GET /api/health` reports the same status under `database.tls.caCert`. The API refuses to start in production when a secret is missing or too short, when the two
secrets are equal, or when `DATABASE_URL` is not a PostgreSQL URL.

## 2. Database (Supabase)

1. Use the project's **connection pooler** URI (Project → Connect → Connection string). The
   transaction pooler (port 6543) is suitable for serverless. Use the database password from
   the same panel. Do not paste it into the repository.
2. The API applies migrations on the first request of each cold start. Migrations are tracked
   in `schema_migrations` and are protected by a PostgreSQL advisory lock, so concurrent cold
   starts cannot apply them twice.
3. Row Level Security is enabled on every table with no policies. Browsers never reach the
   tables directly. The API connects as the table owner, which bypasses RLS. Do not expose the
   tables through the Supabase Data API unless you add policies first.
4. Backups: rely on Supabase's managed backups and point-in-time recovery for the project. The
   previous SQLite backup script no longer applies.

## 3. Vercel

The repository includes `vercel.json`:

- **Install:** `npm ci --prefix BE && npm ci --prefix FE`
- **Build:** `npm run build` (builds `FE/dist` and `BE/dist`)
- **Output:** `FE/dist`
- **Function:** `api/index.mjs` (Node 22), which wraps `BE/dist/vercel.js`
- **Rewrites:** `/api/*` → the function. Every other path that is not a file → `index.html`.

Steps:

1. Import the GitHub repository as a **new** Vercel project. Keep the root directory at `/`.
2. Add the environment variables from section 1 (Production scope).
3. Deploy. Check the build log for `vite build` and `tsc` output.
4. Verify: `GET https://<domain>/api/health` must return `{"message":"Flow Board API is running","status":"ok"}`.
   A 503 with `service_unavailable` means the function could not connect to the database.
   Check the function logs for the boot error (it never prints secrets).

## 4. Self-hosted (optional)

The API can also run as one Node process that serves the built frontend:

```bash
npm run install:all
npm run build
export NODE_ENV=production PORT=8080
export DATABASE_URL=postgresql://...
export ACCESS_TOKEN_SECRET=... REFRESH_TOKEN_SECRET=...
npm start                    # node BE/dist/server.js
```

## 5. Local development

```bash
npm run install:all
npm run dev:api              # API on http://localhost:5001 with PGlite data in BE/data/flow-board-dev
npm run dev:web              # Vite on http://localhost:5173, proxies /api
```

To test against a real PostgreSQL wire protocol locally (what the browser tests use):

```bash
node BE/scripts/local-postgres.mjs 55432 BE/data/pg    # PGlite behind a TCP socket
DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres DB_POOL_MAX=1 npm start --prefix BE
```

## 6. Verification checklist

- `GET /api/health` returns 200 with the JSON above.
- Register, log in, and create an organization, board and card. Refresh the page: data persists.
- `GET /api/does-not-exist` returns a JSON 404, not HTML.
- Refresh-token cookie is `HttpOnly; Secure; SameSite=Lax; Path=/api/auth`.
- A second user cannot read the first user's organization (404).

## 7. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Build fails at `npm ci` | Lockfile out of date | Run `npm install --prefix BE` and `--prefix FE` locally, commit the lockfiles. |
| Function returns 503 | `DATABASE_URL` wrong, unreachable, or missing | Check the variable and Supabase network settings. |
| "Missing or too short required environment variable" in logs | A secret is missing or under 16 characters | Set the secret in Production scope and redeploy. |
| Login works, then 401 `session_revoked` on every call | Clock skew or session expired | Log in again. Check `REFRESH_TOKEN_TTL_DAYS`. |
| Migrations fail on first request | Existing tables from a different schema in the same database | See `BE/db/postgres/001_init.sql` and reconcile before pointing the app at that database. |
