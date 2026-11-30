import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /hero-(?:material-journey|embryo-fit|band-stability|preview-media|video-visibility|interactions)\.spec\.ts/,
  workers: 1,
  outputDir: 'output/hero-debug-results',
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chrome' ? 'chrome' : undefined,
    baseURL: process.env.HERO_DEBUG_URL || 'http://127.0.0.1:3101',
    serviceWorkers: 'block',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] }
  },
  projects: [{ name: 'dev-inspector', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.HERO_DEBUG_URL ? undefined : {
    command: 'node scripts/run-nuxt.mjs dev --host 127.0.0.1 --port 3101',
    env: { GENCKO_BUILD_DIR: 'output/nuxt-hero-debug' },
    url: 'http://127.0.0.1:3101/api/server-time',
    reuseExistingServer: false,
    timeout: 480000
  }
})
