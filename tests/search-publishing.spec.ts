import { describe, expect, it } from 'vitest'
import { articleSections, articleSources } from '../utils/article-search'
import { productSearchState } from '../utils/product-search'
import { buildArticleFeed } from '../utils/article-feed'
import revisions from '../data/article-summary-revisions.json'

describe('搜尋結果的售價與供應狀態', () => {
  it('只標記可直接選購的有效公開售價', () => {
    const item = { Status: 'ForSale', ListingPrice: '1800' }
    expect(productSearchState(item, false).price).toBe(1800)
    expect(productSearchState(item, true).price).toBeUndefined()
    expect(productSearchState({ ...item, Tags: ['特選'] }, false).price).toBeUndefined()
    for (const ListingPrice of ['', null, 0, -1, '請洽詢']) {
      expect(productSearchState({ ...item, ListingPrice }, false).price).toBeUndefined()
    }
  })
  it.each(['Sold', 'Reserved', 'Auction', 'SelfKeep', 'Unknown'])('%s 不將舊標價當成現售報價', Status => {
    const state = productSearchState({ Status, ListingPrice: 1800 }, false)
    expect(state.price).toBeUndefined()
    expect(state.summary).not.toContain('1800')
    expect(state.status).not.toBe('在售')
  })
})

describe('文章來源與可引用章節', () => {
  it('保留既有錨點，重複標題與有格式的標題仍可獨立定位', () => {
    const html = '<h2>餵食 <b>時間</b></h2><h3>餵食 時間</h3><h2 id="section-餵食-時間">原文</h2>'
    const result = articleSections(html)
    expect(result.sections.map(s => s.id)).toEqual(['section-餵食-時間-2','section-餵食-時間-3','section-餵食-時間'])
    expect(articleSections(result.content)).toEqual(result)
    expect(result.content).toContain('餵食 <b>時間</b>')
  })
  it('RSS 與 AI 索引使用同一校訂摘要，忽略草稿與無效日期', () => {
    const revision = revisions[0]!
    const item = { id: revision.id, title: '文章', summary: revision.from, status: 'Published', publish_date: '2026-02-31' }
    const sources = articleSources([item, { ...item, title: '內部草稿', status: 'Draft' }])
    expect(sources).toContain(revision.to)
    expect(buildArticleFeed([item])).toContain(revision.to)
    expect(sources).not.toContain('內部草稿')
    expect(sources).not.toContain('發布於')
  })
})
