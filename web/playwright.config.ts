import { defineConfig, devices } from "@playwright/test";

const PORT = 4175;

/**
 * E2E tests run against the static export in out/, served by a tiny Node
 * server, on a phone and a desktop viewport (SPEC §13: one codebase, three
 * surfaces). The answers of the API are recorded ones: see e2e/record.ts.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    // The recorded student lives in Tokyo; the browser need not.
    timezoneId: "Europe/London",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `node scripts/serve-static.mjs out ${PORT}`,
    url: `http://localhost:${PORT}/en/`,
    reuseExistingServer: !process.env.CI,
  },
});
