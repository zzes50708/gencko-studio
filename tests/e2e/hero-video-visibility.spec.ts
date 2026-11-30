import { test, expect } from '@playwright/test'

test('卡片影片在背景可見性切換時暫停並恢復', async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__hero?.state))
  await page.evaluate(() =>
    scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.55)
  )
  await expect
    .poll(() => page.evaluate(() => (window as any).__hero.state().cardVideoPaused))
    .toBe(false)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect
    .poll(() => page.evaluate(() => (window as any).__hero.state().cardVideoPaused))
    .toBe(true)
  await page.evaluate(() => {
    delete (document as any).hidden
    delete (document as any).visibilityState
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect
    .poll(() => page.evaluate(() => (window as any).__hero.state().cardVideoPaused))
    .toBe(false)
})
