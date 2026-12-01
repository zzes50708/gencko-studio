import { describe, expect, it } from 'vitest'
import {
  createShopFilters,
  getPriceRangeError,
  retainSpeciesGenes,
  sanitizeCompareIds,
  filterShopItems
} from '../utils/shop-catalog'

describe('選購條件與比較資料', () => {
  it('品系清單使用完整名稱比對，不把不同組合或編號當作同品系', () => {
    const items = ['黑夜', '川白黑夜', '黑夜'].map((Morph, index) => ({
      ID: `個體-${index}`,
      Species: '豹紋守宮',
      Status: 'ForSale',
      Morph
    }))
    expect(
      filterShopItems(items, {
        species: '豹紋守宮',
        filters: { ...createShopFilters(), morph: '黑夜' }
      }).map((item) => item.ID)
    ).toEqual(['個體-0', '個體-2'])
    expect(
      filterShopItems(items, {
        species: '豹紋守宮',
        filters: createShopFilters()
      })
    ).toHaveLength(3)
  })
  it('錯誤價格區間有明確原因，不能當作零庫存', () => {
    expect(getPriceRangeError({ minP: '9000', maxP: '1000' })).toBe('最低價不可高於最高價')
    expect(getPriceRangeError({ minP: '-1', maxP: '' })).toBe('價格不可小於 0')
    expect(getPriceRangeError({ minP: '0', maxP: '0' })).toBe('')
  })
  it('有價格區間時只比對公開售價，特選不會被當成 0 元', () => {
    const base = { Species: '豹紋守宮', Status: 'ForSale' }
    const items = [
      { ...base, ID: 'priced', ListingPrice: '1200' },
      { ...base, ID: 'outside', ListingPrice: 2000 },
      { ...base, ID: 'featured', Tags: ['特選'], ListingPrice: 1200 },
      { ...base, ID: 'missing', ListingPrice: null },
      { ...base, ID: 'blank', ListingPrice: '' },
      { ...base, ID: 'zero', ListingPrice: 0 }
    ]
    const select = (prices = {}) => filterShopItems(items, {
      species: base.Species,
      filters: { ...createShopFilters(), ...prices }
    }).map((item) => item.ID)

    expect(select()).toContain('featured')
    expect(select({ maxP: '1500' })).toEqual(['priced'])
    expect(select({ minP: '0' })).toEqual(['outside', 'priced'])
    expect(select({ minP: '1200', maxP: '1200' })).toEqual(['priced'])
  })
  it('換物種只移除不適用基因，保留其他條件', () => {
    const filters = { ...createShopFilters(), minP: '2000', genes: ['土匪', '幽靈'] }
    expect(retainSpeciesGenes(filters, { 隱性: ['幽靈'] })).toEqual({ ...filters, genes: ['幽靈'] })
  })
  it('損壞或重複的本機比較資料會清理並限制三隻', () => {
    expect(sanitizeCompareIds([' A ', 'A', '', null, 'B', 'C', 'D'])).toEqual(['A', 'B', 'C'])
    expect(sanitizeCompareIds({ invalid: true })).toEqual([])
  })
  it('總數在分批顯示前計算，並保留售出置後與收藏條件', () => {
    const items = Array.from({ length: 24 }, (_, n) => ({
      ID: String(n),
      Species: '豹紋守宮',
      Status: n === 0 ? 'Sold' : 'ForSale',
      ListingPrice: 1000 + n,
      ImageURL: 'photo',
      Genes: []
    }))
    const result = filterShopItems(items, {
      species: '豹紋守宮',
      filters: { ...createShopFilters(), sold: true },
      sort: 'price_asc'
    })
    expect(result).toHaveLength(24)
    expect(result.at(-1).ID).toBe('0')
    expect(
      filterShopItems(items, { species: '豹紋守宮', filters: createShopFilters() })
    ).toHaveLength(23)
    expect(
      filterShopItems(items, {
        species: '豹紋守宮',
        filters: createShopFilters(),
        onlyFavorites: true,
        favorites: ['2']
      }).map((i) => i.ID)
    ).toEqual(['2'])
  })
})

describe('新手推薦標籤同步', () => {
  it('依後台標籤篩選，缺陷優先排除且不誤判備註', () => {
    const base = { Species: '豹紋守宮', Status: 'ForSale', ListingPrice: 1000, Genes: [] }
    const items = [
      { ...base, ID: 'ok', Tags: ['新手推薦'] },
      { ...base, ID: 'defect', Tags: ['新手推薦', '有缺陷'] },
      { ...base, ID: 'watch', Tags: ['新手推薦', '待觀察'] },
      { ...base, ID: 'note', Tags: [], Note: '不適合新手' }
    ]
    expect(
      filterShopItems(items, {
        species: '豹紋守宮',
        filters: { ...createShopFilters(), beginner: true }
      }).map((i) => i.ID)
    ).toEqual(['ok'])
  })
})

describe('確認性別與孵化溫度分組', () => {
  const kinds = ['公', '母', '公溫', '母溫', '孵化溫度', '溫控', '', 'Male', 'Female']
  const items = kinds.map((GenderType, n) => ({
    ID: String(n),
    Species: '豹紋守宮',
    Status: 'ForSale',
    GenderType
  }))
  const select = (filters) =>
    filterShopItems(items, {
      species: '豹紋守宮',
      filters: { ...createShopFilters(), ...filters }
    }).map((i) => i.GenderType)
  it('只選確認公時，不混入公溫或其他未確認個體', () =>
    expect(select({ sexF: false, sexU: false })).toEqual(['公', 'Male']))
  it('只選確認母時，不混入母溫或其他未確認個體', () =>
    expect(select({ sexM: false, sexU: false })).toEqual(['母', 'Female']))
  it('未確認組包含所有孵化溫度格式與缺值', () =>
    expect(select({ sexM: false, sexF: false })).toEqual(['公溫', '母溫', '孵化溫度', '溫控', '']))
  it('三組全不選時不顯示個體', () =>
    expect(select({ sexM: false, sexF: false, sexU: false })).toEqual([]))
})
