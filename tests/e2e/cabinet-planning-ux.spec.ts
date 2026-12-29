import { test, expect } from '@playwright/test'

test('減少動態時仍可配置、比對、復原及核對空間', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce'
  })
  const page = await context.newPage()
  await page.goto('/merch')
  await expect(page.locator('.flat-cabinet')).toBeVisible()
  await expect(page.locator('.cabinet-workspace canvas')).toHaveCount(0)
  await expect(page.locator('.finish-sample')).toContainText('清水模紋理貼皮')
  await page.getByRole('button', { name: /加入比較/ }).click()
  await page.getByLabel('常用範本', { exact: true }).selectOption('a6')
  const summary = page.locator('#cabinet-summary')
  await expect(summary).toHaveValue(/共 16 抽/)
  await page.getByRole('button', { name: '復原', exact: true }).click()
  await expect(summary).toHaveValue(/清水模紋理/)
  await page.getByRole('button', { name: '重做' }).click()
  await expect(summary).toHaveValue(/共 16 抽/)
  await page.getByRole('button', { name: '套用方案 1' }).click()
  await page.getByLabel('可用寬度').fill('50')
  await page.getByLabel('數量（隻）').fill('12')
  await page.getByLabel('特殊貼皮需求').fill('白橡木')
  await expect(summary).toHaveValue(/清水模紋理[\s\S]*白橡木[\s\S]*尚缺 4 抽[\s\S]*不足 3.5 cm/)
  await page.getByRole('combobox', { name: '溫度計數量', exact: true }).selectOption('2')
  await expect(summary).toHaveValue(/NT\$400/)
  await page.getByLabel('配置工具', { exact: true }).selectOption('ar')
  await expect(page.locator('.workspace-footer')).toContainText('不支援 AR')
  await context.close()
})
test('手機完成配置後焦點移入需求區，分享與下載不含手填需求', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce'
  })
  const page = await context.newPage()
  await context.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (t: string) => {
          ;(window as any).copied = t
        }
      }
    })
  )
  await page.goto('/merch')
  await page.getByLabel('特殊貼皮需求').fill('不可分享')
  const [editor] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: '開始配置' }).tap()
  ])
  await editor.getByLabel('配置工具', { exact: true }).selectOption('share')
  await expect.poll(() => editor.evaluate(() => (window as any).copied)).toContain('#cabinet=')
  expect(await editor.evaluate(() => (window as any).copied)).not.toContain(
    encodeURIComponent('不可分享')
  )
  const file = editor.waitForEvent('download')
  await editor.getByLabel('配置工具', { exact: true }).selectOption('pdf')
  expect((await file).suggestedFilename()).toMatch(/\.pdf$/)
  await editor.getByRole('button', { name: '完成配置' }).tap()
  await expect(page.locator('.cabinet-inquiry-grid')).toBeFocused()
  await expect(page.locator('.cabinet-inquiry-grid')).toBeInViewport()
  await context.close()
})
