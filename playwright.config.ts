import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run in the locally installed Google Chrome (channel: "chrome").
//   npm run test:e2e                          -> builds nothing; starts `next start` on :3123 if needed
//   TEST_URL=https://… npm run test:e2e        -> test a deployed site instead
//   RUN_LLM=1 npm run test:e2e                 -> also run the real, quota-using AI pipeline test
const PORT = 3123;
const BASE_URL = process.env.TEST_URL ?? `http://localhost:${PORT}`;
const isLocal = !process.env.TEST_URL;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: BASE_URL,
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"], channel: "chrome" },
      testMatch: /responsive\.spec\.ts/,
    },
  ],
  webServer: isLocal
    ? {
        command: `npx next start -p ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 120_000,
      }
    : undefined,
});
