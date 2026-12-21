import { readyScene, leaveScene } from './fixtures/hero-touch'
import { test, expect } from './fixtures/public-test'

test('桌面開場可用鍵盤切換卡片、關閉展覽並前往首頁', async ({ browser, baseURL }) => {
  // Software WebGL on the two-core CI runner needs time for every real key,
  // dialog interaction and route cleanup; keep all behavioral assertions.
  test.setTimeout(180000)
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'block'
  })
  try {
    const page = await context.newPage()
    const errors: string[] = []
    const laterAssets: string[] = []
    page.on('request', (request) => {
      if (/gecko-embryo\.glb|\/previews\/.*\/atlas\.mp4/.test(request.url()))
        laterAssets.push(request.url())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/')
    await readyScene(page)
    expect(laterAssets).toEqual([])
    await page.keyboard.press('Home')
    for (const title of ['PAIR','CARE','MORPH']) {
      await page.keyboard.press('PageDown')
      await expect(page.locator('.caption h2')).toHaveText(title,{timeout:15000})
    }
    await page.keyboard.press('Home')
    await expect(page.locator('.caption h2')).toHaveText('GENCKO')
    await page.keyboard.press('4')
    await expect(page.locator('.caption h2')).toHaveText('MORPH')
    const trigger = page.getByRole('button',{name:'INDEX'})
    await trigger.focus()
    await trigger.press('Enter')
    const dialog = page.getByRole('dialog',{name:'網站索引'})
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('link')).toHaveCount(9)
    await expect(dialog.getByRole('link',{name:/基因圖鑑/})).toHaveAttribute('href','/genes')
    for (const href of ['/home', '/calculator', '/hospital', '/genes', '/breeders', '/shop'])
      await expect(dialog.locator('a[href="' + href + '"]')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    await trigger.press('Enter')
    await dialog.getByRole('button',{name:/CLOSE/}).click()
    await expect(dialog).toBeHidden()
    expect(laterAssets).toEqual([])
    await leaveScene(page)
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})
