import { test, expect } from './fixtures/public-test'

const origin = 'https://origin-photo.example.com/a%23b.jpg?signature=a%2Bb%3D'
const animal = {
  id: 'ORIGIN-FALLBACK',
  species: '豹紋守宮',
  morph: '原圖備援測試',
  status: 'ForSale',
  genes: [],
  image_url: origin,
  listing_price: 3500
}
const picture =
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="orange"/></svg>'

test('手機停用 JavaScript 仍可前往首頁，型錄骨架照片保持正方形', async ({
  browser,
  baseURL,
  page
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  })
  try {
    const page = await context.newPage()
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.dive .scene-status[role="status"]')).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)
    await page.getByRole('link', { name: '前往首頁', exact: true }).tap()
    await expect(page).toHaveURL(/\/home$/)
    await page.goto('/shop/all', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.sk-card--catalog')).toHaveCount(8)
    await expect(page.locator('.catalog-sidebar')).not.toHaveAttribute('open')
    await expect(page.locator('.sk-card--catalog').first()).toBeHidden()
    await expect(page.locator('noscript a[href^="/product/"]').first()).toBeVisible()
  } finally {
    await context.close()
  }

  // 啟用腳本且庫存仍在讀取時，檢查實際顯示的載入骨架。
  await page.setViewportSize({ width: 390, height: 844 })
  let resume!: () => void
  const pending = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route(
    '**/rest/v1/*animals**',
    async (route) => {
      await pending
      await route.fallback()
    },
    { times: 1 }
  )
  try {
    await page.goto('/shop/all', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.sk-card--catalog')).toHaveCount(8)
    const photo = page.locator('.sk-card--catalog .sk-img').first()
    await expect(photo).toBeVisible()
    const box = await photo.boundingBox()
    expect(Math.abs(box!.width - box!.height)).toBeLessThan(1)
  } finally {
    resume()
  }
  await expect(page.locator('.catalog-card-photo img')).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/shop/all', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.catalog-sidebar')).toHaveAttribute('open')
})

test('正式模式的 JavaScript 資源提供 gzip 傳輸', async ({ page, request }) => {
  await page.goto('/calculator', { waitUntil: 'domcontentloaded' })
  const script = await page.locator('script[type="module"][src]').first().getAttribute('src')
  expect(script).toBeTruthy()
  const response = await request.get(script!, { headers: { 'Accept-Encoding': 'gzip' } })
  expect(response.status()).toBe(200)
  expect(response.headers()['content-encoding']).toBe('gzip')
})

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/site_settings**', (route) => route.fulfill({ json: null }))
  await page.route('**/rest/v1/*animals**', (route) =>
    route.fulfill({
      json: route.request().headers().accept?.includes('application/vnd.pgrst.object+json')
        ? animal
        : [animal]
    })
  )
  await page.route('https://origin-photo.example.com/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: picture })
  )
})

test('壓縮代理所有候選皆失敗，商城與個體頁仍使用帶簽章的原圖', async ({ page }) => {
  await page.route('https://wsrv.nl/**', (route) => route.fulfill({ status: 502, body: '' }))
  await page.goto('/shop/all', { waitUntil: 'domcontentloaded' })
  const image = page.locator('.catalog-card-photo img')
  await expect(image).toHaveAttribute('src', origin)
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(400)
  await page
    .getByRole('link', { name: '查看 原圖備援測試（ORIGIN-FALLBACK）', exact: true })
    .click()
  const main = page.locator('.prod-main-img')
  await expect(main).toHaveAttribute('src', origin)
  await expect.poll(() => main.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(400)
})

test('代理未回應時有等待上限，移除的舊圖片錯誤不蓋掉原圖', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('https://wsrv.nl/**', async (route) => {
    await gate
    await route.abort().catch(() => {})
  })
  await page.goto('/shop/all', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.catalog-card-photo img')).toBeVisible()
  await page.evaluate(() => {
    ;(window as any).oldPhoto = document.querySelector('.catalog-card-photo img')
  })
  // Install the clock after inventory is ready; only advance the image request budget.
  await page.clock.install()
  await page
    .getByRole('link', { name: '查看 原圖備援測試（ORIGIN-FALLBACK）', exact: true })
    .click()
  await expect(page.locator('.prod-main-img')).toBeVisible()
  await page.evaluate(() => {
    ;(window as any).oldPhoto = document.querySelector('.prod-main-img')
  })
  await page.clock.fastForward(8001)
  await expect(page.locator('.prod-main-img')).not.toHaveAttribute('srcset', /\S/)
  await page.clock.fastForward(8001)
  await expect(page.locator('.prod-main-img')).toHaveAttribute('src', origin)
  await expect
    .poll(() =>
      page.locator('.prod-main-img').evaluate((node: HTMLImageElement) => node.naturalWidth)
    )
    .toBe(400)
  await page.evaluate(() => (window as any).oldPhoto.dispatchEvent(new Event('error')))
  await expect(page.locator('.prod-main-img')).toBeVisible()
  release()
})
