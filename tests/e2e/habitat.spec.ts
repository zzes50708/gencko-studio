import { expect, test } from '@playwright/test'

const prepare = async (page: import('@playwright/test').Page) => {
  await page.goto('/care')
  await page.addStyleTag({ content: '#nuxt-devtools-container { display:none !important }' })
  await page.waitForFunction(() =>
    Boolean(
      (document.querySelector('#__nuxt') as HTMLElement & { __vue_app__?: unknown })?.__vue_app__
    )
  )
}

async function checkDefaultGradient(page: import('@playwright/test').Page) {
  await expect(page.getByRole('button', { name: '溫度梯度' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  const board = page.getByRole('group', { name: '選擇溫度區域' })
  await expect(board).toBeVisible()
  await expect(board.getByRole('button')).toHaveCount(3)
  const sign = (await board.boundingBox())!
  expect(sign.height).toBeGreaterThanOrEqual(44)
  expect(sign.width).toBeGreaterThanOrEqual(210)
  // 互動版與靜態備援都只留一塊懸浮螢幕，測溫說明下不再有重複按鈕。
  await expect(page.locator('.thermal-post, .thermal-picker, #zone-controls button')).toHaveCount(0)
  await expect(page.locator('.habitat-stage .thermal-track')).toHaveCount(1)
  await expect(page.locator('#zone-controls p')).not.toBeEmpty()
  const labels = page.locator('.zone-label:visible')
  await expect(labels).toHaveText(['26–28°C', '28–30°C', '30–32°C'])
  const frame = (await page.locator('.habitat-stage').boundingBox())!
  const bounds = await labels.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().toJSON())
  )
  for (const [i, rect] of bounds.entries()) {
    expect(rect.top).toBeGreaterThanOrEqual(frame.y)
    expect(rect.left).toBeGreaterThanOrEqual(sign.x)
    expect(rect.right).toBeLessThanOrEqual(sign.x + sign.width)
    expect(rect.bottom).toBeLessThan(frame.y + frame.height * 0.4)
    if (i) expect(rect.left).toBeGreaterThan(bounds[i - 1].right)
  }
}

test('首屏保留完整缸體，浮空溫區會隨視角轉動並且能點選', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 890 })
  await prepare(page)
  await expect(page.locator('.habitat-poster--covered')).toBeAttached()
  const stage = page.locator('.habitat-stage')
  const display = stage.getByRole('group', { name: '選擇溫度區域' })
  await page.locator('.habitat-config').getByRole('button', { name: '造景缸' }).click()
  for (const [width, height] of [
    [1920, 890],
    [1366, 768],
    [390, 844],
    [320, 667]
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect
      .poll(async () => {
        const frame = (await stage.boundingBox())!
        const dock = (await page.locator('.chapter-trail').boundingBox())!
        return frame.y >= 0 && frame.y + frame.height <= dock.y
      }, `${width}×${height} 缸體被章節列遮住`)
      .toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width
    )
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await stage.focus()
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(350)
  }
  await expect(display).toHaveClass(/is-reversed/)
  await display.getByRole('button', { name: /熱區/ }).click()
  await expect(page.locator('#zone-controls p')).toContainText('底材表面')
})

