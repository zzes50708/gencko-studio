import { test, expect } from './fixtures/public-test'

const inventory = Array.from({ length: 45 }, (_, n) => ({
  ID: `UX-${n + 1}`,
  Species: '豹紋守宮',
  Morph: `測試個體 ${n + 1}`,
  Status: 'ForSale',
  ListingPrice: n === 0 ? 8000 : 5000 - n,
  GenderType: '公',
  Birthday: '2025-01-01',
  Genes: ['土匪'],
  ImageURL: ''
})).concat([
  {
    ID: 'UX-F',
    Species: '肥尾守宮',
    Morph: '肥尾測試',
    Status: 'ForSale',
    ListingPrice: 3000,
    GenderType: '母',
    Birthday: '2025-01-01',
    Genes: ['幽靈'],
    ImageURL: ''
  }
])
async function seed(page: any) {
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties
    return app?.$pinia?._s.get('main') && !app.$nuxt.isHydrating
  })
  await page.evaluate(async (items: typeof inventory) => {
    const store = (
      document.querySelector('#__nuxt') as any
    ).__vue_app__.config.globalProperties.$pinia._s.get('main')
    await store.ensureInventoryLoaded()
    ;(window as any).uxStore = store
    store.inv = items
    store.loading = false
    store.inventoryLoaded = true
  }, inventory)
}

test('分享比較的移除更新網址，重新載入不復活', async ({ page }) => {
  await page.goto('/compare?ids=UX-1,UX-2')
  await seed(page)
  await expect(page.getByRole('link', { name: '返回商城', exact: true })).toHaveAttribute(
    'href',
    '/shop/all'
  )
  await expect(page.locator('.item-heading')).toHaveCount(2)
  await page.getByRole('button', { name: '移除 測試個體 1 比較項目' }).click()
  await expect(page.locator('.item-heading')).toHaveCount(1)
  await expect(page).toHaveURL(/ids=UX-2/)
  await page.reload()
  await seed(page)
  await expect(page.locator('.item-heading')).toHaveCount(1)
})

test('比較清單重新載入保留，卡片功能直接可操作', async ({ page }) => {
  await page.goto('/shop/all', { waitUntil: 'domcontentloaded' })
  await seed(page)
  await page
    .locator('.catalog-card')
    .first()
    .getByRole('button', { name: '加入比較', exact: true })
    .click()
  await expect(
    page.locator('.catalog-card').first().getByRole('button', { name: '移出比較', exact: true })
  ).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await seed(page)
  await expect(
    page.locator('.catalog-card').first().getByRole('button', { name: '移出比較', exact: true })
  ).toBeVisible()
  const control = page
    .locator('.catalog-card')
    .first()
    .getByRole('button', { name: '移出比較', exact: true })
  await control.focus()
  await expect(control).toBeFocused()
})

test('手機篩選草稿、價格驗證、固定操作及返回隔離', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  })
  const page = await context.newPage()
  await page.goto('/shop/all')
  await seed(page)
  await page.getByRole('button', { name: '篩選', exact: true }).tap()
  const dialog = page.getByRole('dialog', { name: '篩選條件', exact: true })
  await expect(dialog).toBeVisible()
  expect(
    await page.evaluate(() => {
      ;(document.querySelector('input[type=search]') as HTMLElement)?.focus()
      return !!document.activeElement?.closest('dialog')
    })
  ).toBe(true)
  await dialog.getByLabel('最低價格').fill('9000')
  await dialog.getByLabel('最高價格').fill('1000')
  await expect(dialog.getByText('最低價不可高於最高價', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /顯示.*隻/ })).toBeDisabled()
  await page.goBack()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/shop\/all$/)
  await page.getByRole('button', { name: '篩選', exact: true }).tap()
  await expect(dialog.getByLabel('最低價格')).toHaveValue('')
  await dialog.locator('.filter-dialog-shell').evaluate(async (shell) => {
    await Promise.allSettled(shell.getAnimations().map((animation) => animation.finished))
  })
  const before = (await dialog.locator('.filter-dialog-actions').boundingBox())!.y
  await dialog.locator('.filter-dialog-body').evaluate((e) => (e.scrollTop = e.scrollHeight))
  expect((await dialog.locator('.filter-dialog-actions').boundingBox())!.y).toBe(before)
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(dialog).toBeHidden()
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).overflow))
    .not.toBe('hidden')
  await context.close()
})

