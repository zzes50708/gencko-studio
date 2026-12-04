import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { installPublicSnapshot } from './public-snapshot-routes.mjs'

const root = process.env.AUDIT_URL
if (!root || new URL(root).hostname !== '127.0.0.1') throw new Error('Local preview required')
const snapshot = process.env.GENCKO_PUBLIC_SNAPSHOT
  ? JSON.parse(readFileSync(process.env.GENCKO_PUBLIC_SNAPSHOT, 'utf8')).tables
  : null
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL === 'chrome' ? 'chrome' : undefined, args: ['--enable-unsafe-swiftshader'] })
const results = []
const label = process.env.GENCKO_RESULT_LABEL || 'hero-loading'
mkdirSync('output/hero-loading', { recursive: true })
try {
  for (const device of [{ width:390,touch:true }, { width:1024,touch:true }, { width:1440,touch:false }]) {
    const context = await browser.newContext({ baseURL:root, viewport:{width:device.width,height:900},
      hasTouch:device.touch,isMobile:device.touch,serviceWorkers:'block', reducedMotion:'no-preference' })
    await installPublicSnapshot(context,snapshot)
    const page = await context.newPage(), scripts = [], pending = [], errors = []
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',response=>{
      const url = new URL(response.url())
      if (url.origin !== root || !url.pathname.endsWith('.js')) return
      pending.push((async()=>{
        const headers = await response.allHeaders(), requestHeaders = await response.request().allHeaders()
        const source = await response.text().catch(()=> '')
        scripts.push({ path:url.pathname, encoding:headers['content-encoding']||'identity',
          acceptedEncoding:requestHeaders['accept-encoding'], three:source.includes('DFG_LUT'), decodedBytes:Buffer.byteLength(source) })
      })())
    })
    await page.addInitScript(()=>{
      window.__heroLcp = null; window.__heroCls = 0
      window.__heroFirstFrame = null
      const original = HTMLCanvasElement.prototype.getContext
      const wrapped = new WeakSet()
      HTMLCanvasElement.prototype.getContext = function (...args) {
        const context = original.apply(this, args)
        if (context && String(args[0]).startsWith('webgl') && !wrapped.has(context)) {
          wrapped.add(context)
          for (const method of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
            if (!context[method]) continue
            const draw = context[method].bind(context)
            context[method] = (...values) => {
              const result = draw(...values)
              if (this.classList.contains('hero-canvas') && window.__heroFirstFrame === null)
                window.__heroFirstFrame = performance.now()
              return result
            }
          }
        }
        return context
      }
      new PerformanceObserver(list=>{for(const e of list.getEntries()) {
        window.__heroLcp=e.startTime
        window.__heroLcpDetails={tag:e.element?.tagName,className:String(e.element?.className||''),url:e.url,size:e.size,text:e.element?.textContent?.slice(0,80)}
      }}).observe({type:'largest-contentful-paint',buffered:true})
      new PerformanceObserver(list=>{for(const e of list.getEntries()) if(!e.hadRecentInput)window.__heroCls+=e.value}).observe({type:'layout-shift',buffered:true})
    })
    const client=await context.newCDPSession(page)
    await client.send('Network.enable')
    await client.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:1.6*1024*1024/8,uploadThroughput:750*1024/8})
    await client.send('Emulation.setCPUThrottlingRate',{rate:device.touch?4:1})
    const start=Date.now()
    await page.goto('/',{waitUntil:'domcontentloaded',timeout:45000})
    await page.waitForFunction(()=>{
      const app=document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$nuxt
      return app && !app.isHydrating
    },null,{timeout:35000})
    const hydratedMs=Date.now()-start
    await page.locator('.hero-composite--ready canvas.hero-canvas').waitFor({state:'visible',timeout:60000})
    await page.waitForFunction(()=>window.__heroFirstFrame!==null,null,{timeout:60000})
    await page.waitForTimeout(2000)
    await Promise.allSettled(pending)
    const metrics=await page.evaluate(()=>({ lcpMs:window.__heroLcp,lcpElement:window.__heroLcpDetails,cls:window.__heroCls,firstFrameMs:window.__heroFirstFrame,
      canvases:document.querySelectorAll('canvas').length,
      overflow:document.documentElement.scrollWidth>innerWidth+1,
      resources:performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin)).map(r=>({path:new URL(r.name).pathname,encoded:r.encodedBodySize,decoded:r.decodedBodySize})) }))
    const result={...device,hydratedMs,sampleEndMs:Date.now()-start,...metrics,scripts,errors}
    results.push(result)
    console.log(JSON.stringify({width:device.width,touch:device.touch,lcp:metrics.lcpMs,cls:metrics.cls,
      three:scripts.filter(x=>x.three),canvases:metrics.canvases,errors}))
    await page.screenshot({path:`output/hero-loading/${label}-${device.width}.png`})
    await context.close()
  }
} finally {
  writeFileSync(`output/hero-loading/${label}.json`,JSON.stringify(results,null,2))
  await browser.close()
}