test('首屏環境模型載入、暫停爬行後休眠、離屏釋放及重新進入', async ({ page }) => {
  await page.addInitScript(() => {
    const state = window as typeof window & { habitatDraws: number }
    state.habitatDraws = 0
    for (const prototype of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      const draw = prototype.drawElements
      prototype.drawElements = function (...args: Parameters<typeof draw>) {
        state.habitatDraws += 1
        return draw.apply(this, args)
      }
    }
  })
  await prepare(page)
  await expect(page.locator('.habitat-stage')).toBeInViewport()
  await page.locator('.habitat-explorer').scrollIntoViewIfNeeded()
  await expect(page.locator('.habitat-stage canvas')).toBeVisible()
  await expect(page.locator('.habitat-loading')).toHaveCount(0)
  await expect(page.locator('.pin')).toHaveCount(0)
  await checkDefaultGradient(page)
  const toggle = page.getByRole('button', { name: '溫度梯度' })
  await toggle.click()
  await expect(page.getByRole('group', { name: '選擇溫度區域' })).toHaveCount(0)
  await expect(page.locator('.thermal-track')).toHaveCount(0)
  await toggle.click()
  await expect(page.getByRole('button', { name: '立體', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await checkDefaultGradient(page)
  await page.getByRole('button', { name: '暫停爬行' }).click()
  await page.getByLabel('標號').check()
  await expect(page.locator('.pin')).toHaveCount(6)
  await page.waitForTimeout(1700)
  const before = await page.evaluate(
    () => (window as typeof window & { habitatDraws: number }).habitatDraws
  )
  await page.waitForTimeout(700)
  const after = await page.evaluate(
    () => (window as typeof window & { habitatDraws: number }).habitatDraws
  )
  expect(after - before).toBeLessThanOrEqual(4)
  const canvas = page.locator('.habitat-stage canvas')
  const heatMarker = page.locator('.pin[data-part=heat]')
  const initialPin = (await heatMarker.boundingBox())!
  const box = await canvas.boundingBox()
  const prior = await canvas.screenshot()
  await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box!.x + box!.width * 0.65, box!.y + box!.height * 0.54, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(800)
  expect(Buffer.compare(prior, await canvas.screenshot())).not.toBe(0)
  await page.locator('.habitat-toolbar').getByRole('button', { name: '重設視角' }).click()
  await page.getByLabel('標號').check()
  await expect(page.locator('.pin')).toHaveCount(6)
  // 等重設運鏡回到初始位置，避免在兩幀之間點到舊座標。
  await expect
    .poll(async () => {
      const current = (await heatMarker.boundingBox())!
      return Math.hypot(current.x - initialPin.x, current.y - initialPin.y)
    })
    .toBeLessThan(2)
  const pin = await heatMarker.boundingBox()
  await page.mouse.click(pin!.x + pin!.width / 2, pin!.y + pin!.height / 2)
  await expect(page.locator('.habitat-description h4')).toHaveText('加熱墊')
  await page.locator('#food').scrollIntoViewIfNeeded()
  await expect(canvas).toHaveCount(0)
  await page.locator('.habitat-explorer').scrollIntoViewIfNeeded()
  await expect(canvas).toBeVisible()
  await expect(page.getByText('頁面發生錯誤', { exact: true })).toHaveCount(0)
})

for (const width of [320, 390, 768]) {
  test(`環境模型 ${width}px 支援原生觸控旋轉縮放，新手六項設備完整可操作`, async ({ browser }) => {
    test.setTimeout(60000)
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: true,
      hasTouch: true
    })
    const page = await context.newPage()
    const meshes: string[] = []
    page.on('response', (response) => {
      const path = new URL(response.url()).pathname
      if (path.startsWith('/models/care-tripo') && response.ok()) meshes.push(path)
    })
    await prepare(page)
    await page.locator('.habitat-explorer').scrollIntoViewIfNeeded()
    const canvas = page.locator('.habitat-stage canvas')
    await expect(canvas).toBeVisible({ timeout: 30000 })
    await expect(page.locator('.habitat-loading')).toHaveCount(0)
    await page.getByRole('button', { name: '暫停爬行' }).click()
    await checkDefaultGradient(page)
    expect(meshes).toEqual(['/models/care-tripo-mobile.glb'])
    await canvas.scrollIntoViewIfNeeded()
    await expect(page.locator('.habitat-toolbar')).toBeAttached()
    const bounds = (await canvas.boundingBox())!
    const x = bounds.x + bounds.width * 0.5
    const y = bounds.y + bounds.height * 0.5
    const cdp = await context.newCDPSession(page)
    const before = await canvas.screenshot()
    const scrollBefore = await page.evaluate(() => scrollY)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + step * 8, y }]
      })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    expect(Buffer.compare(before, await canvas.screenshot())).not.toBe(0)
    expect(Math.abs((await page.evaluate(() => scrollY)) - scrollBefore)).toBeLessThan(3)
    const beforePinch = await canvas.screenshot()
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { id: 1, x: x - 25, y },
        { id: 2, x: x + 25, y }
      ]
    })
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { id: 1, x: x - 25 - step * 5, y },
          { id: 2, x: x + 25 + step * 5, y }
        ]
      })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    expect(Buffer.compare(beforePinch, await canvas.screenshot())).not.toBe(0)
    const buttons = page.getByRole('group', { name: '選擇設備' }).getByRole('button')
    await expect(buttons).toHaveCount(6)
    for (const button of await buttons.all()) {
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    await expect(page.locator('.habitat-description h4')).toHaveText('溫度計')
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2))
      .toBe(true)
    await page
      .locator('.habitat-explorer')
      .screenshot({ path: `output/hero-mobile-restored/care-${width}.png` })
    await page.locator('.habitat-stage').scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY)
      )
      .toBeGreaterThan(500)
    const outsideScroll = await page.evaluate(() => scrollY)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 5, y: 700 }]
    })
    for (let y = 660; y >= 260; y -= 40) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 5, y }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(outsideScroll + 30)
    await context.close()
  })
}

