import { readyScene, leaveScene } from './fixtures/hero-touch'
import { readFileSync } from 'node:fs'
import { test, expect } from './fixtures/public-test'

const packed = JSON.parse(readFileSync('components/hero-preview/packed.json', 'utf8'))

for (const { width, touch } of [
  { width: 390, touch: true },
  { width: 1024, touch: true },
  { width: 1440, touch: false }
]) {
  test.describe(`${width}px ${touch ? 'touch' : 'desktop'}`, () => {
    test.use({
      viewport: { width, height: 900 },
      isMobile: touch,
      hasTouch: touch,
      deviceScaleFactor: touch ? 3 : 1,
      reducedMotion: 'no-preference'
    })

    test('cold entry keeps the home exit available and reveals 3D on the first frame', async ({
      page
    }) => {
      test.setTimeout(90000)
      let resumeScripts!: () => void
      const pendingScripts = new Promise<void>((resolve) => {
        resumeScripts = resolve
      })
      await page.route('**/*', async (route) => {
        if (route.request().resourceType() === 'script') await pendingScripts
        await route.fallback()
      })
      try {
        await page.goto('/', { waitUntil: 'commit' })
        const exit = page.getByRole('link', { name: '前往首頁', exact: true })
        await expect(exit).toBeInViewport()
        await expect(exit).toHaveAttribute('href', '/home')
        expect((await exit.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        await expect(page.locator('.dive nav, .dive canvas, .dive .caption')).toHaveCount(0)
        await expect(page.locator('.scene-status[role="status"]')).toBeInViewport()
        await expect(page.locator('.dive .tools')).toHaveCount(0)
        await expect(page.locator('.dive nav')).toHaveCount(0)
      } finally {
        resumeScripts()
      }

      const canvas = page.locator('.screen.ready .film canvas')
      await expect(canvas).toBeVisible({ timeout: 60000 })
      await expect(page.locator('.dive nav button')).toHaveCount(6)
      await expect(page.locator('.scene-status[role="status"]')).toHaveCount(0)
      await expect(page.getByRole('link', { name: '前往首頁', exact: true })).toBeInViewport()
      if (touch) {
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
        await expect
          .poll(() =>
            canvas.evaluate((element: HTMLCanvasElement) =>
              Math.abs(element.width - element.clientWidth * Math.min(devicePixelRatio, 1.6))
            )
          )
          .toBeLessThanOrEqual(1)
      }
    })
  })
}

for (const { model, width, touch } of [
  { model: packed.file, width: 1440, touch: false },
  { model: packed.file, width: 390, touch: true }
]) {
  test.describe(model + width, () => {
    test.use({
      viewport: { width, height: 900 },
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: 'no-preference',
      serviceWorkers: 'block'
    })

    test('離開旅程會取消尚未完成的開場模型請求', async ({ page }) => {
      test.setTimeout(90000)
      const modelPath = `/models/${model}`
      // 保留真實 fetch 及其 signal，僅在瀏覽器網路層暫停模型。
      await page.addInitScript((path: string) => {
        const original = window.fetch
        window.fetch = function (input, init) {
          if (String(input).includes(path) && init?.signal) {
            const root = document.documentElement
            root.dataset.modelState = 'loading'
            init.signal.addEventListener('abort', () => { root.dataset.modelState = 'aborted' }, { once: true })
          }
          return original.call(window, input, init)
        }
      }, modelPath)
      let intercepted = false
      let failed = false
      let release!: () => void
      const pending = new Promise<void>((resolve) => {
        release = resolve
      })
      page.on('requestfailed', (request) => {
        if (new URL(request.url()).pathname === modelPath) failed = true
      })
      await page.route(`**${modelPath}`, async (route) => {
        intercepted = true
        await pending
        await route.abort().catch(() => {})
      })

      try {
        await page.goto('/')
        await expect.poll(() => intercepted, { timeout: 30000 }).toBe(true)
        await expect(page.locator('.scene-status')).toHaveText('正在準備 3D 品牌動畫。')
        await expect(page.locator('html')).toHaveAttribute('data-model-state', 'loading')
        expect(failed).toBe(false)
        await page.getByRole('link', { name: '前往首頁', exact: true }).click()
        await expect(page).toHaveURL(/\/home$/)
        await expect(page.locator('html')).toHaveAttribute('data-model-state', 'aborted')
        await expect.poll(() => failed).toBe(true)
        await expect(page.locator('.dive, .film canvas')).toHaveCount(0)
      } finally {
        release()
      }
    })
  })
}

for (const width of [390, 1024]) {
  test(`${width}px 觸控裝置減少動態效果時保留品牌導覽，且不載入 Three.js`, async ({
    browser,
    baseURL
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 900 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block'
    })
    try {
      const page = await context.newPage()
      const vendorChecks: Promise<boolean>[] = []
      const imageRequests: string[] = []
      page.on('request', (r) => {
        if (r.resourceType() === 'image') imageRequests.push(new URL(r.url()).pathname)
      })
      page.on('response', (r) => {
        const url = new URL(r.url())
        if (url.origin === new URL(baseURL!).origin && url.pathname.endsWith('.js'))
          vendorChecks.push(r.text().then((source) => source.includes('DFG_LUT')))
      })
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() => {
        const app = (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties
          .$nuxt
        return app && !app.isHydrating
      })
      await expect(page.locator('.scene-status[role="status"]')).toBeVisible()
      await expect(page.getByRole('link', { name: '前往首頁', exact: true })).toBeInViewport()
      await expect(page.locator('canvas')).toHaveCount(0)
      expect((await Promise.all(vendorChecks)).some(Boolean)).toBe(false)
      expect(imageRequests).not.toContain('/logo.png')
      const response = await page.request.get('/hero-logo.webp')
      expect(response.status()).toBe(200)
      expect(response.headers()['content-type']).toContain('image/webp')
      expect((await response.body()).length).toBeLessThan(300000)
    } finally {
      await context.close()
    }
  })
}

test('WebGL context 遺失後只保留狀態說明與首頁出口', async ({ page }) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const canvas = page.locator('.screen.ready .film canvas')
  await expect(canvas).toBeVisible({ timeout: 60000 })
  await canvas.dispatchEvent('webglcontextlost', { bubbles: false, cancelable: true })
  await expect(page.locator('.scene-status[role="status"]')).toBeVisible()
  await expect(page.locator('.dive canvas, .dive nav, .dive .caption')).toHaveCount(0)
  await page.getByRole('link', { name: '前往首頁', exact: true }).click()
  await expect(page).toHaveURL(/\/home$/)
})

