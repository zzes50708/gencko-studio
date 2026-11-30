import { describe, it, expect } from 'vitest'
import { selectCatalogSnapshot } from '../utils/catalog-availability'
import { catalogFallbackHtml } from '../utils/catalog-fallback'

describe('catalog failure versus an authoritative empty list', () => {
  const old = [{ ID: 'sold', Morph: '舊個體', Species: '豹紋守宮', ListingPrice: 1000 }]
  it('does not resurrect SSR products after a successful empty current read', () => {
    expect(selectCatalogSnapshot(old, false, [], true, false)).toEqual([])
  })
  it('does not describe an unavailable server read as an empty catalog', () => {
    expect(selectCatalogSnapshot([], true, [], false, false)).toBeNull()
    const html = catalogFallbackHtml([], '豹紋守宮', false)
    expect(html).toContain('目前無法確認在售數量')
    expect(html).not.toContain('沒有符合')
    expect(html).not.toContain('/product/')
  })
  it('keeps a confirmed empty category distinct from failure', () => {
    expect(catalogFallbackHtml([], '豹紋守宮')).toContain('目前沒有符合此分類')
  })
  it('prefers successful current data and permits recovery after an SSR outage', () => {
    const current = [{ ...old[0], ID: 'new' }]
    expect(selectCatalogSnapshot(old, true, current, true, false)).toBe(current)
    expect(selectCatalogSnapshot(old, false, [], false, false)).toBe(old)
    expect(selectCatalogSnapshot(old, true, old, true, true)).toBeNull()
  })
})
