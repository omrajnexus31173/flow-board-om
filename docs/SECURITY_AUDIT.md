# Security audit: Flow Board (Phase 11)

> **Superseded (PostgreSQL migration).** This report describes the SQLite-era build. The API now
> runs on PostgreSQL (Supabase in production, PGlite in tests). The SQLite backup script and its tests
> were removed. Read the sections on SQLite storage and backup as historical. Current deployment
> steps are in [DEPLOY.md](../DEPLOY.md).


Scope: the Express API (`BE/`), the React client (`FE/`), the SQLite schema and migrations,
and the prepared PostgreSQL schema (`BE/db/postgres/001_init.sql`). Method: code review of each
area, targeted automated tests (`BE/tests/security.test.ts`, `BE/tests/backup.test.ts`), and the
browser suite. Protections were **not** weakened to make any test pass. Where a test
exposed a gap, the fix made the protection stronger.

No external penetration test has been run. No third-party scanner has been run against a
deployed host. Treat this as an internal review, not a certification.

## Findings and changes

| # | Area | Finding | Action | Status |
| --- | --- | --- | --- | --- |
| 1 | JWT | Signing and verification did not pin the algorithm list. | Pin `HS256` for sign and verify (`BE/src/lib/tokens.ts`). Tests reject unsigned (`alg: none`), HS512, and foreign-key tokens. | Fixed |
| 2 | Info exposure | Unexpected errors returned the raw internal message (could include SQL text). | `mapError` returns a generic message. The full error is still logged server-side. Test added. | Fixed |
| 3 | Secrets | Production did not stop when the access and refresh secrets were identical. | Startup throws if they match in production. Verified: exits with status 1. | Fixed |
| 4 | Data safety | `resetDb` (wipes every table) was callable in production. | Throws when `NODE_ENV=production`. Only tests call it. | Fixed |
| 5 | Org names | A global unique index let one user's org name block everyone else and leaked other users' names through 409. | Per-creator, case-insensitive uniqueness (migration v3). Test added. | Fixed (Phase 11 earlier) |
| 6 | PostgreSQL schema | Still had the global org-name index, which disagreed with SQLite. | Changed to per-creator index. Documented RLS and the bypass-role requirement. | Fixed (not executed) |
| 7 | Docs/config | `.env.example` and DEPLOY said the rate limit default is 20; code uses 30. Backup instructions used a `sqlite3` CLI that is not installed and a plain file copy that is unsafe in WAL mode. | Docs corrected. Safe backup script added. | Fixed |
| 8 | Dev experience | `buildRouter` had no way to test the auth limiter at a low limit. | Optional `authLimit` argument. Production default unchanged. | Changed (no behavior change) |
| 9 | Dependencies | `react-router-dom` 6.x (production) had open-redirect and ReDoS advisories (GHSA-wrjc-x8rr-h8h6, GHSA-7m2v-44vx-v55w, GHSA-x8j4-g9rr-8j87, GHSA-337j-9hxr-rhxg). | Upgraded to 7.18.8. Type check, unit tests, lint, build, and all 121 browser tests pass. Redirect targets are also limited to `/app` paths in code (`AuthPages.tsx`, `route-guards.tsx`). | Fixed |

## Verified controls (no change needed)

- **Authentication:** bcrypt password hashing (configurable cost). Unknown-user and wrong-password
  paths both run a bcrypt comparison, and return the same `invalid_credentials` error.
- **Access tokens:** 15-minute JWT, Bearer header only. Each request also checks the session row
  (not revoked, same user, not expired), so logout takes effect immediately.
- **Refresh tokens:** 7-day JWT with a unique `jti`, separate signing key, stored as SHA-256
  hashes. Rotated on every use. **Reuse of a rotated token revokes all sessions** for that user
  (tested). Token type is checked, so a refresh token cannot act as an access token.
- **Cookies:** refresh cookie is `HttpOnly; Path=/api/auth; SameSite=Lax`, and `Secure` in
  production. The companion `fb_session` cookie is not HttpOnly and holds only the value `1`
  (no secret). Verified by tests.
- **Client token storage:** the access token is kept in memory only. `localStorage` holds only the
  theme choice and the active organization ID, never a token.
