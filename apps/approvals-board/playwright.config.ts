import { defineConfig } from "@playwright/test";

/**
 * Browser tests of the board: npm run test:e2e
 *
 * Each test starts its own board (src/main.ts) on a free port, fed by test/fake-tail.mjs or by a
 * made-up session, in a temp folder: nothing touches .runs/, wrangler, the deployed server or
 * Coworker. All output goes to .playwright-cli/board/ at the repo root (gitignored).
 */
export default defineConfig({
  testDir: "e2e",
  outputDir: "../../.playwright-cli/board/results",
  reporter: [["list"], ["html", { outputFolder: "../../.playwright-cli/board/report", open: "never" }]],
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  use: {
    viewport: { width: 1920, height: 1080 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
