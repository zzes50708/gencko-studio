import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /(?:optimization-acceptance|image-origin-fallback|runtime-stability|hero-loading|hero-interactions|hero-mobile-journey|data-read-resilience)\.spec\.ts/,
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  reporter: 'list',
  outputDir: 'output/optimization-validation-results',
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chrome' ? 'chrome' : undefined,
    baseURL: process.env.AUDIT_URL,
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] }
  }
})
