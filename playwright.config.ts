import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [["line"], ["html", { open: "never" }], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:4345",
    acceptDownloads: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: "node tests/e2e/serve.mjs",
    url: "http://127.0.0.1:4345",
    reuseExistingServer: false,
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "desktop-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "desktop-webkit", use: { ...devices["Desktop Safari"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
    { name: "mobile-webkit", use: { ...devices["iPhone 13"] } },
    { name: "small-chrome", use: { browserName: "chromium", viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } },
    { name: "small-webkit", use: { browserName: "webkit", viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } },
    { name: "landscape-chrome", use: { browserName: "chromium", viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true } },
    { name: "landscape-webkit", use: { browserName: "webkit", viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true } },
  ],
});
