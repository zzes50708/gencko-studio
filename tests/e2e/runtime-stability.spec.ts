import { test, expect } from './fixtures/public-test'

test('商城 SSR 可直接閱讀且集合頁不重複嵌入完整商品資料', async ({ request }) => {
  const response = await request.get('/shop/all')
  expect(response.status()).toBe(200)
  const html = await response.text()
  expect(html).toContain('catalog-results')
  const scripts = [
    ...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)
  ]
  const collection = scripts
    .map((match) => ({ bytes: Buffer.byteLength(match[1]), data: JSON.parse(match[1]) }))
    .find((entry) => entry.data['@type'] === 'CollectionPage')
  expect(collection).toBeTruthy()
  expect(collection!.bytes).toBeLessThan(100000)
  expect(collection!.data.publisher['@id']).toContain('organization')
  for (const entry of collection!.data.mainEntity?.itemListElement || []) {
    expect(entry.url).toMatch(/^https:\/\/www\.genckobreeding\.com\/product\//)
    expect(Object.keys(entry.item)).toEqual(['@id'])
  }
})

test('公開 SSR 讀取端點拒絕任意資料表與交易名稱', async ({ request }) => {
  for (const kind of ['accounts', 'auctions', 'constructor', 'unknown']) {
    const response = await request.get(`/api/public-page-data/${kind}`)
    expect(response.status()).toBe(404)
  }
})
