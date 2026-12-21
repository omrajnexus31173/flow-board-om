import { defineConfig, devices } from "@playwright/test";

// E2E runs against a built app served by the API (same origin, as in production).
// Start it first:  npm run build --prefix FE && npm start --prefix BE
// Then:            npm run test:e2e --prefix FE
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:5001";

export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] }, grepInvert: /@desktop-only/ },
  ],
});
