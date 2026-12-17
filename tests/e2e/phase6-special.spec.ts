import { expect, test } from '@playwright/test'

test.describe('Phase 6 特殊頁保護', () => {
  test('Hero Lab 手機保留 3D 與原生捲動旅程', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium-mobile', '僅驗證手機動畫')
    await page.goto('/hero-lab')

    await expect(page.locator('.hero-canvas-shell canvas')).toBeVisible({ timeout: 60000 })
    await expect(page.locator('.hero-lab-status[role="status"]')).toHaveCount(0)
    await expect.poll(() => page.locator('.hero-lab-scroll-space').evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(5000)
  })
})
