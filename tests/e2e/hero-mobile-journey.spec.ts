import { test, expect } from './fixtures/public-test'
import { expectTouchHeroFallback } from './fixtures/hero-touch'

for (const width of [390, 1024]) {
  test(`Hero 觸控 ${width}px：減少動態效果時仍可使用靜態導覽`, async ({ browser, baseURL }) => {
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

test.describe('390px 觸控裝置無法使用 WebGL', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('未要求減少動態效果時仍提供靜態備援', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(target, canvas, args) {
          return String(args[0]).includes('webgl') ? null : Reflect.apply(target, canvas, args)
        }
      })
    })
    await page.goto('/')
    await expectTouchHeroFallback(page)
  })
})
