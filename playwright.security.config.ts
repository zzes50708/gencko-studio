import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /(?:line-login-cross-browser|line-pwa-login|auction-pwa-cache|pwa-cabinet-navigation-ux)\.spec\.ts/,
  workers: 1,
  timeout: 60000,
  outputDir: 'output/security-browser-results',
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chrome' ? 'chrome' : undefined,
    baseURL: process.env.AUDIT_URL,
    serviceWorkers: 'allow',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  }
})
