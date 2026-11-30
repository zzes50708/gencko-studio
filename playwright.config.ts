import { defineConfig, devices } from '@playwright/test'

// E2E 使用獨立 port，避免誤接到既有 preview 或與開發者的 3000 互相干擾。
const PORT = process.env.E2E_PORT ? Number(process.env.E2E_PORT) : 3100
const BASE_URL = `http://127.0.0.1:${PORT}`
const NPM_COMMAND = process.platform === 'win32' ? 'npm.cmd' : 'npm'

export default defineConfig({
  testDir: './tests/e2e',
  // Material/geometry diagnostics require the dev-only inspector API.
  // They remain runnable through playwright.hero-debug.config.ts.
  testIgnore: /hero-(?:material-journey|embryo-fit|band-stability|preview-media|video-visibility)\.spec\.ts/,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: BASE_URL,
    headless: true,
    viewport: { width: 1280, height: 800 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 5'] }
    }
  ],
  webServer: {
    command: `${NPM_COMMAND} run dev -- --port=${PORT} --host=127.0.0.1`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 480_000
  }
})
