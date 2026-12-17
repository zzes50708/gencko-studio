import { test, expect } from '@playwright/test'

async function ready(page) {
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__
    return app && !app.config.globalProperties.$nuxt.isHydrating
  })
}

test('種群首屏不把尚未載入的資料當成空種群', async ({ page }) => {
  await page.route('**/rest/v1/*animals**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900))
    await route.fulfill({
      json: [
        { id: 'BREED-READY', morph: '測試種群', species: '豹紋守宮', status: 'SelfKeep', genes: [] }
      ]
    })
  })
  const response = await page.goto('/breeders')
  expect(await response!.text()).not.toContain('此物種目前尚無公開種群。')
  await expect(page.locator('.breeder-photo-card')).toContainText('BREED-READY')
  await expect(page.getByText('此物種目前尚無公開種群。', { exact: true })).toHaveCount(0)
})

for (const width of [320, 390, 767, 768, 1440]) {
  test(`熱門精選 ${width}px：標題、商店入口和暫停可用且互不遮擋`, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 })
    await page.route('**/rest/v1/*animals**', (route) =>
      route.fulfill({
        json: Array.from({ length: 6 }, (_, index) => ({
            id: 'SHOWCASE-0' + index,
            morph: '展示測試',
            is_hot: true,
            status: 'ForSale',
            species: '豹紋守宮',
            genes: []
          }))
      })
    )
    await page.goto('/home')
    await ready(page)
    await expect(page.getByText('每一隻，都值得好好認識。', { exact: true })).toHaveCount(0)
    const region = page.getByRole('region', { name: '熱門精選' })
    const heading = region.getByRole('heading', { name: '熱門精選', exact: true })
    const shop = region.getByRole('link', { name: '查看商店', exact: true })
    const pause = region.getByRole('button', { name: '暫停自動輪播' })
    await expect(heading).toBeVisible()
    await expect(shop).toBeVisible()
    await expect(shop).toHaveAttribute('href', '/shop')
    await expect(pause).toBeVisible()
    const marquee = region.locator('.gallery')
    await expect(marquee).toBeVisible()
    await shop.scrollIntoViewIfNeeded()
    const controls = [
      (await heading.boundingBox())!,
      (await shop.boundingBox())!,
      (await pause.boundingBox())!
    ]
    if (width <= 767) expect(controls[1].height).toBeGreaterThanOrEqual(44)
    const cards = (await marquee.boundingBox())!
    for (const [index, box] of controls.entries()) {
      expect(box.y + box.height).toBeLessThanOrEqual(cards.y + 1)
      for (const other of controls.slice(index + 1)) {
        const overlaps =
          box.x < other.x + other.width &&
          box.x + box.width > other.x &&
          box.y < other.y + other.height &&
          box.y + box.height > other.y
        expect(overlaps).toBe(false)
      }
    }
    await pause.click()
    await expect(
      region.locator('.chapter').getByRole('button', { name: '繼續自動輪播' })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test('沒有熱門個體時，窄版與手機仍可從熱門精選前往商店分類', async ({ page }) => {
  await page.route('**/rest/v1/*animals**', (route) => route.fulfill({ json: [] }))
  await page.goto('/home')
  await ready(page)
  const region = page.getByRole('region', { name: '熱門精選' })
  const shop = region.getByRole('link', { name: '查看商店', exact: true })
  await expect(region.getByText('暫無熱門精選商品')).toBeVisible()
  await expect(region.getByRole('button', { name: '暫停自動輪播' })).toHaveCount(0)

  for (const width of [767, 390, 320]) {
    await page.setViewportSize({ width, height: 950 })
    await expect(region.getByRole('heading', { name: '熱門精選', exact: true })).toBeVisible()
    await expect(shop).toBeVisible()
    expect((await shop.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }

  await shop.click()
  await expect(page).toHaveURL(/\/shop$/)
  await expect(page.getByRole('heading', { name: '依品系選購' })).toBeVisible()
})

for (const width of [390, 1440]) {
  test(`雙物種入口 ${width}px：hover 或觸控後可前往正確分類`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 950 },
      hasTouch: width < 768,
      isMobile: width < 768
    })
    const page = await context.newPage()
    await page.goto('/start-here#guide-species')
    await ready(page)
    const region = page.locator('#guide-species .dossiers')
    await expect(region.getByRole('heading', { name: '豹紋守宮', exact: true })).toBeVisible()
    await expect(region.getByRole('heading', { name: '肥尾守宮', exact: true })).toBeVisible()
    const fatTail = region.getByRole('link', { name: '查看肥尾守宮個體' })
    await expect(fatTail).toHaveAttribute('href', /sp=/)
    await region.scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        region.evaluate((el) =>
          Number(getComputedStyle(el.closest('.experience-reveal') || el).opacity)
        )
      )
      .toBe(1)
    if (width >= 768) {
      const card = region.locator('article').last()
      await fatTail.hover()
      await expect
        .poll(() => card.locator('img').evaluate((el) => getComputedStyle(el).transform))
        .not.toBe('none')
    }
    await region.screenshot({
      path: `output/home-feedback/species-${width}.png`,
      animations: 'disabled'
    })
    await fatTail.click()
    await expect(page).toHaveURL(
      (url) => url.pathname === '/shop/all' && url.searchParams.get('sp') === '肥尾守宮'
    )
    await expect(page.getByRole('button', { name: '肥尾守宮', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await context.close()
  })
}
