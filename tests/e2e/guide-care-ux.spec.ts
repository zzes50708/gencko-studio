import { test, expect } from './fixtures/public-test'
import { FEED_FREQ, SUPPLEMENTS } from '../../utils/care'

if (process.env.UX_BASE_URL) test.use({ baseURL: process.env.UX_BASE_URL })
for (const width of [320, 390, 768, 1440] as const) {
  test(`介紹與飼養 ${width}px 保留完整資料並可閱讀`, async ({ browser, baseURL }) => {
    // 同一案例檢查兩頁及大量欄位；保留逐項斷言期限，另給瀏覽器關閉資源的時間。
    test.setTimeout(90000)
    const c = await browser.newContext({
        baseURL,
        serviceWorkers: 'block',
        viewport: { width, height: 844 },
        hasTouch: width < 1000,
        isMobile: width < 768,
        reducedMotion: 'reduce'
      }),
      p = await c.newPage()
    const anchor = { 320: '#env', 390: '#temp', 768: '#food', 1440: '' }[width]
    await p.goto(`/care${anchor}`)
    if (anchor) await expect(p.locator(anchor).getByRole('heading').first()).toBeInViewport()
    await p.waitForTimeout(600)
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (width < 768) {
      const lists = p.locator('.care-mobile-data')
      await expect(lists.first()).toBeVisible()
      for (const r of FEED_FREQ)
        for (const value of Object.values(r)) await expect(lists.first()).toContainText(value)
      for (const r of SUPPLEMENTS)
        for (const value of Object.values(r)) await expect(lists.last()).toContainText(value)
      expect(
        await lists
          .first()
          .evaluate((e) => parseFloat(getComputedStyle(e.querySelector('dd')!).fontSize))
      ).toBeGreaterThanOrEqual(13)
    } else {
      await expect(p.getByRole('table', { name: '餵食頻率與份量' })).toBeVisible()
      await expect(p.getByRole('columnheader', { name: '頻率', exact: true })).toBeVisible()
    }
    const speciesPicker = p.getByRole('group', { name: '選擇照護物種' })
    const leopard = speciesPicker.getByRole('button', { name: '豹紋守宮' })
    const fat = speciesPicker.getByRole('button', { name: '肥尾守宮' })
    for (const button of [leopard, fat])
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await expect(leopard).toHaveAttribute('aria-pressed', 'true')
    await fat.click()
    await expect(fat).toHaveAttribute('aria-pressed', 'true')
    await expect(p.locator('#env')).toContainText('箱內空氣相對濕度約 50–60%')
    await expect(p.locator('#temp')).toContainText('夜間參考溫度尚未收錄')
    await expect(p.locator('#temp')).not.toContainText('30–32°C')
    await expect(p.locator('#food')).toContainText('每餐份量尚未收錄')
    await expect(p.locator('#food')).toContainText('豹紋與肥尾皆適用')
    await expect(p.locator('#daily')).toContainText('豹紋與肥尾皆適用')
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await leopard.click()
    await expect(p.locator('#temp')).toContainText('30–32°C')
    const trail = p.getByRole('navigation', { name: '飼養章節導覽' })
    await trail.getByRole('link', { name: /餵食營養/ }).click()
    const y = await p.locator('#food').evaluate((e) => e.getBoundingClientRect().top)
    // 章節列已依設計固定於底部；跳轉內容應進入上方閱讀區且不受章節列遮住。
    const navBox = (await trail.boundingBox())!
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y).toBeLessThan(160)
    expect(y).toBeLessThan(navBox.y)
    expect(navBox.x).toBeGreaterThanOrEqual(0)
    expect(navBox.x + navBox.width).toBeLessThanOrEqual(width)
    expect(navBox.y + navBox.height).toBeLessThanOrEqual(844)
    for (const link of await trail.getByRole('link').all())
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    const start = await p.evaluate(() => scrollY)
    await p.waitForTimeout(160)
    expect(await p.evaluate(() => scrollY)).toBe(start)
    const speciesLink = p.getByRole('link', { name: /先看物種差異/ })
    await expect(speciesLink).toHaveAttribute('href', '/start-here#guide-species')
    await expect(speciesLink).toHaveClass(/btn-app--text/)
    await speciesLink.press('Enter')
    await expect(p).toHaveURL(/\/start-here#guide-species$/)
    await expect(p.locator('#guide-species')).toBeFocused()
    await p.goto(width < 768 ? '/guide#guide-species' : '/guide')
    await expect(p).toHaveURL(/\/start-here#guide-species$/)
    await expect(p.locator('#guide-species')).toBeFocused()
    const table = p.getByRole('table', { name: '豹紋守宮與肥尾守宮差異' })
    await expect(table.getByRole('rowheader')).toHaveText([
      '環境與濕度管理',
      '餌料適應',
      '活動特性'
    ])
    if (width < 768) {
      for (const row of await table.locator('tbody tr').all()) {
        const labels = row.locator('.species-mobile-label')
        await expect(labels).toHaveText(['豹紋守宮', '肥尾守宮'])
        for (const label of await labels.all()) await expect(label).toBeVisible()
      }
      for (const a of await p.locator('#guide-species a').all())
        expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    } else
      await expect(table.getByRole('columnheader')).toHaveText(['比較項目', '豹紋守宮', '肥尾守宮'])
    const fatTail = p.getByRole('link', { name: /查看肥尾守宮個體/ })
    await expect(fatTail).toHaveAttribute('href', /\/shop\/all\?sp=/)
    expect(new URL((await fatTail.getAttribute('href'))!, p.url()).searchParams.get('sp')).toBe(
      '肥尾守宮'
    )
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await c.close()
  })
}
