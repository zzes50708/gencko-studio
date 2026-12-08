import { test, expect } from '@playwright/test'

for (const width of [320, 390, 768, 1440]) {
  test(`${width}px 詞條長資料完整換行且工具入口可操作`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const gene = {
      name: '長詞條' + 'LongGeneName'.repeat(8),
      inheritance_mode: 'PolygenicLineBred'.repeat(12),
      discovery_year: '尚待資料考證',
      warning: '確認繁殖紀錄後再判讀。',
      brief: '外觀與遺傳判斷須配合完整紀錄。',
      detail: '完整保留既有詞條說明。',
      image_url: '/images/home-gecko.webp',
      source: 'https://example.org/' + 'LongSource'.repeat(20)
    }
    await page.route('**/rest/v1/*genetic_pages**', (route) =>
      route.fulfill({
        json: new URL(route.request().url()).searchParams.has('name') ? gene : [gene]
      })
    )
    await page.goto('/certificates')
    await page.waitForFunction(() => {
      const app = (document.querySelector('#__nuxt') as any)?.__vue_app__
      return app && !app.config.globalProperties.$nuxt.isHydrating
    })
    await page.evaluate(
      (name) =>
        (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties.$router.push(
          '/genes/' + encodeURIComponent(name)
        ),
      gene.name
    )
    await expect(page.locator('h1')).toHaveText(gene.name)
    const warning = page.getByRole('complementary', { name: '警語' })
    const summary = page.getByRole('region', { name: '詞條速讀' })
    const image = page.locator('.gene-observation')
    await expect(warning).toContainText(gene.warning)
    for (const label of ['外觀辨識與簡述', '遺傳資訊', '判讀限制']) {
      await expect(summary.getByText(label, { exact: true })).toBeVisible()
    }
    await expect(summary).toContainText(gene.inheritance_mode)
    expect((await warning.boundingBox())!.y).toBeLessThan((await image.boundingBox())!.y)
    expect((await summary.boundingBox())!.y).toBeLessThan((await image.boundingBox())!.y)

    await expect(page.locator('.detail-txt')).toBeVisible()
    await expect(page.locator('.detail-txt')).toHaveText(gene.detail)
    const metrics = await page
      .locator('.gene-title, .gene-facts dd, .source-text')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return { x: r.x, right: r.right, overflow: el.scrollWidth > el.clientWidth + 1 }
        })
      )
    expect(metrics.every((m) => m.x >= 0 && m.right <= width && !m.overflow)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.locator('.source-text a')).toHaveAttribute('href', gene.source)
    const calculator = page.getByRole('link', { name: '前往基因計算機', exact: true })
    const box = (await calculator.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.height).toBeGreaterThanOrEqual(44)
    await calculator.click()
    await expect(page).toHaveURL(/\/calculator$/)
  })
}

test('缺圖片或補充資料時仍顯示速讀與返回入口', async ({ page }) => {
  const gene = { name: 'WY', brief: '既有外觀簡述。', image_url: '   ' }
  await page.setViewportSize({ width: 320, height: 800 })
  await page.route('**/rest/v1/*genetic_pages**', (route) =>
    route.fulfill({ json: new URL(route.request().url()).searchParams.has('name') ? gene : [gene] })
  )
  await page.goto('/certificates')
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__
    return app && !app.config.globalProperties.$nuxt.isHydrating
  })
  await page.evaluate(() =>
    (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties.$router.push(
      '/genes'
    )
  )
  await page.locator('a[href="/genes/WY"]').first().click()
  await expect(page.getByRole('heading', { name: gene.name })).toBeVisible()
  await expect(page.getByRole('region', { name: '詞條速讀' })).toContainText(gene.brief)
  await expect(page.locator('.warn-box, .gene-observation, .detail-section')).toHaveCount(0)
  await expect(page.locator('.source-text')).toHaveText('尚未提供資料來源。')
  await page.getByRole('button', { name: '返回圖鑑', exact: true }).click()
  await expect(page).toHaveURL(/\/genes$/)
})
