import { test, expect } from '@playwright/test'
import { SITE_URL, WEBSITE_AT_ID, ORG_AT_ID } from '../../utils/site-constants'
import { FAQ_DATA, FAQ_SOURCES } from '../../utils/faq'
import { PURCHASE_RULES } from '../../utils/customer-guidance'
import { GENES_DB } from '../../utils/genes-db'

function headData(html: string) {
  const head = html.match(/<head\b[\s\S]*?<\/head>/i)?.[0] || ''
  const attrs = (text: string) =>
    Object.fromEntries(
      [...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map((match) => [match[1], match[2]])
    )
  const meta = [...head.matchAll(/<meta\b[^>]*>/gi)].map((match) => attrs(match[0]))
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((match) => attrs(match[0]))
  const ld = [
    ...head.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)
  ].map((match) => JSON.parse(match[1]))
  return { meta, links, ld }
}

for (const path of [
  '/',
  '/home',
  '/certificates',
  '/buying-guide',
  '/start-here',
  '/merch',
  '/genes',
  '/articles',
  '/shop',
  '/faq',
  '/auction'
]) {
  test(`SSR ${path} 分享與品牌標記完整、不重複`, async ({ request }) => {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    const { meta, links, ld } = headData(await response.text())
    for (const key of [
      'description',
      'og:title',
      'og:description',
      'og:url',
      'og:image',
      'twitter:title',
      'twitter:description',
      'twitter:image',
      'robots'
    ]) {
      const values = meta.filter((tag) => tag.name === key || tag.property === key)
      expect(values, `${path} ${key}`).toHaveLength(1)
      expect(values[0].content).toBeTruthy()
    }
    const canonical = links.filter((tag) => tag.rel === 'canonical')
    expect(canonical).toHaveLength(1)
    expect(meta.find((tag) => tag.property === 'og:url')?.content).toBe(canonical[0].href)
    expect(canonical[0].href).toBe(`${SITE_URL}${path}`)
    expect(ld.filter((item) => item['@type'] === 'WebSite')).toHaveLength(1)
    expect(ld.find((item) => item['@type'] === 'WebSite')['@id']).toBe(WEBSITE_AT_ID)
    expect(ld.find((item) => item['@type'] === 'Organization')['@id']).toBe(ORG_AT_ID)
  })
}

test('舊品牌頁轉至購買指南，舊案例頁回傳 404', async ({ request }) => {
  const moved = await request.get('/why-gencko', { maxRedirects: 0 })
  expect(moved.status()).toBe(301)
  expect(moved.headers().location).toBe('/buying-guide')
  const guide = await request.get('/guide', { maxRedirects: 0 })
  expect(guide.status()).toBe(301)
  expect(guide.headers().location).toBe('/start-here#guide-species')
  const stories = await request.get('/stories')
  expect(stories.status()).toBe(404)
})

test('私人頁及不存在的內容維持不索引，查詢參數不進 canonical', async ({ request }) => {
  for (const path of [
    '/profile',
    '/compare?ids=A,B',
    '/auction-management',
    '/line-login-return?status=failed',
    '/identity/S-36564'
  ]) {
    const data = headData(await (await request.get(path)).text())
    expect(data.meta.find((tag) => tag.name === 'robots')?.content).toContain('noindex')
    expect(data.links.find((tag) => tag.rel === 'canonical')?.href).not.toContain('?')
  }
  const missing = await request.get('/articles/SEO-NONEXISTENT-20261028')
  expect(missing.status()).toBe(404)
  expect(
    headData(await missing.text()).meta.find((tag) => tag.name === 'robots')?.content
  ).toContain('noindex')
})

test('真實商品標記沒有虛構運送、退貨或售價期限', async ({ request }) => {
  // 在售商品會售出或改為詢價，從本次公開清單挑選仍有標價的個體。
  const urls: { loc: string }[] = await (await request.get('/api/_sitemap-urls')).json()
  const entries = urls.filter(item => item.loc.startsWith('/product/'))
  expect(entries.length).toBeGreaterThan(0)
  let product
  for (const {loc} of entries.slice(0, 12)) {
    const response = await request.get(loc)
    expect(response.status()).toBe(200)
    const { ld } = headData(await response.text())
    product = ld.find(item => item.mainEntity?.['@type'] === 'Product')?.mainEntity
    expect(product).toBeTruthy()
    if (product.offers) break
    expect(product.description).toContain('售價請向官方確認')
  }
  expect(product?.offers).toBeTruthy()
  expect(product.offers.price).toBeGreaterThan(0)
  expect(product.offers).not.toHaveProperty('priceValidUntil')
  expect(product.offers).not.toHaveProperty('shippingDetails')
  expect(product.offers).not.toHaveProperty('hasMerchantReturnPolicy')
  expect(product.description).not.toContain('100%')
})

