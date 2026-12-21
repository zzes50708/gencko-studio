import { test, expect, type Page } from './fixtures/public-test'

async function hydrated(page: Page) {
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties
      .$nuxt
    return app && !app.isHydrating
  })
}

for (const width of [390, 768, 1440]) {
  test(`${width}px 新版準備清單與購買規則`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/start-here')
    await hydrated(page)

    await expect(page.getByText('溫控器', { exact: false }).first()).toBeVisible()
    await expect(page.getByText('溫度計', { exact: false }).first()).toBeVisible()
    await expect(page.locator('input[type="checkbox"], [role="checkbox"]')).toHaveCount(12)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.goto('/buying-guide')
    await hydrated(page)
    const steps = page.getByRole('list', { name: '購買流程步驟' })
    await expect(steps.getByRole('listitem')).toHaveCount(3)
    await expect(page.getByText(/24 小時/).first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test('同頁網址變更可還原商城物種、關鍵字、排序及篩選', async ({ page }) => {
  await page.goto('/shop/all')
  await hydrated(page)
  const navigate = async (url: string) => {
    await page.evaluate(
      (url) =>
        (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties.$router.push(
          url
        ),
      url
    )
  }
  await navigate('/shop/all?sp=肥尾守宮&kw=Ghost&sort=price_asc&sexU=false')
  await expect(
    page.getByRole('button', { name: '移除條件：關鍵字：Ghost', exact: true })
  ).toBeVisible()
  await expect(page.getByLabel('排序方式')).toHaveValue('price_asc')
  await expect(page.getByText('不含未確認性別', { exact: false }).first()).toBeVisible()
  await navigate('/shop/all?kw=Tremper')
  await expect(
    page.getByRole('button', { name: '移除條件：關鍵字：Tremper', exact: true })
  ).toBeVisible()
  await expect(page.getByLabel('排序方式')).toHaveValue('price_desc')
  await page.goBack()
  await expect(
    page.getByRole('button', { name: '移除條件：關鍵字：Ghost', exact: true })
  ).toBeVisible()
  await expect(page.getByLabel('排序方式')).toHaveValue('price_asc')
})

test('舊計算機連結保留參數並正常轉址', async ({ page }) => {
  await page.goto('/calc?source=legacy#results')
  await expect(page).toHaveURL(/\/calculator\?source=legacy#results$/)
  await expect(page.locator('h1')).toBeVisible()
})

test('選到單一急性警訊立即提供醫院入口，不要求完成其餘題目', async ({ page }) => {
  await page.goto('/health')
  await hydrated(page)
  await page.getByRole('button', { name: '開始緊急快篩', exact: true }).click()
  await page.getByRole('button', { name: '抽搐、痙攣、突然無法翻身', exact: true }).click()
  const notice = page.getByRole('alert')
  await expect(
    notice.getByRole('heading', { name: '請立即聯絡爬蟲獸醫', exact: true })
  ).toBeVisible()
  await expect(notice.getByRole('link', { name: /查找醫院與電話/ })).toHaveAttribute(
    'href',
    '/hospital'
  )
  const progress = page.getByRole('progressbar', { name: '問卷作答進度' })
  await expect(progress).toBeVisible()
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow'))).toBeLessThan(100)
})

test('文章封面載入失敗後可重試，作者 Logo 使用站內檔案', async ({ page }) => {
  let failed = true
  await page.route('**/cover-retry.svg', (route) =>
    route.fulfill(
      failed
        ? { status: 404, body: '' }
        : {
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="orange"/></svg>'
          }
    )
  )
  await page.route('**/rest/v1/*articles?**', (route) => {
    if (!new URL(route.request().url()).searchParams.has('id')) return route.fallback()
    return route.fulfill({
      json: {
        id: 'ART-011',
        title: '封面重試驗收',
        status: 'Published',
        category: '健康照護',
        content: '<h2>觀察</h2><p>驗收用內容</p>',
        image_url: '/cover-retry.svg'
      }
    })
  })
  await page.goto('/articles')
  await hydrated(page)
  await page.locator('.article-entry[href="/articles/ART-011"]').click()
  await expect(page.locator('.reader-header h1')).toHaveText('封面重試驗收')
  await expect(page.locator('.article-hero-image button')).toBeVisible()
  failed = false
  await page.locator('.article-hero-image button').click()
  await expect(page.locator('.article-hero-image img')).toBeVisible()
  await expect
    .poll(() =>
      page
        .locator('.article-hero-image img')
        .evaluate((image: HTMLImageElement) => image.naturalWidth)
    )
    .toBe(800)
  await expect(page.locator('.author-avatar')).toHaveAttribute('src', '/logo.png')
})

test('個體建檔日期不會冒充照片更新日期', async ({ page }) => {
  const animal = {
    id: 'PHOTO-DATE-TEST',
    species: '豹紋守宮',
    morph: '日期驗收',
    status: 'ForSale',
    listing_price: 8000,
    genes: [],
    photo_updated_at: null,
    created_at: '1990-01-01T00:00:00Z'
  }
  await page.route('**/rest/v1/*animals**', (route) =>
    route.fulfill({
      json: new URL(route.request().url()).searchParams.has('id') ? animal : [animal]
    })
  )
  await page.goto('/shop/all')
  await hydrated(page)
  await page.evaluate(() =>
    (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties.$router.push(
      '/product/PHOTO-DATE-TEST'
    )
  )
  await expect(page.locator('.prod-title')).toContainText('日期驗收')
  await expect(page.locator('.record-facts')).toContainText('未登錄，購買前可索取最新影像')
  await expect(page.locator('.record-facts')).not.toContainText('1990-01-01')
})

test('重疊的 Zero 與無紋模型不顯示獨立相乘機率，移除衝突後可恢復', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calculator')
  await hydrated(page)
  await page.getByRole('button', { name: /^物種：/ }).click()
  await page
    .locator('#calc-menu-species')
    .getByRole('button', { name: '肥尾守宮', exact: true })
    .click()
  const parent = page.locator('.calc-parent-card').first()
  await parent.getByRole('button', { name: '零 基因', exact: true }).click()
  await parent.getByRole('button', { name: '無紋 基因', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('不能將兩者當成獨立位點相乘')
  await expect(page.locator('.calc-res-card-grid')).toHaveCount(0)
  await parent.getByRole('button', { name: '無紋 基因', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.calc-res-card-grid')).toBeVisible()
})

for (const width of [390, 768]) {
  test(`${width}px 觸控裝置減少動態效果時不掛載 WebGL`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce'
    })
    const page = await context.newPage()
    await page.goto('/')
    await hydrated(page)
    await expect(page.locator('canvas')).toHaveCount(0)
    await expect(page.getByRole('link', { name: '前往首頁', exact: true })).toBeInViewport()
    for (const path of ['/hero-lab', '/hero-lab-preview']) {
      expect((await page.goto(path))?.status()).toBe(404)
      await expect(page.locator('.dive, .hero-lab, canvas')).toHaveCount(0)
    }
    await expect(page.locator('canvas')).toHaveCount(0)
    await context.close()
  })
}
