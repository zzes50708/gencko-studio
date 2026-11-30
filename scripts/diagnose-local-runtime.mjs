import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { installPublicSnapshot } from './public-snapshot-routes.mjs'

const root = process.env.AUDIT_URL
if (!root || new URL(root).hostname !== '127.0.0.1') throw new Error('Local preview required')
const snapshot = JSON.parse(readFileSync(process.env.GENCKO_PUBLIC_SNAPSHOT, 'utf8')).tables
mkdirSync('output/runtime-diagnosis', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const result = { shifts: [], memory: [], errors: [] }
try {
  const context = await browser.newContext({ baseURL: root, viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  await installPublicSnapshot(context, snapshot)
  const page = await context.newPage()
  page.on('pageerror', e => result.errors.push(e.message))
  await page.addInitScript(() => {
    window.__shiftDiagnosis = []
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) if (!e.hadRecentInput && e.value > .005) {
        const nodes = [...document.querySelectorAll('.cont,.dt-nav,#main-content')]
        window.__shiftDiagnosis.push({ time: e.startTime, value: e.value,
          state: document.readyState, nodes: nodes.map(n => ({ class: n.className, id: n.id,
            text: n.textContent.slice(0,250), htmlLength: n.innerHTML.length,
            rect: n.getBoundingClientRect().toJSON(), display: getComputedStyle(n).display,
            sheetCount: document.styleSheets.length })),
          sources: (e.sources || []).map(s => ({ class: String(s.node?.className), before: s.previousRect.toJSON(), after: s.currentRect.toJSON() })) })
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
  const cdp = await context.newCDPSession(page)
  result.ssrWarmup = []
  for (const kind of ['catalog', 'collections']) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const start = Date.now()
      const response = await page.request.get(`/api/public-page-data/${kind}`)
      result.ssrWarmup.push({ kind, ms:Date.now()-start, status:response.status() })
      if (response.ok()) break
    }
  }
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline:false, latency:100, downloadThroughput:1.6*1024*1024/8, uploadThroughput:750*1024/8 })
  const response = await page.goto('/shop/all', { waitUntil:'domcontentloaded' })
  const html = await response.text()
  writeFileSync('output/runtime-diagnosis/shop-ssr.html', html)
  if (!response.ok()) throw new Error(`Shop SSR failed: ${response.status()}`)
  result.ssr = { bytes: html.length, hasSkeleton:html.includes('sk-card--catalog'), hasCatalog:html.includes('catalog-results'), nav:html.includes('探索選購') }
  await page.waitForTimeout(10000)
  result.shifts = await page.evaluate(() => window.__shiftDiagnosis)
  await cdp.send('Network.emulateNetworkConditions', { offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1 })
  result.publicReads = []
  for (const kind of ['catalog', 'collections', 'hospitals', 'articles']) {
    const attempts = []
    for (let i = 0; i < 2; i++) {
      const start = Date.now()
      const response = await page.request.get(`/api/public-page-data/${kind}`)
      const data = await response.json()
      attempts.push({ ms: Date.now() - start, status: response.status(), rows: Array.isArray(data) ? data.length : null })
    }
    result.publicReads.push({ kind, attempts })
  }
  await page.goto('/qs', { waitUntil:'networkidle' })
  const navigate = async (path) => {
    await page.evaluate(path => document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push(path), path)
    if (path === '/') await page.locator('canvas').first().waitFor({ state:'attached', timeout:30000 })
    await page.waitForTimeout(1200)
  }
  for (const path of ['/', '/qs', '/', '/qs']) await navigate(path)
  const takeSnapshot = async name => {
    const chunks = []
    const listener = ({chunk}) => chunks.push(chunk)
    cdp.on('HeapProfiler.addHeapSnapshotChunk', listener)
    await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress:false })
    cdp.off('HeapProfiler.addHeapSnapshotChunk', listener)
    writeFileSync(`output/runtime-diagnosis/${name}.heapsnapshot`, chunks.join(''))
  }
  await cdp.send('HeapProfiler.collectGarbage')
  await takeSnapshot('before')
  for (let cycle = 0; cycle < 12; cycle++) {
    for (const path of ['/', '/qs']) await navigate(path)
    await cdp.send('HeapProfiler.collectGarbage')
    const heap = await cdp.send('Runtime.getHeapUsage')
    const dom = await cdp.send('Memory.getDOMCounters')
    result.memory.push({ cycle, bytes:heap.usedSize, ...dom, canvases:await page.locator('canvas').count() })
    console.log(JSON.stringify(result.memory.at(-1)))
  }
  await takeSnapshot('after')
  const stable = result.memory.slice(-6)
  result.memoryFindings = []
  if (stable.at(-1).nodes - stable[0].nodes > 20)
    result.memoryFindings.push('DOM nodes continued accumulating after warmup')
  if (stable.at(-1).jsEventListeners - stable[0].jsEventListeners > 2)
    result.memoryFindings.push('Event listeners continued accumulating after warmup')
  if (stable.at(-1).bytes - stable[0].bytes > 1024 * 1024)
    result.memoryFindings.push('Retained JS heap grew by more than 1 MiB in the final six cycles')
  if (result.memory.some(x => x.canvases !== 0)) result.memoryFindings.push('A canvas remained after leaving the scene')
  if (result.memoryFindings.length || result.errors.length) process.exitCode = 1
  await context.close()
} finally {
  writeFileSync('output/runtime-diagnosis/results.json', JSON.stringify(result,null,2))
  await browser.close()
}
