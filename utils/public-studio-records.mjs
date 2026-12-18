// 原始成交明細僅供離線彙總，公開檔不得含買家、成本、訂單或單筆成交價。
const safeId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value)
const media = (value, type) =>
  typeof value === 'string' &&
  /^\/images\/studio\/[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(value) &&
  type.test(value)
const date = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value
export function publicStudioRecords(
  { animals = [], sales = [] },
  today = new Date().toISOString().slice(0, 10)
) {
  const profiles = []
  for (const row of animals) {
    if (row.approved !== true || !safeId(row.id)) continue
    const parents = []
    for (const [key, label] of [
      ['sire', '父本'],
      ['dam', '母本']
    ]) {
      const parent = row[key]
      if (!parent || parent.approved !== true || !safeId(parent.id) || parent.id === row.id)
        continue
      parents.push({
        label,
        id: parent.id,
        photo: media(parent.photo, /\.(webp|jpg|png)$/) ? parent.photo : null,
        genes: Array.isArray(parent.genes)
          ? parent.genes.filter((g) => typeof g === 'string' && g.length <= 60)
          : [],
        pairing: typeof parent.pairing === 'string' ? parent.pairing.slice(0, 120) : ''
      })
    }
    const video =
      media(row.video, /\.(mp4|webm)$/) && date(row.filmed) && row.filmed <= today
        ? row.video
        : null
    if (video || parents.length)
      profiles.push({ id: row.id, parents, video, filmed: video ? row.filmed : null })
  }
  const groups = new Map(),
    seen = new Set()
  for (const row of sales) {
    if (
      row.approved !== true ||
      row.status !== 'paid' ||
      !safeId(row.lineId) ||
      !date(row.date) ||
      row.date > today ||
      !Number.isSafeInteger(row.ntd) ||
      row.ntd <= 0 ||
      !row.species ||
      !row.morph
    )
      continue
    if (seen.has(row.lineId)) throw new Error('成交明細編號重複，請先核對')
    seen.add(row.lineId)
    const key = JSON.stringify([row.species, row.morph, row.date.slice(0, 7)])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row.ntd)
  }
  const trends = []
  for (const [key, values] of groups) {
    if (values.length < 5) continue
    const [species, morph, month] = JSON.parse(key)
    values.sort((a, b) => a - b)
    const mid = Math.floor(values.length / 2)
    trends.push({
      species,
      morph,
      month,
      count: values.length,
      median: values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2
    })
  }
  return { profiles, trends: trends.sort((a, b) => b.month.localeCompare(a.month)) }
}