test('WebGL 無法建立時仍提供可操作的環境示意', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes('webgl')) return null
      return original.call(this, type, ...args)
    } as typeof original
  })
  await prepare(page)
  await page.locator('.habitat-explorer').scrollIntoViewIfNeeded()
  await expect(page.locator('.habitat-toolbar')).toHaveCount(0)
  await expect(page.locator('.habitat-poster')).toBeVisible()
  await checkDefaultGradient(page)
  await page
    .getByRole('group', { name: '選擇設備' })
    .getByRole('button', { name: /躲避屋/ })
    .click()
  await expect(page.locator('.habitat-description h4')).toHaveText('躲避屋')
  const marker = page.locator('.habitat-selected-point')
  const back = page.locator('.habitat-parts').getByRole('button', { name: /背板/ })
  await expect(marker).toHaveText('4')
  await expect(back).toHaveCount(0)
  await page.locator('.habitat-config').getByRole('button', { name: '造景缸' }).click()
  await back.click()
  await expect(marker).toHaveText('4')
  await expect(page.locator('.habitat-description')).toContainText('灰岩背板')
  await page.locator('.habitat-config').getByRole('button', { name: '新手入門' }).click()
  await expect(marker).toHaveCount(0)
  await expect(back).toHaveCount(0)
  await expect(page.locator('.habitat-description')).not.toContainText(/背板|岩洞|沉木/)
  await expect(page.locator('.habitat-description h4')).toHaveText('飼養箱')
  await expect(page.getByText('頁面發生錯誤', { exact: true })).toHaveCount(0)
})

