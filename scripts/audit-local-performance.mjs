import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { installPublicSnapshot } from './public-snapshot-routes.mjs'

const root = process.env.AUDIT_URL
if (!root || new URL(root).hostname !== '127.0.0.1') throw new Error('Only the isolated local preview is supported')
const snapshot = process.env.GENCKO_PUBLIC_SNAPSHOT
  ? JSON.parse(readFileSync(process.env.GENCKO_PUBLIC_SNAPSHOT, 'utf8')).tables : null
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] })
const results = []
const findings = []
const startedAt = new Date().toISOString()
const allowedRoutes = ['/', '/home', '/shop/all', '/calculator', '/articles/ART-011', '/hospital']
const routes = process.env.AUDIT_ROUTES ? process.env.AUDIT_ROUTES.split(',') : allowedRoutes
if (!routes.length || routes.some((route) => !allowedRoutes.includes(route)))
  throw new Error('Only known performance audit routes are supported')
mkdirSync('output/performance-validation', { recursive: true })
writeFileSync('output/performance-validation/results.json', JSON.stringify({ status: 'running', startedAt }))
async function ready(page) {
  await page.waitForFunction(() => {
    const g = document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties
    const main = g?.$pinia?._s.get('main')
    return g?.$nuxt && !g.$nuxt.isHydrating && !main?.loading && !main?.articlesLoading
  }, null, { timeout: 35000 })
}
try {
  for (const width of [390, 1440]) for (const route of routes) {
    const context = await browser.newContext({ baseURL: root, viewport: { width, height: 900 },
      hasTouch: width < 768, isMobile: width < 768, serviceWorkers: 'block', reducedMotion: 'reduce' })
    await installPublicSnapshot(context, snapshot)
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      window.__localPerformance = { lcpMs: null, cls: 0, longTaskMs: 0, shifts: [] }
      for (const type of ['largest-contentful-paint','layout-shift','longtask']) {
        if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (type === 'largest-contentful-paint') window.__localPerformance.lcpMs = entry.startTime
            if (type === 'layout-shift' && !entry.hadRecentInput) {
              window.__localPerformance.cls += entry.value
              if (entry.value > 0.005 && window.__localPerformance.shifts.length < 20)
                window.__localPerformance.shifts.push({ value: entry.value, sources: (entry.sources || []).map((source) => ({
                  tag: source.node?.tagName, className: String(source.node?.className || ''),
                  previous: { x: source.previousRect.x, y: source.previousRect.y, width: source.previousRect.width, height: source.previousRect.height },
                  current: { x: source.currentRect.x, y: source.currentRect.y, width: source.currentRect.width, height: source.currentRect.height }
                })) })
            }
            if (type === 'longtask') window.__localPerformance.longTaskMs += entry.duration
          }
        }).observe({ type, buffered: true })
      }
    })
    const client = await context.newCDPSession(page)
    await client.send('Network.enable')
    await client.send('Network.emulateNetworkConditions', { offline: false, latency: 100,
      downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8, connectionType: 'cellular4g' })
    await client.send('Emulation.setCPUThrottlingRate', { rate: width < 768 ? 4 : 1 })
    const start = Date.now()
    try {
      await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 45000 })
      await ready(page)
      const readyMs = Date.now() - start
      await page.waitForTimeout(1000)
      const metrics = await page.evaluate(() => {
        const navigation = performance.getEntriesByType('navigation')[0]
        const resources = performance.getEntriesByType('resource').filter((entry) => entry.name.startsWith(location.origin))
        return { ...window.__localPerformance, ttfbMs: navigation.responseStart,
          scriptEncodedBytes: resources.filter((entry) => new URL(entry.name).pathname.endsWith('.js')).reduce((sum, entry) => sum + entry.encodedBodySize, 0),
          largestResources: resources.sort((a,b) => b.encodedBodySize-a.encodedBodySize).slice(0,8).map((entry) => ({
            path: new URL(entry.name).pathname, encodedBytes: entry.encodedBodySize, decodedBytes: entry.decodedBodySize
          })),
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          canvases: document.querySelectorAll('canvas').length }
      })
      if (metrics.overflow || errors.length || (route === '/' && width === 390 && metrics.canvases))
        findings.push({ route, width, metrics, errors })
      results.push({ route, width, readyMs, ...metrics, errors })
      console.log(JSON.stringify({ route, width, readyMs, ...metrics, errors: errors.length }))
    } catch (error) { findings.push({ route, width, error: error.message }) }
    await context.close()
  }
  // SPA navigation exercises component unmounting; full page reloads would conceal leaks.
  const context = await browser.newContext({ baseURL: root, viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  await installPublicSnapshot(context, snapshot)
  const page = await context.newPage()
  await page.goto('/qs')
  await ready(page)
  const client = await context.newCDPSession(page)
  const memoryErrors = []
  page.on('pageerror', (error) => memoryErrors.push(error.message))
  // Warm the desktop module once so normal module/shader caches are not counted as leaks.
  for (const route of ['/', '/qs']) {
    await page.evaluate((path) => document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push(path), route)
    await ready(page)
    if (route === '/') await page.locator('canvas').first().waitFor({ state: 'attached', timeout: 20000 })
    await page.waitForTimeout(350)
  }
  await client.send('HeapProfiler.collectGarbage')
  const before = await client.send('Runtime.getHeapUsage')
  const cycleHeapBytes = []
  for (let cycle = 0; cycle < 6; cycle++) {
    for (const route of ['/', '/qs']) {
      await page.evaluate((path) => document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push(path), route)
      await ready(page)
      if (route === '/') await page.locator('canvas').first().waitFor({ state: 'attached', timeout: 20000 })
      await page.waitForTimeout(350)
    }
    const canvasCount = await page.locator('canvas').count()
    if (canvasCount !== 0) findings.push({ cycle, error: 'Brand canvas remained after leaving the page', canvasCount })
    await client.send('HeapProfiler.collectGarbage')
    cycleHeapBytes.push((await client.send('Runtime.getHeapUsage')).usedSize)
  }
  await client.send('HeapProfiler.collectGarbage')
  const after = await client.send('Runtime.getHeapUsage')
  const memory = { cycles: 6, heapBeforeBytes: before.usedSize, heapAfterBytes: after.usedSize,
    warmed: true, cycleHeapBytes, errors: memoryErrors,
    deltaBytes: after.usedSize - before.usedSize, scope: 'Short synthetic SPA navigation; not a battery or device memory certification' }
  await context.close()
  if (memoryErrors.length) findings.push({ phase: 'spa-memory', errors: memoryErrors })
  writeFileSync('output/performance-validation/results.json', JSON.stringify({
    status: 'completed', startedAt,
    scope: 'Synthetic local Chrome, 100ms latency / 1.6Mbps, mobile CPU 4x slowdown; not field Core Web Vitals',
    dataSource: snapshot ? 'read-only-public-snapshot' : 'live-public-views', results, memory, findings
  }, null, 2))
  if (findings.length) process.exitCode = 1
} catch (error) {
  findings.push({ phase: 'runner', error: error.message })
  writeFileSync('output/performance-validation/results.json', JSON.stringify({ status: 'failed', startedAt, results, findings }, null, 2))
  process.exitCode = 1
} finally { await browser.close() }
