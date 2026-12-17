import { expect, test } from '@playwright/test'
test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } })
test.setTimeout(60_000)

test('the dive is reversible and every chapter offers an exit', async ({ page, hasTouch }) => {
  await page.goto('/hero-lab-preview')
  await expect(page.locator('.ready canvas')).toBeVisible({ timeout: 25000 })
  const stages = page.getByRole('navigation', { name: '場景' })
  if (hasTouch) {
    await stages.getByRole('button', { name: 'PAIR' }).tap()
  } else {
    await page.mouse.wheel(0, await page.evaluate(() => innerHeight))
  }
  await expect(page.getByRole('heading', { name: 'PAIR' })).toBeVisible()
  for (const [name, url] of [
    ['CARE', '/hospital'],
    ['MORPH', '/genes'],
    ['LINEAGE', '/breeders'],
    ['SELECT', '/shop'],
    ['PAIR', '/calculator'],
    ['GENCKO', '/home']
  ] as const) {
    await stages.getByRole('button', { name }).click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await expect(page.locator('.caption a')).toHaveAttribute('href', url)
  }
})
test('index opens in one action, restores focus, and routes away from WebGL', async ({ page }) => {
  await page.goto('/hero-lab-preview')
  await expect(page.locator('.ready canvas')).toBeVisible({ timeout: 25000 })
  const trigger = page.getByRole('button', { name: 'INDEX' })
  await trigger.click()
  const index = page.getByRole('dialog')
  await expect(index.getByRole('link')).toHaveCount(9)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await index.getByRole('link', { name: /基因圖鑑/ }).click()
  await expect(page).toHaveURL(/\/genes$/)
  await expect(page.locator('.film canvas')).toHaveCount(0)
})
test('the preview home exit works without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto('/hero-lab-preview')
    await expect(page.getByRole('status')).toHaveText('3D 品牌動畫需要 JavaScript 與 WebGL 2。')
    await page.getByRole('link', { name: '前往首頁' }).click()
    await expect(page).toHaveURL(/\/home$/)
  } finally {
    await context.close()
  }
})

test('reduced motion keeps the preview exit usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/hero-lab-preview')
  await expect(page.getByRole('status')).toHaveText('目前無法播放 3D 品牌動畫。')
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.getByRole('link', { name: '前往首頁' }).click()
  await expect(page).toHaveURL(/\/home$/)
})

test('a failed gecko model request keeps the preview exit usable', async ({ page }) => {
  await page.route('**/models/gecko-tripo*.glb', (request) => request.abort())
  await page.goto('/hero-lab-preview')
  await expect(page.getByRole('status')).toHaveText('目前無法播放 3D 品牌動畫。', {
    timeout: 20_000
  })
  await expect(page.getByRole('link', { name: '前往首頁' })).toHaveAttribute('href', '/home')
})

test('a model that times out keeps the preview exit usable', async ({ page }) => {
  await page.clock.install()
  let finishRequest!: () => void
  const waiting = new Promise<void>((resolve) => {
    finishRequest = resolve
  })
  await page.route('**/models/gecko-tripo*.glb', async (request) => {
    await waiting
    await request.abort().catch(() => {})
  })
  try {
    await page.goto('/hero-lab-preview')
    await expect(page.getByRole('status')).toHaveText('正在準備 3D 品牌動畫。')
    await page.clock.fastForward(15_001)
    await expect(page.getByRole('status')).toHaveText('目前無法播放 3D 品牌動畫。')
    await expect(page.getByRole('link', { name: '前往首頁' })).toHaveAttribute('href', '/home')
  } finally {
    finishRequest()
  }
})

test('a missing WebGL 2 context shows the fallback', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, type: string, ...options: unknown[]) {
        return type === 'webgl2' ? null : Reflect.apply(getContext, this, [type, ...options])
      }
    })
  })
  await page.goto('/hero-lab-preview')
  await expect(page.getByRole('status')).toHaveText('目前無法播放 3D 品牌動畫。')
  await expect(page.getByRole('link', { name: '前往首頁' })).toHaveAttribute('href', '/home')
})

test('losing WebGL during playback restores the fallback', async ({ page }) => {
  await page.goto('/hero-lab-preview')
  await expect(page.locator('.ready canvas')).toBeVisible({ timeout: 20_000 })
  const lost = await page.locator('.ready canvas').evaluate((element) => {
    const extension = (element as HTMLCanvasElement)
      .getContext('webgl2')
      ?.getExtension('WEBGL_lose_context')
    extension?.loseContext()
    return Boolean(extension)
  })
  expect(lost).toBe(true)
  await expect(page.getByRole('status')).toHaveText('目前無法播放 3D 品牌動畫。')
  await expect(page.getByRole('link', { name: '前往首頁' })).toHaveAttribute('href', '/home')
})
