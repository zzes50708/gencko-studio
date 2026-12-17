import { test, expect } from './fixtures/public-test'

test('複製需求只採用最後一次結果，焦點移走後不選取摘要', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/merch', { waitUntil: 'domcontentloaded' })
  const field = page.getByLabel('物種與數量')
  await field.fill('豹紋守宮')
  await expect(page.locator('#cabinet-summary')).toHaveValue(/豹紋守宮/)
  await page.evaluate(() => {
    const pending: Array<(ok: boolean) => void> = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: () => new Promise<void>((resolve, reject) => {
          pending.push(ok => ok ? resolve() : reject(Error('denied')))
        })
      }
    })
    ;(window as any).finishCopy = (index: number, ok: boolean) => pending[index](ok)
  })
  const finish = (index: number, ok: boolean) =>
    page.evaluate(([i, success]) => (window as any).finishCopy(i, success), [index, ok])
  const copy = page.getByRole('button', { name: '複製需求摘要' })
  const toast = page.locator('.toast')
  const status = page.locator('#cabinet-inquiry-status')
  await copy.click()
  await copy.click()
  await field.focus()
  await finish(1, false)
  await finish(0, true)
  await expect(field).toBeFocused()
  await expect(status).toContainText('無法自動複製')
  await expect(toast).toBeHidden()
  await copy.click()
  await field.fill('不同需求')
  await finish(2, true)
  await expect(toast).toBeHidden()
  await copy.click()
  await copy.click()
  await finish(4, true)
  await finish(3, false)
  await expect(status).toContainText('已複製')
  await expect(toast).toBeVisible()
  await expect(toast).toHaveCSS('transition-duration', '0s')
  await expect(toast.locator('path')).toHaveCSS('stroke-dashoffset', '0px')
})

for (const width of [320, 390, 1440]) {
  test('清單快速勾選與減少動態 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/start-here', { waitUntil: 'domcontentloaded' })
    const list = page.locator('.preparation-checklist')
    const choices = list.locator('label')
    const meter = list.getByRole('progressbar')
    await choices.first().click()
    await expect(meter).toHaveAttribute('aria-valuenow', '1')
    await expect(meter.locator('span')).toHaveCSS('transition-duration', '0.24s')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await choices.nth(1).click()
    await choices.first().click()
    await expect(meter).toHaveAttribute('aria-valuenow', '1')
    await expect(meter.locator('span')).toHaveCSS('transition-duration', '0s')
    await expect(list.getByRole('status')).toContainText('已備妥 1')
    expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  })
}
