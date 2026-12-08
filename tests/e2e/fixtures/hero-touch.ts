import { expect, type Page } from '@playwright/test'

export async function expectTouchHeroFallback(page: Page) {
  await expect(page.locator('.hero-lab-status[role="status"]')).toBeVisible()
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
