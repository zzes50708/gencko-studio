import { readyScene } from './fixtures/hero-touch'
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
  await readyScene(page)
  await swipe(page, context)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50)
  // 等待手勢落在下一幕，避免在滑動尚未結束時把點按解讀為停止捲動。
  await expect(page.locator('.caption h2')).toHaveText('PAIR')
  await page.locator('.screen header a.mark').tap()
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.locator('.dive')).toHaveCount(0)
  expect(await page.evaluate(() => document.body.classList.contains('hero-lab-active'))).toBe(false)
  await context.close()
})

test('Hero Lab 正式環境關閉兩個預覽入口且不載入場景', async ({ page }) => {
  for (const path of ['/hero-lab', '/hero-lab-preview']) {
    const response = await page.goto(path)
    expect(response?.status()).toBe(404)
    expect(response?.headers()['x-robots-tag']).toContain('noindex')
    await expect(page.locator('.hero-lab, .dive, canvas')).toHaveCount(0)
  }
})
