import { expect, type Page } from '@playwright/test'

export async function expectTouchHeroFallback(page: Page) {
  const root = new URL(page.url()).pathname === '/'
  await expect(page.locator(root ? '.dive .scene-status[role="status"]' : '.hero-lab-status[role="status"]')).toBeInViewport()
  if (root) await expect(page.locator('.dive nav, .dive .caption, .dive .tools')).toHaveCount(0)
  const exit = page.getByRole('link', { name: '前往首頁', exact: true })
  await expect(exit).toBeVisible()
  await expect(exit).toHaveAttribute('href', '/home')
  await expect(page.locator('.hero-lab nav, .hero-lab img, .hero-lab-brand')).toHaveCount(0)
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties
      .$nuxt
    return app && !app.isHydrating
  })
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('#hero-lab-progress')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  )
}
