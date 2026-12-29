import { test, expect, type Page } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const plan = (page: Page) =>
  JSON.parse(
    new URL(page.url()).hash
      ? (new URLSearchParams(new URL(page.url()).hash.slice(1)).get('cabinet') ?? '{}')
      : '{}'
  )
const ready = async (page: Page) => {
  await expect(page.locator('.cabinet-workspace[aria-busy=false] canvas')).toBeVisible({
    timeout: 35000
  })
}

test('手機由分享頁完成配置，重整仍採用最後確認的層數', async ({ page }) => {
  test.setTimeout(60000)
  const hash = new URLSearchParams({
    cabinet: JSON.stringify({ version: 1, boxVariant: 'a4', columns: 1, rows: 2 })
  })
  await page.goto('/merch#' + hash)
  // 瀏覽器啟用後才能讀取網址片段，伺服器預先輸出的摘要尚未套用分享配置。
  await page.locator('#studio-hint').waitFor()
  await expect(page.locator('#cabinet-summary')).toHaveValue(/排列：2 層/)
  const [editor] = await Promise.all([page.waitForEvent('popup'), button(page, '開始配置').tap()])
  await button(editor, '層數').tap()
  await editor
    .getByRole('dialog', { name: '層數', exact: true })
    .getByRole('button', { name: '5', exact: true })
    .tap()
  await button(editor, '完成配置').tap()
  await expect.poll(() => editor.isClosed()).toBe(true)
  expect(plan(page).rows).toBe(5)
  await page.reload()
  await page.locator('#studio-hint').waitFor()
  await expect(page.locator('#cabinet-summary')).toHaveValue(/排列：5 層/)
  await expect(page.locator('canvas')).toHaveCount(0)
})

test('情境、燈效比較、純展示與橫向工具列', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('/merch?studio=1')
  await ready(page)
  await page.locator('.option-tabs').getByText('照明').tap()
  await button(page, '自然日光').tap()
  await expect.poll(() => plan(page).lightLevel).toBe(82)
  await button(page, '夜間 LED').tap()
  await expect.poll(() => plan(page).lightLevel).toBe(6)
  expect(plan(page).ledLayers).toBe(0)
  await button(page, 'LED照明層數').tap()
  await page
    .getByRole('dialog', { name: 'LED照明層數', exact: true })
    .getByText('4 層', { exact: true })
    .tap()
  await button(page, '放大預覽').tap()
  await page.getByLabel('快速切換照明情境').selectOption({ label: '展示間' })
  await expect.poll(() => plan(page).lightLevel).toBe(60)
  await page.getByLabel('切換視角').selectOption('row-3')
  await expect(page.getByLabel('切換視角')).toHaveValue('row-3')
  await button(page, '比較 LED 燈效').tap()
  await expect.poll(() => plan(page).ledEnabled).toBe(false)
  await page.locator('select[aria-label=配置工具]').selectOption('showcase')
  await expect(page.locator('.workspace-toolbar')).toBeHidden()
  await expect(page.locator('.workspace-view')).toBeHidden()
  await button(page, '退出展示').tap()
  await page.setViewportSize({ width: 844, height: 390 })
  for (const name of ['放大模型', '縮小模型', '復位'])
    await expect(button(page, name)).toBeVisible()
  await button(page, '調整配置').tap()
  await expect
    .poll(() =>
      page.locator('.workspace-render canvas').evaluate((el) => {
        const canvas = el as HTMLCanvasElement
        return Math.abs(canvas.width / canvas.height - el.clientWidth / el.clientHeight)
      })
    )
    .toBeLessThan(0.02)
  await page.setViewportSize({ width: 915, height: 412 })
  await expect(page.locator('.option-tabs')).toBeInViewport({ ratio: 1 })
  await page.locator('.option-tabs').getByText('照明').tap()
  await expect(page.getByLabel('快速切換照明情境')).toBeInViewport({ ratio: 1 })
  const preview = (await page.locator('.workspace-render').boundingBox())!
  const actions = (await page.locator('.mobile-confirm').boundingBox())!
  expect(actions.x).toBeGreaterThanOrEqual(preview.x + preview.width - 1)
})
