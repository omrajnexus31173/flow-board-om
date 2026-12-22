import { defineConfig, devices } from "@playwright/test";

/*
 * Browser tests run against the PRODUCTION build: the API serves the built SPA on one
 * origin, with NODE_ENV=production settings (secure cookies, production CSP).
 *
 * Usage:
 *   npm run build                       # builds FE/dist and BE/dist
 *   npm run test:e2e                    # starts BE/dist on a temporary database
 *
 * Environment overrides:
 *   E2E_BASE_URL=https://staging.example   use an already running server (no webServer)
 *   PW_CHROMIUM_PATH=/path/to/chrome       use a specific Chromium executable
 */

const PORT = Number(process.env.E2E_PORT ?? 5055);
const externalServer = process.env.E2E_BASE_URL;
const baseURL = externalServer ?? `http://localhost:${PORT}`;
const chromiumPath = process.env.PW_CHROMIUM_PATH || undefined;
const launchOptions = chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {};

// A fresh in-memory PostgreSQL (PGlite behind the wire protocol) starts for every run, so tests never see stale data.
const DB_PORT = Number(process.env.E2E_DB_PORT ?? 55432);

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }], ["json", { outputFile: "test-results/results.json" }]],
  outputDir: "test-results",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    ...launchOptions,
  },
  webServer: externalServer
    ? undefined
    : [
        {
          command: "node scripts/local-postgres.mjs " + DB_PORT,
          cwd: "../BE",
          port: DB_PORT,
          reuseExistingServer: false,
          timeout: 60_000,
          stdout: "ignore",
          stderr: "pipe",
        },
        {
          command: "node dist/server.js",
          cwd: "../BE",
          url: `${baseURL}/api/health`,
          reuseExistingServer: false,
          timeout: 60_000,
          stdout: "ignore",
          stderr: "pipe",
          env: {
            NODE_ENV: "production",
            PORT: String(PORT),
            DATABASE_URL: `postgres://postgres@127.0.0.1:${DB_PORT}/postgres`,
            // One connection: the local wire-protocol server serves one client at a time.
            DB_POOL_MAX: "1",
            PUBLIC_URL: baseURL,
            // Test-only secrets. Production must use real secrets from the host.
            ACCESS_TOKEN_SECRET: "e2e-access-secret-0123456789abcdef",
            REFRESH_TOKEN_SECRET: "e2e-refresh-secret-0123456789abcdef",
            // Keep auth rate limiting out of the way for many sign-ups; it is tested in the API suite.
            RATE_LIMIT_MAX: "1000",
            BCRYPT_ROUNDS: "4",
          },
        },
      ],
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, ...launchOptions },
    },
    {
      name: "tablet",
      use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, hasTouch: true, ...launchOptions },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], ...launchOptions },
    },
  ],
});