test('公開文章的摘要、章節與原文連結可在初始 HTML 核對', async ({ request }) => {
  const guide = await (await request.get('/llms-full.txt')).text()
  const html = await (await request.get('/articles/ART-007')).text()
  const { ld, meta } = headData(html)
  const post = ld.find(item => item.mainEntity?.['@type'] === 'BlogPosting').mainEntity
  expect(guide).toContain(`[${post.headline}](${post.url})`)
  expect(guide).toContain(post.description)
  expect(post.publisher['@id']).toBe(ORG_AT_ID)
  expect(post.author[0]['@id']).toBe(ORG_AT_ID)
  expect(meta.find(tag => tag.name === 'description')?.content).toBe(post.description)
  expect(post.hasPart.length).toBeGreaterThan(1)
  const ids = post.hasPart.map((section: any) => decodeURIComponent(new URL(section['@id']).hash.slice(1)))
  expect(new Set(ids).size).toBe(ids.length)
  for (const id of ids) expect(html).toContain(`id="${id}"`)
})

test('文章與競標不輸出未顯示的問答，基因詞條帶有來源連結', async ({ request }) => {
  for (const path of ['/articles/ART-007', '/auction']) {
    const json = headData(await (await request.get(path)).text()).ld
    expect(JSON.stringify(json)).not.toContain('FAQPage')
    if (path.startsWith('/articles/')) expect(JSON.stringify(json)).not.toContain('dateModified')
  }
  const { ld } = headData(await (await request.get('/genes/WY')).text())
  const article = ld.find((item) => item.hasPart?.['@type'] === 'Article')?.hasPart
  expect(article).toBeTruthy()
  expect(article.citation.some((url: string) => url.startsWith('https://'))).toBe(true)
})

test('AI 導覽與問答為純文字、正確品牌並與公開 FAQ 同源', async ({ request }) => {
  const response = await request.get('/llms.txt')
  expect(response.headers()['content-type']).toContain('text/plain')
  const text = await response.text()
  expect(text).toContain('Gencko Breeding Studio')
  expect(text).not.toContain('捷客')
  const full = await (await request.get('/llms-full.txt')).text()
  for (const question of FAQ_DATA) expect(full).toContain(`#### ${question.title}`)
  const html = await (await request.get('/faq')).text()
  const faq = headData(html).ld.filter(item => item['@type'] === 'FAQPage')
  expect(faq).toHaveLength(1)
  expect(faq[0].mainEntity).toHaveLength(FAQ_DATA.length)
  expect(new Set(FAQ_SOURCES.map(entry => entry.path)).size).toBe(FAQ_DATA.length)
  for (const { question, id, path } of FAQ_SOURCES) {
    const entity = faq[0].mainEntity.find((item: any) => item.url === SITE_URL + path)
    expect(entity.name).toBe(question.title)
    expect(entity.acceptedAnswer.text).toBe(question.ans.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    expect(html).toContain(`id="faq-question-${id}"`)
    expect(html).toContain(`id="faq-answer-${id}"`)
    expect(full).toContain(`[原始問答](${SITE_URL}${path})`)
  }
})

test('AI 來源連結直接展開原始問答，保留 FAQ 主網址', async ({ page, request }) => {
  for (const id of ['gecko-2', 'website-0', 'purchase-6']) {
    const source = FAQ_SOURCES.find(item => item.id === id)!
    const html = await (await request.get(source.path)).text()
    const button = html.match(new RegExp(`<button[^>]*id="faq-question-${id}"[^>]*>`))?.[0]
    expect(button).toContain('aria-expanded="true"')
    await page.goto(source.path)
    await expect(page.locator('#faq-question-' + id)).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('#faq-answer-' + id)).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', SITE_URL + '/faq')
  }
})

test('商城與購買指南有清楚的頁面歸屬，規定與公開內容一致', async ({ request }) => {
  const full = await (await request.get('/llms-full.txt')).text()
  for (const path of ['/shop', '/buying-guide']) {
    const html = await (await request.get(path)).text()
    const { ld } = headData(html)
    const page = ld.find(item => item['@id'] === SITE_URL + path)
    expect(page['@type']).toBe(path === '/shop' ? 'CollectionPage' : 'WebPage')
    expect(page.isPartOf['@id']).toBe(WEBSITE_AT_ID)
    expect(ld.find(item => item['@type'] === 'BreadcrumbList').itemListElement.at(-1).item).toBe(page.url)
    expect(html.match(/<title[^>]*>([^<]+)<\/title>/)?.[1].match(/Gencko Studio/gi)).toHaveLength(1)
    if (path !== '/buying-guide') continue
    for (const rule of PURCHASE_RULES) {
      const url = page.url + '#' + rule.id
      expect(html).toContain(`id="${rule.id}"`)
      expect(page.hasPart.find((p: any) => p['@id'] === url).text).toBe(rule.action + ' ' + rule.condition)
      expect(full).toContain(`[原始規定](${url})`)
    }
  }
})

