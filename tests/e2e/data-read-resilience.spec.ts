import { test, expect } from './fixtures/public-test'

for (const width of [390, 1440]) {
  test(`${width}px 醫院地圖掛載空檔仍保留提示位置`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL, viewport: { width, height: 900 },
      hasTouch: width < 768, serviceWorkers: 'block'
    })
    try {
      const page = await context.newPage()
      // 關閉 JS 會刻意隱藏地圖並顯示純文字名錄。保留腳本能力，讓 Nuxt 程式停在掛載前。
      await page.route('**/_nuxt/*.js', route => route.abort())
      await page.goto('/hospital')
      expect(await page.evaluate(() => matchMedia('(scripting: enabled)').matches)).toBe(true)
      const placeholder = page.locator('.hosp-map-placeholder')
      const status = page.locator('.hosp-refresh-status')
      const stage = await placeholder.boundingBox()
      const before = await status.boundingBox()
      expect(stage).toBeTruthy()
      expect(before!.y).toBeGreaterThanOrEqual(stage!.y + stage!.height)
      // Simulate the gap between removing the SSR placeholder and mounting client JS.
      await placeholder.evaluate(el => { (el as HTMLElement).style.display = 'none' })
      const after = await status.boundingBox()
      expect(Math.abs(after!.y - before!.y)).toBeLessThan(1)
    } finally { await context.close() }
  })
}

const hospital = {
  id: 98701,
  name: '名錄恢復驗收院所',
  address: '台北市中正區測試路1號',
  city: '台北市',
  district: '中正區',
  status: 'active',
  phone: '02-12345678',
  accept_species: ['爬蟲'],
  latitude: 25.03,
  longitude: 121.51
}

test('醫院客戶端讀取逾時可重試，離頁取消後不阻擋其他頁面', async ({ page }) => {
  test.setTimeout(45000)
  let stalled = true
  const waiting: (() => void)[] = []
  await page.route('**/rest/v1/hospitals?**', async (route) => {
    if (stalled) await new Promise<void>((resolve) => waiting.push(resolve))
    await route.fulfill({ json: [hospital] }).catch(() => {})
  })
  try {
    await page.goto('/care')
    // 等待 Vue 接管連結，避免整頁換頁直接讀取伺服器資料。
    await page.waitForFunction(() =>
      (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false
    )
    await page.getByRole('link', { name: '特寵醫院', exact: true }).last().click()
    await expect(page).toHaveURL(/\/hospital$/)
    const alert = page.locator('.hosp-refresh-status')
    await expect(alert).toHaveAttribute('role', 'alert', { timeout: 14000 })
    await expect(alert).toHaveText('醫院名錄暫時無法載入，請稍後重試。')
    stalled = false
    for (const done of waiting.splice(0)) done()
    await page.getByRole('button', { name: '重新載入院所', exact: true }).click()
    await expect(alert).toHaveAttribute('role', 'status')
    await expect(page.locator('.hosp-refresh-status')).toHaveText('')
    // Start another shared read and leave while it is pending.
    stalled = true
    await page.evaluate(() => {
      const nuxt = (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties
        .$nuxt
      nuxt.hooks.callHook('app:data:refresh', ['hospitals-v1'])
    })
    await expect(page.getByText('正在更新院所資料，地圖暫時保留目前位置。')).toBeVisible()
    await page.getByRole('link', { name: '首頁', exact: true }).first().click()
    await expect(page).toHaveURL(/\/home$/)
    await expect(page.locator('h1')).toBeVisible()
  } finally {
    for (const done of waiting) done()
  }
})

test('商城最新空目錄不重新顯示 SSR 的舊商品結構化資料', async ({ page }) => {
  await page.route('**/rest/v1/site_public_animals?**', (route) => route.fulfill({ json: [] }))
  await page.goto('/shop/all')
  await expect(page.getByRole('heading', { name: '目前沒有符合條件的商品' })).toBeVisible()
  await expect
    .poll(() =>
      page.locator('script[type="application/ld+json"]').evaluateAll((elements) => {
        const collection = elements
          .map((el) => JSON.parse(el.textContent || '{}'))
          .find((v) => v['@type'] === 'CollectionPage')
        return Boolean(collection?.mainEntity)
      })
    )
    .toBe(false)
})
