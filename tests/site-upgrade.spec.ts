import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { discoverAnimals, auctionReminder } from '../utils/shop-discovery'
import { publicStudioRecords } from '../utils/public-studio-records.mjs'
import { analyticsPage, analyticsEvent } from '../utils/site-analytics'
import packed from '../components/hero-preview/packed.json'

describe('選購與提醒', () => {
  const animal = {
    ID: '1',
    Species: '豹紋守宮',
    Morph: '黑夜',
    Status: 'ForSale',
    Tags: ['新手推薦'],
    GenderType: '公',
    ListingPrice: 3500
  }
  const rule = { budget: 3500, keyword: '黑夜', beginner: true, sex: '公' }
  it('不把售出、待觀察、特選與性別未確認的個體當作符合預算的推薦', () => {
    const items = [
      animal,
      ...[
        { Status: 'Sold' },
        { Tags: ['新手推薦', '待觀察'] },
        { Tags: ['新手推薦', '特選'] },
        { GenderType: '溫度' },
        { ListingPrice: 3501 }
      ].map((x) => ({ ...animal, ...x }))
    ]
    expect(discoverAnimals(items, rule)).toEqual([animal])
    expect(discoverAnimals(items, rule, true)).toEqual([])
    expect(discoverAnimals(items, { ...rule, keyword: '橘化' })).toEqual([])
  })
  it('遵守開標與結標時間，延長後重新判定', () => {
    const now = Date.parse('2026-12-18T10:00:00Z')
    const item = {
      status: 'active',
      start_time: new Date(now).toISOString(),
      end_time: new Date(now + 1800000).toISOString()
    }
    expect(auctionReminder(item, now - 1, 100, 200)).toBe('')
    expect(auctionReminder(item, now, 0, 0)).toBe('已開標')
    expect(auctionReminder(item, now + 900000, 100, 200)).toContain('更高')
    expect(auctionReminder(item, now + 1500000, 0, 0)).toContain('結標')
    expect(auctionReminder(item, now + 1800000, 100, 200)).toBe('')
  })
  it('追蹤事件不傳遞飼養紀錄和搜尋字詞', () => {
    expect(analyticsPage('https://www.genckobreeding.com/profile-care')).toBeNull()
    expect(
      analyticsEvent('filter_apply', { keyword: 'test', surface: 'shop' })?.parameters
    ).toEqual({ surface: 'shop' })
  })
})
describe('公開紀錄', () => {
  it('排除未獲授權或未付款明細，五筆才公布中位數', () => {
    const sales = [1, 2, 3, 4, 100].map((ntd) => ({
      ntd,
      lineId: String(ntd),
      date: '2026-01-02',
      species: '豹紋守宮',
      morph: '黑夜',
      status: 'paid',
      approved: true,
      buyer: '私人'
    }))
    const report = publicStudioRecords({
      sales: [...sales, { ...sales[1], approved: false }, { ...sales[2], status: 'cancelled' }]
    })
    expect(report.trends[0]).toMatchObject({ count: 5, median: 3 })
    expect(JSON.stringify(report)).not.toContain('私人')
    expect(publicStudioRecords({ sales: sales.slice(1) }).trends).toEqual([])
    expect(() => publicStudioRecords({ sales: [...sales, ...sales] })).toThrow()
  })
  it('不產生未公開親代、外部影片或無效日期', () => {
    const row = {
      approved: true,
      id: 'A',
      sire: { approved: false, id: 'B' },
      video: 'https://example.org/file.mp4',
      filmed: '2025-02-30'
    }
    expect(publicStudioRecords({ animals: [row] }).profiles).toEqual([])
    expect(
      publicStudioRecords({ animals: [{ ...row, dam: { id: 'C', approved: true } }] }).profiles[0]
        .parents
    ).toHaveLength(1)
  })
})
it('壓縮模型完整還原原始 GLB', () => {
  const data = gunzipSync(readFileSync('public/models/' + packed.file))
  const v = new Uint16Array(data.buffer, data.byteOffset + packed.offset, packed.vertices)
  const f = new Uint32Array(
    data.buffer,
    data.byteOffset + packed.offset + v.length * 2,
    packed.indices
  )
  for (let i = 4; i < v.length; i++) v[i] = v[i]! + v[i - 4]!
  for (let i = 1; i < f.length; i++) f[i] = f[i]! + f[i - 1]!
  expect(data.equals(readFileSync('public/models/gecko-tripo.glb'))).toBe(true)
})
