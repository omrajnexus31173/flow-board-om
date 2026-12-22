# Production readiness (Phase 11)

> **Superseded (PostgreSQL migration).** This report describes the SQLite-era build. The API now
> runs on PostgreSQL (Supabase in production, PGlite in tests). The SQLite backup script and its tests
> were removed. Read the sections on SQLite storage and backup as historical. Current deployment
> steps are in [DEPLOY.md](../DEPLOY.md).


Status as of branch `arena/27e766f3-flow-board-om`. **Not deployed.** No public deployment,
external service, production database, or production credential was used or changed for this
phase. Each item is marked with what was actually verified.

## 1. What is verified

| Area | Evidence | Result |
| --- | --- | --- |
| API unit and integration tests | `npm run test` (BE Vitest + Supertest, in-memory SQLite) | BE 61/61 |
| Frontend unit tests | `npm run test` (FE Vitest + Testing Library) | FE 10/10 |
| Browser tests (real Chromium) | `npm run test:e2e --prefix FE`, 3 projects | 121 passed, 8 skipped, 0 failed, 0 flaky |
| Type check and lint | `npm run lint` (FE ESLint, BE `tsc --noEmit`) | pass |
| Production build | `npm run build` (FE `tsc -b` and Vite, BE `tsc`) | pass |
| Production dependencies | `npm audit --omit=dev` on BE and FE | 0 vulnerabilities each |
| SQLite persistence across reopen | `BE/tests/persistence.test.ts` | pass |
| SQLite backup and restore | `BE/tests/backup.test.ts`: live WAL database snapshot, integrity check, restored data read back, refuses overwrite | pass |
| Production start checks | server exits 1 with missing secrets; refuses identical access and refresh secrets | verified manually |
| PostgreSQL schema | `BE/db/postgres/001_init.sql` executed in PGlite (a real PostgreSQL 16.4 engine in WebAssembly) | see section 3 |

## 2. Deployment prerequisites (exact)

Required on the target host, before the service is started:

1. **Node.js 22 LTS** and npm 10, and a C/C++ toolchain or prebuilt binaries for `better-sqlite3`.
2. **A persistent disk** for the SQLite file. Serverless filesystems lose data.
3. **Two secrets**, each at least 16 random characters, different from each other:
   - `ACCESS_TOKEN_SECRET`
   - `REFRESH_TOKEN_SECRET`
   Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
   Store them in the host's secret manager. Never commit them.
4. **Environment variables:** `NODE_ENV=production`, `PORT`, `DB_PATH` (absolute path on the
   persistent disk), `PUBLIC_URL` (the HTTPS site URL; enables `upgrade-insecure-requests`).
   Keep `CLIENT_ORIGIN` empty and `CROSS_ORIGIN=false` for same-origin deployment.
5. **TLS termination** in front of the service, with `X-Forwarded-For` set by one proxy hop
   (the app is configured with `trust proxy = 1`).
6. **Backups:** a scheduled `npm run db:backup -- <live.db> <backup-dir>/<name>.db` (section 4).
7. **Build step:** `npm run build` on the same release, then `npm start` (serves `FE/dist`).
8. **Monitoring:** `GET /api/health`. Alert when it fails or returns non-`ok`.

Not required for the current SQLite deployment: a Postgres database, Supabase, a Redis instance.

## 3. PostgreSQL / Supabase readiness

**Verified:** the schema applies without error in PGlite (PostgreSQL in WebAssembly). The checks
also passed:

- Duplicate org name for the same creator, differing only in case, is rejected by
  `organizations_owner_name_key`. The same name for another creator is allowed.
- Invalid membership role and invalid card status are rejected by CHECK constraints.
- Deleting an organization cascades to its boards.
- RLS is enabled on all seven tables, and a plain role sees zero rows in `users`.

**Not verified or not implemented:**

- The schema has **not** been run on a real PostgreSQL server or a Supabase project.
- `create extension pgcrypto` was skipped in the test (PGlite does not ship it). Supabase
  provides pgcrypto, but `gen_random_uuid()` is built in from PostgreSQL 13, so the extension
  is not needed for the schema.
- **The API does not run on PostgreSQL.** The repositories use `better-sqlite3`. Porting them
  (including the transaction and error-code mapping) is a separate piece of work.
- The API role must bypass RLS, or the API will read nothing. This is documented but not
  configured anywhere, because no Supabase project has been created.
- No data migration tool from SQLite to PostgreSQL.

**Do not** apply the schema to any existing Supabase project or database without verifying
ownership and receiving explicit approval.

## 4. Backup and restore

Backup (safe while the service runs, WAL mode):

```bash
cd BE && npm run db:backup -- /var/lib/flow-board/flow-board.db /var/backups/flow-board-$(date +%F-%H%M).db
```

Restore:

1. Stop the service.
2. Move the live `flow-board.db`, `flow-board.db-wal` and `flow-board.db-shm` files aside
   (do not delete them until the restore is confirmed).
3. Copy the backup file to the `DB_PATH` location.
4. Start the service, check `GET /api/health`, sign in, and check the data.

Test status: the backup and read-back are automated in `BE/tests/backup.test.ts`. A full
restore on a production-like host has **not** been rehearsed. Do it before go-live.

## 5. Not implemented (known limitations)

- PostgreSQL repositories (see section 3).
- Email verification, password reset, and account deletion.
- Password change and breached-password checks.
- Account lockout (only the per-IP limit exists).
- Shared rate-limit store. The limiter is in memory, per process.
- Invitations are direct (no accept or decline step), matching the original product.
- Real-time updates. Two users editing the same board see each other's changes after a reload.
- Automated visual regression, accessibility audit tooling, and Firefox or Safari testing.
- Observability beyond `GET /api/health` and server logs.
- Vite and Vitest major-version upgrades, which would clear the dev-tool advisories listed in
  `docs/SECURITY_AUDIT.md`.

## 6. Go-live checklist (run on the target host)

1. `npm run install:all`, `npm run build`, and `npm run test` pass on the release.
2. Secrets set, `NODE_ENV=production`, service starts. Missing secrets make it exit.
3. `curl -s https://<host>/api/health` returns `{"status":"ok"}`.
4. Register, log in, refresh the page (stays signed in), log out. A deep link like
   `/app/organizations` works after sign-in.
5. `Set-Cookie` for `fb_refresh` shows `HttpOnly; Secure; SameSite=Lax; Path=/api/auth`.
6. A cross-origin POST from another site returns `403`.
7. Two accounts cannot see each other's organizations, boards, or cards.
8. Restart the service: data remains (persistent disk works).
9. Take a backup and restore it into a scratch path. Read it back.
10. Run the browser suite against the deployed site only with explicit approval, since it writes
    test data: `E2E_BASE_URL=https://<host> npm run test:e2e --prefix FE`.
11. `npm audit --omit=dev` shows no new findings.