test('桌面導覽群組不因左右控制區尚未出現而移位', async ({ page, isMobile, hasTouch }) => {
  test.skip(isMobile || hasTouch, '桌面導覽規則需要精確游標與 hover')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/hospital', { waitUntil: 'domcontentloaded' })
  test.skip(
    !(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)),
    '目前的瀏覽器沒有精確游標與 hover'
  )
  const nav = page.locator('.dt-nav')
  await expect(nav).toBeVisible()
  const before = await nav.boundingBox()
  expect(before).toBeTruthy()
  // Simulate the partial header produced by progressive HTML parsing.
  for (const selector of ['.nav-right', '.nav-left']) {
    const control = page.locator(selector)
    const original = await control.getAttribute('style')
    await control.evaluate((el) => ((el as HTMLElement).style.display = 'none'))
    const after = await nav.boundingBox()
    expect(Math.abs(after!.x - before!.x)).toBeLessThan(1)
    expect(Math.abs(after!.width - before!.width)).toBeLessThan(1)
    await control.evaluate((el, style) => {
      if (style === null) el.removeAttribute('style')
      else el.setAttribute('style', style)
    }, original)
  }
})

test('桌面 3D 延遲載入後仍可用鍵盤切換旅程並離頁清理', async ({ page }) => {
  // CI uses software WebGL; keep time for shader compilation and the full journey.
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /WebGLProgram|VALIDATE_STATUS|shader error/i.test(message.text())
    )
      errors.push(message.text())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.screen.ready canvas')).toBeVisible({ timeout: 60000 })
  const title = page.locator('.caption h2')
  await expect(title).toHaveText('GENCKO')
  await page.keyboard.press('End')
  await expect(title).toHaveText('SELECT')
  // A normal late pageshow must preserve the visitor's completed scroll.
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
  )
  await expect
    .poll(() =>
      page.evaluate(() => scrollY / (document.documentElement.scrollHeight - innerHeight))
    )
    .toBeGreaterThan(0.95)
  // A real bfcache restore still starts a fresh journey.
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  )
  await expect(title).toHaveText('GENCKO')
  // Explicit input also wins over the restore's short initial clamp.
  await page.keyboard.press('End')
  await expect(title).toHaveText('SELECT')
  await page.keyboard.press('Home')
  await expect(title).toHaveText('GENCKO')
  await page.keyboard.press('PageDown')
  await expect(title).toHaveText('PAIR')
  await page.screenshot({ path: 'output/hero-loading/hero-journey-keyboard.png' })
  await page.getByRole('link', { name: '前往首頁', exact: true }).click()
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.locator('.dive, .film canvas')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('桌面 3D 鍵盤切換、返回與離場清理', async ({ page }) => {
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (/WebGLProgram|VALIDATE_STATUS|shader error|hydration.*mismatch/i.test(m.text())) errors.push(m.text()) })
  await page.goto('/')
  await readyScene(page)
  for (const [key, title] of [['End','SELECT'], ['Home','GENCKO'], ['ArrowDown','PAIR'], ['PageDown','CARE'], ['PageUp','PAIR']] as const) {
    await page.keyboard.press(key)
    await expect(page.locator('.caption h2')).toHaveText(title)
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })))
    await expect(page.locator('.caption h2')).toHaveText(title)
  }
  await leaveScene(page)
  expect(errors).toEqual([])
})

test('沒有 JavaScript 仍可從品牌入口前往首頁', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto('/')
    await page.locator('.screen a.mark').click()
    await expect(page).toHaveURL(/\/home$/)
    await expect(page.locator('h1')).toBeVisible()
  } finally { await context.close() }
})
