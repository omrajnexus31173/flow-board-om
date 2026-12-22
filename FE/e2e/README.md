# End-to-end tests

Playwright specs covering the public site, sign-up, organizations, boards, cards (keyboard drag), theme, logout, and mobile overflow.

```bash
# Build first (FE/dist and BE/dist), then run. Playwright starts a local PostgreSQL-protocol
# server (PGlite) and the production API on port 5055, with a fresh database per run.
npm run build
npx playwright install chromium
npm run test:e2e

# Against an already running server (it must use a PostgreSQL DATABASE_URL):
E2E_BASE_URL=http://localhost:5001 npm run test:e2e
```

These specs need a real browser; they are not run in CI sandboxes without Chromium.
