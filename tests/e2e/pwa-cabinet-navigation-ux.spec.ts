import { test, expect } from '@playwright/test'

test('預先產生的評估頁提供唯一安裝清單，首次渲染內容一致', async ({ page }) => {
  const mismatches: string[] = []
  page.on('console', message => {
    if (/hydration.*mismatch/i.test(message.text())) mismatches.push(message.text())
  })
  const response = await page.goto('/qs')
  expect(await response!.text()).toMatch(/<link\b[^>]*rel="manifest"/)
  await page.waitForFunction(() =>
    (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false
  )
  const manifest = page.locator('head link[rel="manifest"]')
  await expect(manifest).toHaveCount(1)
  await expect(manifest).toHaveAttribute('href', '/manifest.webmanifest')
  expect(mismatches).toEqual([])
})

test('PWA 控制後線上重載仍顯示配置頁，離線才顯示離線頁', async ({ browser, baseURL }) => {
  test.setTimeout(60000)
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 800 },
    isMobile: true,
    hasTouch: true
  })
  const page = await context.newPage()
  await page.goto('/merch')
  await expect(
    page.getByRole('button', { name: '開始配置', exact: true })
  ).toBeVisible()
  await expect
    .poll(
      () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active),
      { timeout: 30000 }
    )
    .toBe(true)
  await page.reload()
  await expect(
    page.getByRole('button', { name: '開始配置', exact: true })
  ).toBeVisible()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.goto('/calculator')
  await expect(page).toHaveTitle(/離線/)
  await context.setOffline(false)
  await page.locator('#retry').click()
  await expect(page).toHaveURL(/\/calculator$/)
  await expect(page).not.toHaveTitle(/離線/)
  await context.close()
})
