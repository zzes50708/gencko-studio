import { test, expect } from './fixtures/public-test'
import { expectTouchHeroFallback } from './fixtures/hero-touch'

for (const width of [390, 1024]) {
  test(`Hero 觸控 ${width}px：靜態介紹與選購入口可直接操作`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block'
    })
    try {
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto('/')
      await expectTouchHeroFallback(page)
      await page
        .getByRole('navigation', { name: 'Gencko 快速導覽' })
        .getByRole('link', { name: '選購守宮', exact: true })
        .tap()
      await expect(page).toHaveURL(/\/shop$/)
      await expect(page.locator('h1')).toBeVisible()
      expect(errors).toEqual([])
    } finally {
      await context.close()
    }
  })
}
