import { test, expect } from './fixtures/public-test'

test('桌面開場可用鍵盤切換卡片、關閉展覽並前往首頁', async ({ browser, baseURL }) => {
  // Software WebGL on the two-core CI runner needs time for every real key,
  // dialog interaction and route cleanup; keep all behavioral assertions.
  test.setTimeout(180000)
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'block'
  })
  try {
    const page = await context.newPage()
    const errors: string[] = []
    const laterAssets: string[] = []
    page.on('request', (request) => {
      if (/gecko-embryo\.glb|\/previews\/.*\/atlas\.mp4/.test(request.url()))
        laterAssets.push(request.url())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/')
    const progress = page.locator('#hero-lab-progress')
    await expect(progress).toBeVisible()
    expect(laterAssets).toEqual([])
    await progress.press('Home')
    for (let i = 0; i < 5; i++) await progress.press('PageUp')
    await expect(progress).toHaveAttribute('aria-valuetext', /50%/)
    await expect.poll(() => laterAssets.some((url) => url.endsWith('/gecko-embryo.glb'))).toBe(true)
    await expect.poll(() => laterAssets.some((url) => url.endsWith('/atlas.mp4'))).toBe(true)
    const scene = page.locator('.hero-composite')
    await scene.focus()
    await scene.press('ArrowRight')
    // Keep real keyboard input outside the assertion's polling budget.
    await scene.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('button', { name: '關閉展覽' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('link', { name: '前往首頁', exact: true }).click()
    await expect(page).toHaveURL(/\/home$/)
    await expect(page.locator('.hero-canvas,.logo-disc,.hsp__canvas')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})
