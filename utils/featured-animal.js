export const FEATURED_ANIMAL_PRICE_TEXT = '特選個體請私訊官方報價'

export const isFeaturedAnimal = (item) =>
  item?.Status === 'ForSale' && Array.isArray(item.Tags) && item.Tags.includes('特選')

export const publicAnimalPrice = (row) =>
  row.status === 'SelfKeep' || row.status === 'Auction' ||
  isFeaturedAnimal({ Status: row.status, Tags: row.tags })
    ? null
    : row.listing_price
