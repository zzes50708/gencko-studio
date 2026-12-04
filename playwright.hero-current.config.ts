import { defineConfig, devices } from '@playwright/test'

// Previously dev-inspector-dependent cases now exercise the public DOM in production.
const journeyTests = {
  testMatch: /(?:critical-paths|optimization|brand-animation-ux)\.spec\.ts/,
  grep: /Hero Lab|CPU 降速手機/
}

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  outputDir: 'output/hero-current-results',
  use: {
    baseURL: process.env.AUDIT_URL,
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chrome' ? 'chrome' : undefined,
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] }
  },
  projects: [
    { name: 'desktop', ...journeyTests, use: { ...devices['Desktop Chrome'] } },
    { name: 'touch', ...journeyTests, use: { ...devices['Pixel 5'] } },
    { name: 'loading', testMatch: /hero-(?:loading|mobile-journey)\.spec\.ts/ }
  ]
})
