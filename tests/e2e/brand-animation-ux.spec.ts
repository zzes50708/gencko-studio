import { expectTouchHeroFallback } from './fixtures/hero-touch'
import { test, expect } from '@playwright/test'
async function swipe(page: any, context: any) {
  const cdp = await context.newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 190, y: 650 }]
  })
  for (let y = 610; y >= 250; y -= 40)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}
test('Hero Lab 原生觸控推進與首頁入口清理', async ({ browser, baseURL }) => {
  test.setTimeout(90000)
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 850 },
    isMobile: true,
    hasTouch: true
  })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.locator('.hero-composite--ready .hero-canvas')).toBeVisible({ timeout: 60000 })
  await swipe(page, context)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50)
  await page.getByRole('link', { name: '前往首頁', exact: true }).tap()
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.locator('.hero-canvas-shell')).toHaveCount(0)
  expect(await page.evaluate(() => document.body.classList.contains('hero-lab-active'))).toBe(false)
  await context.close()
})

test('Hero Lab 替代入口返回清除根頁樣式', async ({ page, isMobile }) => {
  test.setTimeout(90000)
  if (isMobile) await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/hero-lab')
  if (isMobile) await expectTouchHeroFallback(page)
  else await expect(page.locator('.hero-canvas-shell canvas')).toBeVisible({ timeout: 60000 })
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await page.getByRole('link', { name: '前往首頁', exact: true }).click()
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.locator('.hero-canvas-shell')).toHaveCount(0)
  expect(
    await page.evaluate(() => document.documentElement.classList.contains('hero-lab-active-root'))
  ).toBe(false)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.overflow))
    .not.toBe('hidden')
})
