import { test, expect } from '@playwright/test'
test('慢速換頁有載入回饋、完成清除並可返回', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('/certificates')
  await page.waitForFunction(() => (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
  let release!: () => void
  const gate = new Promise<void>((r) => {
    release = r
  })
  let loadPage!: () => void
  const pageChunk = new Promise<void>((resolve) => { loadPage = resolve })
  await page.route('**/_nuxt/**', async (route) => {
    if (route.request().resourceType() === 'script') await pageChunk
    await route.fallback()
  })
  await page.route('**/rest/v1/site_public_animals?**', async (r) => {
    await gate
    await r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'UX-SLOW', morph: '慢速測試', image_url: null })
    })
  })
  await page.evaluate(() => {
    void (
      document.querySelector('#__nuxt') as any
    ).__vue_app__.config.globalProperties.$router.push('/identity/UX-SLOW')
  })
  try {
    await expect(page.getByRole('status').filter({
      hasText: /正在載入頁面|載入時間較長/
    })).toBeVisible()
    await expect(page.locator('#main-content')).toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('.nuxt-loading-indicator')).toHaveCSS('pointer-events', 'none')
    await expect(page.locator('.nuxt-loading-indicator')).toHaveCSS('opacity', '1')
    loadPage()
    await expect(page.getByRole('status').filter({ hasText: '正在取得個體證書' })).toBeVisible()
  } finally {
    loadPage()
    release()
  }
  await expect(page.locator('.id-card')).toBeVisible()
  await expect(page.getByText('正在載入頁面', { exact: true })).toHaveCount(0)
  await expect(page.locator('#main-content')).toHaveAttribute('aria-busy', 'false')
  await page.goBack()
  await expect(page.locator('.certificate-search-page')).toBeVisible()
})
