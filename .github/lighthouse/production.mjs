import lighthouse, { desktopConfig } from 'lighthouse'
import puppeteer from 'puppeteer-core'
import { routes } from './preview.mjs'
import { verifySeo } from './seo.mjs'

// 只驗收 Release validation 已啟動的正式建置，不接受預覽網址或驗證密鑰。
const browser = await puppeteer.launch({
  channel: 'chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']
})
try {
  for (const device of ['desktop', 'mobile']) {
    for (const path of routes) {
      const context = await browser.createBrowserContext()
      try {
        const url = 'http://127.0.0.1:3001' + path
        const page = await context.newPage()
        const { lhr, artifacts } = await lighthouse(url, {
          onlyCategories: ['seo'], output: 'json', logLevel: 'silent'
        }, device === 'desktop' ? desktopConfig : undefined, page)
        if (lhr.runtimeError || lhr.mainDocumentUrl !== url || lhr.finalDisplayedUrl !== url ||
            lhr.configSettings.formFactor !== device) throw new Error()
        const { score, issues } = verifySeo(lhr, artifacts)
        console.log(device, path, 'SEO', Math.round(score * 100), ...issues)
        if (issues.length) process.exitCode = 1
      } catch {
        console.error(device, path, '正式建置 SEO 檢查未完成')
        process.exitCode = 1
      } finally {
        await context.close()
      }
    }
  }
} finally {
  await browser.close()
}
