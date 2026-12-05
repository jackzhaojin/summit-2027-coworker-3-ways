import { defineConfig } from "@playwright/test";

/**
 * Browser tests of the dashboard: npm run test:e2e
 *
 * Starts its own server on port 4390 with its own run log folder, so it never touches .runs/.
 * Tests that start real agent runs (mock Coworker) need a Claude token: they read it from
 * the app's .env, or from ORCH_TOKEN_ENV_FILE, and skip themselves when there is none.
 * All output (results, traces, report, run logs) goes to .playwright-cli/ (gitignored).
 */
const PORT = 4390;
export const E2E_RUNS_DIR = ".playwright-cli/e2e-runs";

export default defineConfig({
  testDir: "e2e",
  outputDir: ".playwright-cli/e2e-results",
  reporter: [["list"], ["html", { outputFolder: ".playwright-cli/e2e-report", open: "never" }]],
  timeout: 240_000,
  expect: { timeout: 15_000 },
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm start",
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { PORT: String(PORT), ORCH_RUNS_DIR: E2E_RUNS_DIR, MOCK_LATENCY: "0.5" },
  },
});