test('模式、箱體與底材可獨立切換，沿用同一個 WebGL 畫布', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const assets = new Set<string>()
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (/^\/models\/care-tripo(?:-mobile)?\.glb$/.test(url.pathname) && response.ok())
      assets.add(url.pathname)
  })
  page.on('console', (message) => {
    if (
      /unknown order|Couldn't load texture|THREE.WebGLProgram: Shader Error/i.test(message.text())
    )
      errors.push(message.text())
  })
  await prepare(page)
  await expect.poll(() => [...assets]).toEqual(['/models/care-tripo.glb'])

  const controls = page.locator('.habitat-config')
  const choose = async (name: string) => {
    const option = controls.getByRole('button', { name, exact: true })
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(page.locator('.dimension')).toContainText('40 × 30 × 20 cm')
  await page.getByRole('button', { name: '暫停爬行' }).click()
  await page.getByLabel('標號').check()
  await expect(page.locator('.pin')).toHaveCount(6)
  const viewport = page.locator('.habitat-stage canvas')
  const initial = await viewport.elementHandle()
  const states = new Set<string>()
  for (const size of ['40×30×20', '60×30×30']) {
    for (const mode of ['新手入門', '造景缸']) {
      await choose(mode)
      await expect(page.locator('.dimension')).toContainText(
        mode === '造景缸' ? '60 × 30 × 30' : '40 × 30 × 20'
      )
      await choose(size)
      await expect(
        controls.getByRole('button', { name: mode === '造景缸' ? '椰纖土' : '廚房紙巾' })
      ).toHaveAttribute('aria-pressed', 'true')
      for (const floor of ['廚房紙巾', '椰纖土']) {
        await choose(floor)
        await expect(page.locator('.dimension')).toContainText(mode)
        await expect(page.locator('.dimension')).toContainText(size.replaceAll('×', ' × '))
        await expect
          .poll(() =>
            page.locator('.habitat-poster').evaluate((e) => (e as HTMLImageElement).naturalWidth)
          )
          .toBeGreaterThan(0)
        const eco = mode === '造景缸'
        const small = size === '40×30×20'
        const ids = [
          'tank',
          'substrate',
          'water',
          ...(eco ? ['back'] : []),
          'hide',
          'heat',
          'thermometer'
        ]
        const expectedHide = eco
          ? small
            ? '一座岩洞'
            : '左右各有一座岩洞'
          : small
            ? '一座濕躲'
            : '軟木洞'
        const equipment = page.locator('.habitat-parts button')
        await expect(equipment).toHaveCount(ids.length)
        await expect(
          page.locator('.habitat-parts').getByRole('button', { name: /背板/ })
        ).toHaveCount(eco ? 1 : 0)
        await expect(page.locator('.pin')).toHaveText(ids.map((_, i) => String(i + 1)))
        expect(
          await page
            .locator('.pin')
            .evaluateAll((pins) => pins.map((pin) => pin.getAttribute('data-part')))
        ).toEqual(ids)
        await expect(page.locator('.habitat-description')).toContainText(expectedHide)
        await expect(page.locator('.habitat-description')).toContainText(
          !eco && small ? '左後方' : '左前方'
        )
        await expect(page.locator('#env-hides .spec')).toContainText(expectedHide)
        await expect(page.locator('#env-substrate .spec')).toHaveText(floor)
        const alt = await page.locator('.habitat-poster').getAttribute('alt')
        expect(alt).toContain(floor)
        expect(alt?.includes('背板')).toBe(eco)
        expect(await viewport.evaluate((e, initial) => e === initial, initial)).toBe(true)
        states.add((await viewport.screenshot()).toString('base64'))
      }
    }
  }
  expect(states.size).toBe(8)
  await page.getByRole('button', { name: '溫度梯度' }).click()
  await expect(page.locator('.zone-label')).toHaveText(['26–28°C', '28–30°C', '30–32°C'])
  await checkDefaultGradient(page)
  await page.getByLabel('顯示頂蓋').check()
  await checkDefaultGradient(page)
  await page.locator('.zone-label').nth(1).click()
  await expect(page.locator('.zone-label.active')).toHaveText('28–30°C')
  await expect(page.locator('#zone-controls p')).toContainText('示範溫差')
  await page.getByRole('button', { name: /熱區.*30/ }).click()
  await expect(page.locator('.zone-label.active')).toHaveText('30–32°C')
  await expect(page.locator('#zone-controls')).toContainText('底材表面')
  await page.getByRole('button', { name: '近看守宮' }).click()
  await expect(page.locator('.zone-label')).toHaveCount(0)
  await page.getByRole('button', { name: '開始爬行' }).click()
  await page.waitForTimeout(1300)
  const first = await viewport.screenshot()
  await page.waitForTimeout(700)
  expect(Buffer.compare(first, await viewport.screenshot())).not.toBe(0)
  expect(errors).toEqual([])
})
