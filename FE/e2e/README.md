# End-to-end tests

Playwright specs covering the public site, sign-up, organizations, boards, cards (keyboard drag), theme, logout, and mobile overflow.

```bash
# 1. Start the API (serves the built SPA on the same origin)
cd BE && PORT=5001 DB_PATH=./data/e2e.db npm start   # after `npm run build`
# 2. Build the frontend first
cd FE && npm run build
# 3. Run
npx playwright install chromium
E2E_BASE_URL=http://localhost:5001 npm run test:e2e
```

These specs need a real browser; they are not run in CI sandboxes without Chromium.
