import { test, expect } from './fixtures/public-test'

for (const width of [320, 390, 768, 1440]) {
  test(`新手與購買流程在 ${width}px 沒有溢出且入口完整`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 844 },
      hasTouch: width < 768,
      isMobile: width < 768
    })
    const page = await context.newPage()
    await page.goto('/start-here')
    const starter = page.getByRole('list', { name: '飼養準備三步' })
    await expect(starter.getByRole('heading')).toHaveText([
      '選定物種',
      '備妥並試運轉環境',
      '確認照護與就醫準備'
    ])
    await expect(starter.getByText('完成標準', { exact: true })).toHaveCount(3)
    await expect(page.locator('#starter-paths a[href="/qs"]')).toBeVisible()
    await expect(page.locator('#starter-checklist a[href="/care"]')).toBeVisible()
    await expect(page.getByRole('checkbox', { name: '溫控器', exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.locator('#starter-checklist').locator('details')).toHaveCount(0)
    await expect(starter.getByRole('link')).toHaveCount(0)
    await page.goto('/buying-guide')
    const steps = page.getByRole('list', { name: '購買流程步驟' })
    await expect(steps.getByRole('heading')).toHaveText([
      '挑選個體',
      '附個體 ID 向官方 LINE 確認',
      '安排付款與交接'
    ])
    const receipt = page.getByRole('complementary', { name: '收件提醒' })
    await expect(receipt).toBeInViewport()
    await expect(receipt).toContainText('收件開箱請全程錄影')
    await expect(receipt).toContainText('收件後 24 小時內')
    const contact = steps.getByRole('link', { name: '聯絡官方 LINE' })
    await expect(contact).toHaveAttribute('href', /^https:\/\/line\.me\//)
    await expect(contact).toHaveAttribute('target', '_blank')
    await expect(contact).toHaveAttribute('rel', 'noopener noreferrer')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const rules = page.getByRole('table', { name: '購買與售後規定' })
    await expect(rules.getByRole('columnheader')).toHaveText(['情況', '要做什麼', '期限或條件'])
    await expect(rules.getByRole('rowheader', { name: '運送異常' })).toBeVisible()
    await page.getByRole('link', { name: '閱讀購買問答' }).click()
    await expect(page).toHaveURL(/faq\?category=purchase/)
    await expect(page.locator('#faq-tab-purchase')).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('#faq-panel-purchase')).toBeVisible()
    await context.close()
  })
}

test('購買問答直接載入與同頁切換都支援指定分類', async ({ page }) => {
  await page.goto('/faq?category=purchase')
  await expect(page.locator('#faq-tab-purchase')).toHaveAttribute('aria-selected', 'true')
  const search = page.getByRole('searchbox', { name: '搜尋所有常見問題' })
  await search.fill('訂金')
  await page.getByRole('button', { name: '可以先付訂金保留個體嗎？' }).click()
  await page.getByRole('link', { name: '查看對應購買規定' }).press('Enter')
  await expect(page).toHaveURL(/\/buying-guide#reservation$/)
  await expect(page.locator('#reservation')).toContainText('50% 訂金')
  await page.goto('/faq?category=purchase')
  await expect(search).toBeEnabled()
  await page.locator('#faq-tab-gecko').click()
  await expect(page.locator('#faq-tab-gecko')).toHaveAttribute('aria-selected', 'true')
  await page.goto('/faq?category=unknown')
  await expect(page.locator('#faq-tab-gecko')).toHaveAttribute('aria-selected', 'true')
})
