import { expect, type Page } from '@playwright/test'

export async function expectTouchHeroFallback(page: Page) {
  const root = new URL(page.url()).pathname === '/'
  await expect(page.locator(root ? '.dive .scene-status[role="status"]' : '.hero-lab-status[role="status"]')).toBeInViewport()
  if (root) await expect(page.locator('.dive nav, .dive .caption, .dive .tools')).toHaveCount(0)
  const exit = page.getByRole('link', { name: '前往首頁', exact: true })
  await expect(exit).toBeVisible()
  await expect(exit).toHaveAttribute('href', '/home')
  await expect(page.locator('.hero-lab nav, .hero-lab img, .hero-lab-brand')).toHaveCount(0)
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__?.config.globalProperties
      .$nuxt
    return app && !app.isHydrating
  })
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('#hero-lab-progress')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  )
}

export async function readyScene(page: Page) {
  const canvas = page.locator('.dive .screen.ready canvas')
  await expect(canvas).toBeVisible({ timeout: 60000 })
  await expect(page.locator('.screen [role=status]')).toHaveCount(0)
  await expect(page.locator('.screen nav button')).toHaveCount(6)
  expect(await canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext('webgl2')
    return !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0
  })).toBe(true)
  return canvas
}

export async function leaveScene(page: Page) {
  const canvas = await page.locator('.screen canvas').elementHandle()
  await page.locator('.screen header a.mark').click()
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.locator('.dive, .screen canvas')).toHaveCount(0)
  await expect.poll(() => canvas!.evaluate((el: HTMLCanvasElement) =>
    !el.isConnected && (el.getContext('webgl2')?.isContextLost() ?? true)
  )).toBe(true)
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden')
}
