import { test, expect } from '@playwright/test'
test.use({ reducedMotion: 'reduce' })

for (const width of [320, 390, 768, 1440]) {
  test(`${width}px 舊品牌網址直接開啟證據區且可前往證書與售後規定`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/why-gencko')
    await expect(page).toHaveURL(/\/about#studio-evidence$/)
    const evidence = page.getByRole('region', { name: '品牌證據與服務' })
    await expect(evidence).toBeInViewport()
    await expect(evidence.getByRole('heading', { level: 2 })).toHaveText([
      '購買前可查什麼',
      '哪些需向工作室確認',
      '交接後如何聯絡'
    ])
    await expect(evidence).toContainText('個體照片、基因標示與建檔紀錄')
    await expect(page.locator('.stage')).toBeAttached()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const certificate = evidence.getByRole('link', { name: '查詢個體證書' })
    expect((await certificate.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await certificate.press('Enter')
    await expect(page).toHaveURL(/\/certificates$/)
    await page.goBack()
    await expect(evidence).toBeVisible()
    await evidence.getByRole('link', { name: '查看購買與售後規定' }).click()
    await expect(page).toHaveURL(/\/buying-guide#unboxing$/)
  })
}
