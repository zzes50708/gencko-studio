import { seoPrice } from './seo-head'

/** 只有可直接選購且頁面公開標價的個體，才提供搜尋與社群平台報價。 */
export function productSearchState(
  product: { Status?: string; ListingPrice?: unknown; Tags?: string[] },
  exhibition: boolean
) {
  const price = seoPrice(product.ListingPrice)
  switch (product.Status) {
    case 'ForSale': {
      const visible = !exhibition && !product.Tags?.includes('特選') ? price : undefined
      return {
        status: '在售',
        price: visible,
        summary: visible ? `售價NT$${visible}。` : '售價請向官方確認。'
      }
    }
    case 'Sold':
      return { status: '已售出', summary: '此個體已售出，照片與資料供參考。' }
    case 'Reserved':
      return { status: '已預訂', summary: '此個體已預訂。' }
    case 'Auction':
      return { status: '競標個體', summary: '此為競標個體，價格與時間請以場次頁面為準。' }
    case 'SelfKeep':
      return { status: '非賣個體', summary: '此為工作室自留個體，不開放選購。' }
    default:
      return { status: '狀態待確認', summary: '目前供應狀態請向工作室確認。' }
  }
}
