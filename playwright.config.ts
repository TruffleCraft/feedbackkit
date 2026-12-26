import { defineConfig, devices } from "@playwright/test";

// E2E runs the BUILT widget on a static demo page; gateway responses are mocked
// per-test with page.route (secret-free, no live keys — CI-safe). Run via
// `pnpm e2e` (builds the widget first).

// A Claude Code cloud session has Chrome but cannot download Playwright's own Chromium.
const cloudChrome = process.env.CLAUDE_CODE_REMOTE === "true" ? process.env.CHROME_PATH : undefined;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  timeout: 20_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
  use: {
    baseURL: "http://localhost:8788",
    trace: "on-first-retry",
    launchOptions: cloudChrome ? { executablePath: cloudChrome } : {},
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 5"] } },
  ],
  webServer: {
    command: "node e2e/serve.mjs",
    port: 8788,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