test('手機基因草稿提交與切物種清理，總數不只顯示載入數', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    // 隔離 PWA 更新重載，避免打斷測試用庫存注入。
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  })
  const page = await context.newPage()
  await page.goto('/shop/all')
  await seed(page)
  await expect(page.locator('.catalog-summary')).toContainText('共 45 隻')
  await page.getByRole('button', { name: '篩選', exact: true }).tap()
  const dialog = page.getByRole('dialog', { name: '篩選條件', exact: true })
  await dialog
    .locator('summary')
    .filter({ hasText: /^多遺傳/ })
    .tap()
  await dialog.getByLabel('土匪', { exact: true }).check()
  await dialog.getByLabel('最高價格').fill('7999')
  await page.evaluate(() => {
    const back = history.back.bind(history)
    history.back = () => {
      ;(window as Window & { resumeFilterHistory?: () => void }).resumeFilterHistory = () => {
        history.back = back
        back()
      }
    }
  })
  await expect(page).toHaveURL(/\/shop\/all$/)
  await dialog.getByRole('button', { name: /顯示.*隻/ }).tap()
  await expect(page.locator('.catalog-summary')).toContainText('共 44 隻')
  await expect(page).toHaveURL(/\/shop\/all$/)
  await page.evaluate(() => {
    ;(window as Window & { resumeFilterHistory?: () => void }).resumeFilterHistory?.()
  })
  await expect(page).toHaveURL(/genes=/)
  await page.getByRole('button', { name: '肥尾守宮', exact: true }).tap()
  await expect(page.locator('.catalog-card')).toHaveCount(1)
  await expect(page).not.toHaveURL(/genes=/)
  await context.close()
})

test('窄手機價格完整、工具列緊湊，兩隻比較同屏', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 844 },
    hasTouch: true,
    isMobile: true
  })
  const page = await context.newPage()
  await page.goto('/shop/all')
  await seed(page)
  const price = page.locator('.catalog-card .catalog-card-price').first()
  const card = page.locator('.catalog-card').first()
  await expect(card.locator('.mobile-card-details-body')).toBeHidden()
  const compactHeight = (await card.boundingBox())!.height
  const neighbor = page.locator('.catalog-card').nth(1)
  const neighborHeight = (await neighbor.boundingBox())!.height
  const neighborPriceY = (await neighbor.locator('.catalog-card-price').boundingBox())!.y
  await expect(card.locator('summary')).toHaveCount(0)
  expect((await card.boundingBox())!.height).toBeCloseTo(compactHeight, 0)
  expect((await neighbor.boundingBox())!.height).toBeCloseTo(neighborHeight, 0)
  expect((await neighbor.locator('.catalog-card-price').boundingBox())!.y).toBeCloseTo(
    neighborPriceY,
    0
  )
  expect(await price.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  expect(
    Math.round((await page.locator('.catalog-card-actions button').first().boundingBox())!.height)
  ).toBeGreaterThanOrEqual(44)
  await page
    .locator('.catalog-card')
    .first()
    .getByRole('button', { name: '加入比較', exact: true })
    .tap()
  expect((await page.locator('.compare-bar').boundingBox())!.height).toBeLessThanOrEqual(80)
  await page.locator('.compare-bar').getByRole('button', { name: '管理', exact: true }).tap()
  const panel = page.getByRole('dialog', { name: '管理收藏與比較' })
  await panel.getByRole('button', { name: /^移除 .* 比較項目/ }).tap()
  await expect(panel.getByText('尚未加入比較，最多可選三隻。')).toBeVisible()
  await panel.getByRole('button', { name: '關閉' }).tap()
  await expect(page.locator('.compare-bar')).toBeHidden()
  await page.goto('/compare?ids=UX-1,UX-2')
  await seed(page)
  expect(
    await page.locator('.compare-scroll').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)
  ).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await context.close()
})

test('載入較多個體後返回列表保留位置，不跳到底部', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  })
  const page = await context.newPage()
  await page.goto('/shop/all', { waitUntil: 'domcontentloaded' })
  await seed(page)
  await page.evaluate(() => {
    ;(window as any).uxStore.displayLimit = 45
  })
  await expect(page.locator('.catalog-card')).toHaveCount(45)
  await page.evaluate(() => window.scrollTo({ top: 1600, behavior: 'instant' }))
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1500)
  const before = await page.evaluate(() => scrollY)
  await page
    .locator('.catalog-card-photo')
    .nth(8)
    .evaluate((e: HTMLElement) => e.click())
  await expect(page).toHaveURL(/\/product\/UX-/)
  await page.goBack()
  await expect(page.locator('.catalog-card')).toHaveCount(45)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 50)
  expect(await page.evaluate(() => scrollY)).toBeLessThan(before + 50)
  await context.close()
})

test('Compare dock keyboard focus follows removed items and returns to the toolbar', async ({ page }) => {
  await page.goto('/shop/all')
  await seed(page)
  await page.locator('.catalog-card').nth(0).getByRole('button', { name: '加入比較', exact: true }).click()
  await page.locator('.catalog-card').nth(1).getByRole('button', { name: '加入比較', exact: true }).click()
  const buttons = page.locator('.compare-bar-item button')
  await expect(buttons).toHaveCount(2)
  await buttons.first().press('Enter')
  await expect(buttons).toHaveCount(1)
  await expect(buttons.first()).toBeFocused()
  await buttons.first().press('Enter')
  await expect(page.locator('.catalog-toolbar')).toBeFocused()
  await expect(page.locator('.compare-bar')).toBeHidden()
})
