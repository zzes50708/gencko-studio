// 每個執行個體的第一層保護。動態參數不列入鍵值，避免逐一切換場次重置額度。
const policies = [
  ['auctions', 90],
  ['auth/line/relay', 150],
  ['auth/line/transfer', 30],
  ['auth/line/callback', 30],
  ['cron', 12],
  ['public-page-data', 180],
  ['hospital-place-search', 60],
  ['server-time', 240],
  ['telemetry', 12],
  ['_sitemap-urls', 30]
] as const

export function apiPolicy(path: string) {
  const route = path.toLowerCase().replace(/\/{2,}/g, '/').replace(/\/$/, '')
  if (!route.startsWith('/api/')) return
  const name = route.slice(5)
  return policies.find(([prefix]) => name === prefix || name.startsWith(prefix + '/')) ?? ['other', 60] as const
}

export function createApiGate(capacity = 20000) {
  const windows = new Map<string, { count: number; until: number }>()
  return (path: string, ip: string, now = Date.now()) => {
    const policy = apiPolicy(path)
    if (!policy) return 0
    const [name, limit] = policy
    const key = name + ':' + ip
    // 固定時窗依建立順序到期，避免逐次掃描整張表。
    for (const [address, window] of windows) {
      if (window.until > now) break
      windows.delete(address)
    }
    let bucket = windows.get(key)
    if (!bucket) {
      if (windows.size >= capacity) return 60
      bucket = { count: 0, until: now + 60000 }
      windows.set(key, bucket)
    }
    return ++bucket.count > limit ? Math.ceil((bucket.until - now) / 1000) : 0
  }
}