test('搜尋與訓練爬蟲分開控制，網站地圖納入證書入口而排除私人頁', async ({ request }) => {
  let robots = await (await request.get('/robots.txt')).text()
  // 開發站預設禁止索引；以模組提供的預覽參數確認正式爬蟲規則。
  if (robots.includes('DEVELOPMENT HINTS'))
    robots = await (await request.get('/robots.txt?mockProductionEnv')).text()
  const groups = robots.split(/\n\s*\n/)
  expect(groups.find((group) => group.includes('User-agent: Claude-SearchBot'))).toContain(
    'Allow: /'
  )
  for (const agent of ['*', 'ClaudeBot', 'Google-Extended', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot']) {
    const group = groups.find(group => group.split('\n').includes(`User-agent: ${agent}`))
    expect(group).toContain('Allow: /')
    expect(group).not.toMatch(/^Disallow: \/$/m)
    expect(group).toContain('Disallow: /api/auth/')
    expect(group).toContain('Disallow: /api/cron/')
    expect(group).toContain('Disallow: /auction-management')
  }
  expect(groups.find((group) => group.includes('User-agent: GPTBot\n'))).toContain('Disallow: /')
  const urls = await (await request.get('/api/_sitemap-urls')).json()
  expect(urls.some((item: any) => item.loc === '/certificates')).toBe(true)
  expect(
    urls.some((item: any) =>
      /^\/(profile|identity|auction-management|line-login-return|compare)(?:\/|$)/.test(item.loc)
    )
  ).toBe(false)
  const xml = await (await request.get('/sitemap.xml')).text()
  expect(xml).toContain('/certificates</loc>')
  expect(xml).not.toContain('/about</loc>')
  expect(xml).toContain('/merch</loc>')
  expect(xml).toContain('/start-here</loc>')
  expect(xml).toContain('/calculator</loc>')
  expect(xml).not.toMatch(/\/(?:calc|prototypes\/[^<]+|hero-lab-preview)<\/loc>/)
  expect(xml).not.toMatch(/\/(?:why-gencko|stories|guide|merch\/[^<]+)<\/loc>/)
})

test('中文基因詞條只編碼一次，網站地圖、AI 引用與原文網址一致', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text()
  const full = await (await request.get('/llms-full.txt')).text()
  const urls = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]))
  for (const [species, groups] of Object.entries(GENES_DB)) {
    for (const name of Object.values(groups).flat()) {
      const url = SITE_URL + '/genes/' + encodeURIComponent(name)
      expect(urls.has(url), name).toBe(true)
      expect(full).toContain(`[${name}](${url})`)
      if (!['WY', '亂紋', '直線 (豹紋)', '直線(肥尾)'].includes(name)) continue
      const response = await request.get(new URL(url).pathname, { maxRedirects: 0 })
      expect(response.status()).toBe(200)
      const { links, ld } = headData(await response.text())
      expect(links.find(link => link.rel === 'canonical')?.href).toBe(url)
      const page = ld.find(item => item['@type'] === 'WebPage')
      expect(page.mainEntity['@id']).toBe(url + '#term')
      expect(page.mainEntity.inDefinedTermSet['@id']).toBe(SITE_URL + '/genes#termset')
      expect(page.hasPart.mentions.map((taxon: any) => taxon.alternateName)).toEqual([species])
      expect(page.hasPart.publisher['@id']).toBe(ORG_AT_ID)
    }
  }
})

test('站內換頁時重新推導分享標記，保留專用摘要且不殘留上一頁', async ({ page }) => {
  await page.goto('/certificates')
  await page.waitForFunction(() => !!(document.querySelector('#__nuxt') as any)?.__vue_app__)
  await page.route(/\/rest\/v1\/(?:site_public_)?articles\?/, (route) => route.fulfill({ json: [] }))
  for (const path of ['/faq', '/care', '/buying-guide']) {
    const mobileNav = page.getByRole('navigation', { name: '手機底部導覽' })
    if (await mobileNav.isVisible()) {
      const group = path === '/buying-guide' ? '選購' : '知識'
      await mobileNav.getByRole('button', { name: group, exact: true }).click()
      await page.getByRole('dialog', { name: group + '導覽選單' }).locator('a[href="' + path + '"]').click()
    } else {
      await page.locator('footer a[href="' + path + '"]').click()
    }
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${SITE_URL}${path}`
    )
    await expect(page.locator('head meta[name="twitter:title"]')).toHaveCount(1)
    await expect(page.locator('head meta[name="twitter:title"]')).toHaveAttribute(
      'content',
      (await page.locator('head meta[property="og:title"]').getAttribute('content')) || ''
    )
    await expect(page.locator('head meta[name="robots"]')).not.toHaveAttribute('content', /noindex/)
  }
})
