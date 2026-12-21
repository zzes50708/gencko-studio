import { expect, it } from 'vitest'
import { publicAnimalPrice } from '../utils/featured-animal'
import { productSearchState } from '../utils/product-search'
import { getAnimalInquiryText } from '../utils/animal-inquiry'

it.each(['Auction', 'SelfKeep'])('%s 收到舊版回應也不保留標價', (status) => {
  for (const tags of [null, [], ['特選']]) {
    const row = { status, tags, listing_price: 98765 }
    const item = { Status: status, Tags: tags, ListingPrice: publicAnimalPrice(row) }
    expect(item.ListingPrice).toBeNull()
    expect(row.listing_price).toBe(98765)
    expect(getAnimalInquiryText(item)).not.toContain('頁面售價')
    expect(productSearchState(item, false).price).toBeUndefined()
  }
})

it.each([
  ['ForSale', [], 98765], ['ForSale', ['特選'], null],
  ['Sold', [], 98765], ['Sold', ['特選'], 98765]
])('%s %j 維持原標價與展場規則', (status, tags, expected) => {
  const price = publicAnimalPrice({ status, tags, listing_price: 98765 })
  expect(price).toBe(expected)
  const item = { Status: status, Tags: tags, ListingPrice: price }
  expect(productSearchState(item, true).price).toBeUndefined()
  expect(getAnimalInquiryText(item, { hidePrice: true })).not.toContain('頁面售價')
  expect(productSearchState(item, false).price).toBe(
    status === 'ForSale' && expected ? expected : undefined
  )
})
