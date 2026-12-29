import { expect, test } from '@playwright/test'

test('手機整合導覽保留會員、主題切換與評估進度列', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 844 },
    isMobile: true,
    hasTouch: true
  })
  const page = await context.newPage()
  await page.goto('/shop')
  await page.waitForFunction(
    () =>
      (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties.$nuxt
        ?.isHydrating === false
  )
  await expect(page.locator('.sticky-nav')).toBeHidden()
  await expect(page.locator('.bottom-nav .label')).toHaveText([
    '首頁',
    '選購 ▾',
    '知識 ▾',
    '工具 ▾',
    '更多 ▾'
  ])
  const more = page.getByRole('button', { name: '更多', exact: true })
  await more.tap()
  const sheet = page.getByRole('dialog', { name: '更多導覽選單' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('button', { name: '關閉' })).toBeFocused()
  await page.goBack()
  await expect(sheet).toBeHidden()
  await expect(more).toBeFocused()
  await expect(page).toHaveURL(/\/shop$/)
  await more.tap()
  await expect(sheet.getByRole('heading', { level: 2 })).toHaveText(['工作室', '會員'])
  await expect(sheet.getByRole('link', { name: '品牌動畫', exact: true })).toHaveAttribute(
    'href',
    '/'
  )
  await expect(sheet.getByRole('link', { name: '設備配置預覽', exact: true })).toHaveAttribute(
    'href',
    '/merch'
  )
  const theme = sheet.getByRole('switch', { name: '夜間模式', exact: true })
  const before = await theme.getAttribute('aria-checked')
  await theme.tap()
  await expect(theme).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true')
  await sheet.getByRole('link', { name: '我的專區' }).tap()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: '我的專區' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  await page.goto('/qs')
  const progress = page.getByRole('progressbar', { name: '評估作答進度' })
  await expect(progress).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 800))
  const toolbar = page.locator('.qs-quiz-toolbar')
  await expect(toolbar).toHaveCSS('position', 'fixed')
  await expect
    .poll(async () => {
      const dock = await toolbar.boundingBox()
      const nav = await page.locator('.bottom-nav').boundingBox()
      return Math.abs(dock!.y + dock!.height - nav!.y)
    })
    .toBeLessThanOrEqual(2)
  await page.locator('.bottom-nav button').filter({ hasText: '工具' }).tap()
  const tools = page.getByRole('dialog', { name: '工具導覽選單' })
  await expect(tools.getByRole('link', { name: '飼養準備度自評', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await expect(tools.getByRole('link', { name: '特寵醫院', exact: true })).toHaveAttribute(
    'href',
    '/hospital'
  )
  await page.setViewportSize({ width: 1280, height: 844 })
  await expect(page.locator('.sheet')).toBeHidden()
  await expect(page.locator('.sticky-nav')).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  await context.close()
})

test('手機 3D 選單重複觸控、完整顯示與背景鎖定', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  })
  const page = await context.newPage()
  await page.goto('/merch?studio=1')
  const rows = page.getByRole('button', { name: '層數', exact: true })
  for (const value of ['8', '4', '8']) {
    await rows.tap()
    const dialog = page.getByRole('dialog', { name: '層數', exact: true })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: value, exact: true }).tap()
    await expect(rows).toContainText(value)
    await expect(dialog).toBeHidden()
  }
  await page.locator('.option-tabs').getByText('收納', { exact: true }).tap()
  await page.getByRole('button', { name: '收納抽屜內高', exact: true }).tap()
  const dialog = page.getByRole('dialog', { name: '收納抽屜內高', exact: true })
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden')
  const before = await page.evaluate(() => scrollY)
  const list = dialog.locator('.cabinet-picker-list')
  expect(await list.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
  for (const value of ['0 cm', '10 cm', '80 cm']) {
    const box = (await dialog.getByRole('button', { name: value, exact: true }).boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(844)
  }
  expect(await page.evaluate(() => scrollY)).toBe(before)
  await dialog.getByRole('button', { name: '80 cm', exact: true }).tap()
  await expect(dialog).toBeHidden()
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden')
  await expect(page.getByRole('button', { name: '收納抽屜內高', exact: true })).toContainText(
    '80 cm'
  )
  await page.getByRole('button', { name: '完成配置', exact: true }).tap()
  await expect(page.locator('.cabinet-inquiry-grid')).toBeVisible()
  await expect(page.locator('#cabinet-summary')).toHaveValue(/收納內高：80 cm/)
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  await context.close()
})
