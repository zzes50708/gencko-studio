import { readFileSync } from 'node:fs'
import lighthouse, { desktopConfig } from 'lighthouse'
import puppeteer from 'puppeteer-core'
import { getAllAssertionResults } from '@lhci/utils/src/assertions.js'
import { verifySeo } from './seo.mjs'
import { metrics, routes } from './preview.mjs'

const device = process.argv[2]
const { ci } = JSON.parse(readFileSync(new URL('./lhci-' + device + '.json', import.meta.url)))
const { preset, ...settings } = ci.collect.settings

async function measure(browser, origin, cookies, path) {
  // 每輪使用獨立的無痕環境，Cookie 只限指定主機，保留原本的冷啟動量測。
  const context = await browser.createBrowserContext()
  try {
    const page = await context.newPage()
    const session = await page.createCDPSession()
    await session.send('Network.setCookies', { cookies })
    await session.detach()
    let blocked = false
    let robotsHeader
    page.on('response', response => {
      const url = new URL(response.url())
      if (response.request().isNavigationRequest() && response.frame() === page.mainFrame() &&
          response.url() === origin + path) robotsHeader = response.headers()['x-robots-tag']
      if ((url.origin === origin && [401, 403].includes(response.status())) ||
          (url.hostname === 'vercel.com' && /^\/(login|sso)(\/|$)/.test(url.pathname))) blocked = true
    })
    const url = origin + path
    const { lhr, artifacts } = await lighthouse(url, { ...settings, logLevel: 'silent', output: 'json' },
      preset === 'desktop' ? desktopConfig : undefined, page)
    if (blocked || lhr.finalDisplayedUrl !== url ||
        lhr.mainDocumentUrl !== url) {
      process.send('blocked')
      throw new Error()
    }
    const scores = metrics.map(key => lhr.categories[key].score)
    if (lhr.runtimeError || lhr.configSettings.formFactor !== device || !scores.every(Number.isFinite)) {
      process.send('invalid')
      throw new Error()
    }
    const { score, issues } = verifySeo(lhr, artifacts, { robotsHeader })
    if (issues.length) {
      process.exitCode = 1
      process.send('seo-failed')
    }
    process.send([...scores, score ?? 0].map(value => Math.round(value * 100)))
    const categories = { ...lhr.categories, seo: { ...lhr.categories.seo, score } }
    return { ...lhr, categories }
  } finally {
    await context.close()
  }
}

process.once('message', async ({ origin, cookies }) => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  })
  try {
    for (const path of routes) {
      const results = []
      for (let i = 0; i < ci.collect.numberOfRuns; i++) {
        results.push(await measure(browser, origin, cookies, path))
      }
      // 使用 LHCI 原生的多輪彙整與警告／錯誤門檻。報告僅存於記憶體。
      const failures = getAllAssertionResults(ci.assert, results)
      if (failures.some(result => result.level === 'error')) process.exitCode = 1
    }
  } finally {
    await browser.close()
    process.disconnect()
  }
})
