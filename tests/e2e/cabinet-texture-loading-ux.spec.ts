import { test, expect } from '@playwright/test'
test('只載入清水模貼皮，切換視角後不重複下載', async ({ page }) => {
  test.setTimeout(60000)
  const requests: string[] = []
  page.on('request', (r) => {
    if (/\/(concrete|stone)-v2-(normal|roughness)\.jpg/.test(r.url())) requests.push(r.url())
  })
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('/merch?studio=1')
  await page.waitForFunction(
    () => !!(document.querySelector('.cabinet-workspace') as any)?.__vueParentComponent
  )
  await page.locator('.option-tabs').getByText('材質').click()
  await expect(page.locator('.finish-sample')).toContainText('清水模紋理貼皮')
  await expect.poll(() => requests.length).toBe(2)
  await page.getByLabel('快速切換照明情境').selectOption({ label: '自然日光' })
  await expect(page.getByLabel('快速切換照明情境')).toHaveValue('1')
  await page.getByRole('button', { name: '放大預覽', exact: true }).click()
  await expect(page.locator('.cabinet-workspace canvas')).toBeVisible({ timeout: 30000 })
  await expect.poll(() => requests.filter((u) => u.includes('concrete')).length).toBe(2)
  expect(requests.filter((u) => u.includes('stone'))).toHaveLength(0)
  await page.getByRole('button', { name: '調整配置', exact: true }).click()
  await page.getByRole('button', { name: '看背板開口' }).click()
  await expect(page.getByLabel('切換視角')).toHaveValue('back')
  await page.getByRole('button', { name: '看貼皮細節' }).click()
  await expect(page.getByLabel('切換視角')).toHaveValue('surface')
  expect(requests).toHaveLength(2)
})

test('桌面切換分類時只移動選項區，模型保持在首屏', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/merch')
  const stage = page.locator('.workspace-render')
  await expect(page.locator('.cabinet-workspace[aria-busy=false] canvas')).toBeVisible({
    timeout: 30000
  })
  await expect(stage).toBeInViewport({ ratio: 1 })
  const initial = await stage.boundingBox()
  for (const name of ['材質', '收納', '設備', '照明', '工具', '盒款']) {
    await page.locator('.option-tabs').getByText(name, { exact: true }).click()
    await expect(page.locator('.option-tabs [aria-pressed="true"]')).toHaveText(name)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect(await stage.boundingBox()).toEqual(initial)
  }
})
