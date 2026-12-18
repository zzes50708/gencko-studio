import { createShopFilters, filterShopItems } from './shop-catalog.js'

export function discoverAnimals(items, rule, hidden = false) {
  if (
    rule.budget !== '' &&
    (hidden || !Number.isSafeInteger(Number(rule.budget)) || Number(rule.budget) <= 0)
  )
    return []
  const filters = {
    ...createShopFilters(),
    beginner: rule.beginner === true,
    maxP: rule.budget,
    sexM: !rule.sex || rule.sex === '公',
    sexF: !rule.sex || rule.sex === '母',
    sexU: !rule.sex
  }
  return filterShopItems(
    items.filter((x) => x.Status === 'ForSale'),
    {
      species: rule.species || ['豹紋守宮', '肥尾守宮'],
      filters,
      keyword: rule.keyword || '',
      sort: 'price_asc'
    }
  ).sort((a, b) => Number(b.IsHot) - Number(a.IsHot))
}

export function ruleLabel(rule) {
  return [
    rule.species || '兩種守宮',
    rule.sex,
    rule.keyword,
    rule.beginner && '新手推薦',
    rule.budget && 'NT$ ' + Number(rule.budget).toLocaleString('zh-TW') + ' 內'
  ]
    .filter(Boolean)
    .join(' · ')
}

export function auctionReminder(item, now, confirmed, highest) {
  if (item?.status !== 'active' || !Number.isFinite(now)) return ''
  const end = Date.parse(item.end_time)
  const start = item.start_time ? Date.parse(item.start_time) : 0
  if (!(now >= start && now < end)) return ''
  const messages = []
  if (start && now - start < 600000) messages.push('已開標')
  if (end - now <= 600000) messages.push('距結標 10 分鐘內')
  if (confirmed > 0 && highest > confirmed) messages.push('已有更高出價')
  return messages.join(' · ')
}