- **CORS:** allowlist from `CLIENT_ORIGIN`. Unknown origins get no `Access-Control-Allow-Origin`.
  Credentials are allowed only for configured origins (tested).
- **CSRF:** state-changing requests with an `Origin` header must match the API host or the
  allowlist, otherwise `403`. Combined with `SameSite=Lax` on the refresh cookie and the
  Bearer-header model for the API, cross-site writes are blocked (tested).
- **Authorization:** enforced in the service layer. Non-members receive `404`, so the existence of
  other users' resources is not revealed. Cross-user access is tested in both the API and the
  browser suite.
- **SQL injection:** all user values are bound with `?` parameters. The only string-built SQL
  inserts constant fragments and `?` placeholder lists. Injection payloads in login, org names,
  path IDs, and status values were tested. They are stored literally or rejected by validation.
- **Input validation:** length and pattern limits are applied server-side to every write
  (usernames, passwords, org, board, card, contact). Malformed JSON and oversized bodies
  (over 100 KB) return structured `400`s.
- **Rate limiting:** login and register are limited per IP (default 30 per 15 minutes). Contact is
  limited to 10 per 15 minutes per IP. The limiter returns `429 rate_limited` (tested).
- **Dependencies (production):** `npm audit --omit=dev` reports 0 vulnerabilities for `BE/` and `FE/`
  (after fix 9). Re-run before each deploy.
- **Headers:** Helmet defaults, `X-Powered-By` removed, `nosniff`, and a CSP with
  `default-src 'self'`, `script-src 'self'`, and `frame-ancestors 'self'`, with no `unsafe-eval`
  (tested). `upgrade-insecure-requests` is added only when `PUBLIC_URL` is HTTPS.
- **Information exposure:** unknown `/api` routes return a JSON 404 without a stack trace.
- **Environment:** production refuses to start without secrets of at least 16 characters.
  Development generates random secrets, and the server logs a warning when it does.

## Residual risks (not fixed; documented)

| Risk | Why it remains | Mitigation or next step |
| --- | --- | --- |
| Rate limiter is in memory, per process | Counts reset on restart and are not shared across instances. | Single-instance deployment for now. Use a shared store (for example Redis) before scaling out. |
| No account lockout | Only the per-IP limit applies. An attacker with many IPs is not stopped. | Add per-account throttling and monitoring before public launch. |
| Requests with no `Origin` header skip the origin check | Non-browser clients do not send `Origin`. Browsers always send it on cross-site writes, so this is a low risk. | Keep `SameSite=Lax`. Do not relax cookie settings. |
| Access token in JS memory | An XSS bug could read it during a session. | CSP restricts script sources. Keep dependencies patched. Review any `dangerouslySetInnerHTML` (none found). |
| Password policy | 8+ characters, one letter, one number. No breached-password check. | Add a breached-password check (for example k-anonymity API) before launch. |
| No email verification or password reset | Accounts cannot recover by email. | Not implemented. Planned, not built. |
| No secret rotation procedure | Changing secrets signs everyone out. | Document a rotation window. Not automated. |
| `trust proxy` is `1` | Correct for one proxy hop only. More hops make client IPs (and rate limits) wrong. | Set it to the real hop count when deploying. |
| 500 errors print the original error to server logs | Logs may contain sensitive detail. | Restrict log access. Add log redaction if logs leave the host. |
| Dev-only auto-generated secrets | Sessions reset on every restart in development. | Expected. Production requires explicit secrets. |
| Dev-tool advisories | `npm audit` (all dependencies, including dev) reports: frontend 8 (3 moderate, 2 high, 3 critical), backend 6 (3 moderate, 3 critical). They come from vite, vitest, esbuild, vite-node, tinypool, jsdom and parse5, which are used for development, testing and the build step, not at runtime. Fixing them needs major upgrades of the test toolchain. | Plan a Vite and Vitest major upgrade before go-live. Do not run `npm audit fix --force` blindly. Production dependencies report 0 vulnerabilities on both packages. |

## Items that need a decision before go-live

1. Single process versus shared rate-limit store.
2. Whether to enable account lockout and a breached-password check.
3. The PostgreSQL migration (see `docs/PRODUCTION_READINESS.md`).
