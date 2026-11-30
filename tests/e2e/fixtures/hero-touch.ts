import { expect, type Page } from '@playwright/test'

export async function expectTouchHeroFallback(page: Page) {
  await expect(page.locator('.hero-mobile-fallback__title')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Gencko 快速導覽' })).toBeVisible()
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
