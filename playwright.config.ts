import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", grepInvert: /@mobile/, use: { browserName: "chromium", viewport: { width: 1440, height: 900 } } },
    { name: "mobile", grepInvert: /@desktop/, use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "python3 tests/serve-static.py",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
  },
});
