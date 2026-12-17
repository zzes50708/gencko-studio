import { expect, test, type Locator, type Page } from '@playwright/test'

test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

async function ready(page: Page) {
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties
      .$nuxt
    return app && !app.isHydrating
  })
}

async function checkTarget(link: Locator) {
  await expect(link).toBeVisible()
  await expect
    .poll(() => link.evaluate((el) => el.getBoundingClientRect().height))
    .toBeGreaterThanOrEqual(44)
  await link.focus()
  await expect(link).toBeFocused()
  await expect(link).not.toHaveCSS('outline-style', 'none')
  const durations = await link.evaluate((el) =>
    getComputedStyle(el).transitionDuration.split(',').map(Number.parseFloat)
  )
  expect(Math.max(...durations)).toBeLessThan(0.001)
}

test('醫院地址可以鍵盤展開，單行地址也有 44px 點擊範圍', async ({ page }) => {
  await page.route('**/rest/v1/hospitals*', (route) =>
    route.fulfill({
      json: [
        {
          id: 'TEST-A',
          name: '測試醫院',
          city: '台北市',
          district: '大同區',
          address: '測試路1號',
          phone: '02-12345678',
          longitude: 121.51,
          latitude: 25.06
        }
      ]
    })
  )
  await page.goto('/qs', { waitUntil: 'domcontentloaded' })
  await ready(page)
  await page.getByRole('link', { name: '查找特寵醫院', exact: true }).click()
  await expect(page.locator('.directory')).toBeVisible()
  await page.evaluate(async () => {
    const app = (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties.$nuxt
    await app.callHook('app:data:refresh', ['hospitals-v1'])
  })
  const card = page.locator('.hosp-card').filter({ hasText: '測試醫院' }).first()
  const toggle = card.locator('.hosp-header-toggle')
  await toggle.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await checkTarget(card.locator('.hosp-link'))
})

test('基因圖鑑的詞條可聚焦，精簡模式也有 44px 點擊範圍', async ({ page }) => {
  await page.goto('/genes', { waitUntil: 'domcontentloaded' })
  await ready(page)
  const term = page.locator('.gene-btn-item').first()
  await page.keyboard.press('Tab')
  await checkTarget(term)
  await page.locator('.note-mode').click()
  await page.keyboard.press('Tab')
  await expect(page.locator('.compact .gene-btn-item').first()).toBeVisible()
  await checkTarget(term)
})
