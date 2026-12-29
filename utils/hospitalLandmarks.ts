import type { StyleSpecification, GeoJSONSource, Map as VectorMap } from 'maplibre-gl'
import type { HospitalMapPlace } from './hospitalVectorMap'

export const landmarkSource = 'hospital-osm-landmarks'
export const landmarkLayer = 'hospital-osm-names'
export type Landmark = [
  ref: string,
  longitude: number,
  latitude: number,
  name: string,
  kind: string,
  height?: number,
  levels?: number,
  part?: string
]
export type Anchor = { longitude: number; latitude: number }
type Index = { keys: string[]; timestamp: string }

export function osmLink(id: string) {
  const m = /^([nwr])(\d+)$/.exec(id)
  if (!m) return
  const type = m[1] === 'n' ? 'node' : m[1] === 'w' ? 'way' : 'relation'
  return 'https://www.openstreetmap.org/' + type + '/' + m[2]
}
export function landmarkPlace(row: Landmark): HospitalMapPlace {
  const [id, longitude, latitude, name, kind, height, levels, part] = row
  const address = [
    kind.replace(/^TRA · /, '臺鐵 · '),
    height ? (part ? '最高分件 ' : '圖資高度 ') + height + ' 公尺' : '',
    levels ? levels + ' 層' : ''
  ]
    .filter(Boolean)
    .join(' · ')
  return { id, name, address, latitude, longitude, height, part }
}
const normalized = (s: string) =>
  s.normalize('NFKC').replaceAll('臺', '台').replace(/\s/g, '').toLowerCase()
function matchesStation(name: string, kind: string, needle: string) {
  if (!kind.endsWith('車站')) return false
  const network = normalized(kind.split(' · ')[0]).replace(/^tra$/, '台鐵')
  const station = name.replace(/(車站|站)$/, '')
  const target = needle.replace(/(火車站|車站|站)$/, '')
  return target === station || ((network + station).endsWith(target) && target.endsWith(station))
}
export function searchLandmarks(rows: Landmark[], query: string) {
  const needle = normalized(query)
  if (needle.length < 2) return []
  const results: HospitalMapPlace[] = []
  const wantsStation = needle.endsWith('站')
  // 同名景點優先顯示本體，明確搜尋「站」時優先顯示路網站點，再列出站房。
  const matches = rows.flatMap((row) => {
    const name = normalized(row[3])
    const station = matchesStation(name, row[4], needle)
    if (!station && !name.includes(needle)) return []
    const rank =
      wantsStation && station
        ? /^(臺鐵|TRA) · /.test(row[4])
          ? 0
          : 1
        : name === needle
          ? row[4].endsWith('車站')
            ? 3
            : 2
          : 4
    return [{ row, rank }]
  })
  matches.sort(
    (a, b) =>
      a.rank - b.rank || priority(a.row) - priority(b.row) || a.row[3].length - b.row[3].length
  )
  for (const { row } of matches) {
    const place = landmarkPlace(row)
    if (
      results.some(
        (p) =>
          normalized(p.name) === normalized(place.name) &&
          (!row[4].endsWith('車站') || p.address === place.address) &&
          relativePosition(p, place).meters < 100
      )
    )
      continue
    results.push(place)
    if (results.length >= 6) break
  }
  return results
}
export function landmarkZoom(place: HospitalMapPlace) {
  // 高樓要連同頂部及附近街廓一起入鏡，低樓維持街區視角。
  return place.height && place.height > 80
    ? Math.max(14, Math.min(16.8, 15.43 + Math.log2(508 / place.height)))
    : 16.8
}

// 方位固定以真北為基準，不受相機朝向影響。距離採球面大圓距離。
export function relativePosition(from: Anchor, to: Anchor) {
  const rad = Math.PI / 180
  const a = from.latitude * rad,
    b = to.latitude * rad,
    d = (to.longitude - from.longitude) * rad
  const h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(d / 2) ** 2
  const meters = Math.round(12742017.6 * Math.asin(Math.sqrt(Math.min(1, h))))
  const bearing = Math.atan2(
    Math.sin(d) * Math.cos(b),
    Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)
  )
  const direction = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][
    (8 + Math.round((bearing * 4) / Math.PI)) % 8
  ]
  return {
    meters,
    label:
      meters < 10
        ? '同一帶'
        : direction +
          '方約 ' +
          (meters >= 1000 ? (meters / 1000).toFixed(1) + ' 公里' : meters + ' 公尺')
  }
}
export function priority([, , , , kind, height]: Landmark) {
  if ((height || 0) >= 100 || kind.endsWith('車站') || kind === '機場') return 0
  if (['醫院', '轉運站', '碼頭', '景點', '運動場館', '商場'].includes(kind)) return 1
  if (['學校', '公園', '公共設施', '建築', '捷運出入口'].includes(kind)) return 2
  if (kind === '便利商店') return 3
  return 4
}
export function nearbyPlaces(rows: Landmark[], anchor: Anchor) {
  const places = rows
    .map((row) => {
      const place = landmarkPlace(row)
      return {
        place,
        kind: row[4].replace(/^TRA · /, '臺鐵 · '),
        ...relativePosition(anchor, place)
      }
    })
    .filter((p) => p.meters <= 2000)
    .sort((a, b) => a.meters - b.meters)
  // 先各取一個最近的類別，避免同一家連鎖或同一車站的出入口佔滿清單。
  const picks: typeof places = []
  for (const p of places) {
    if (picks.length === 6) break
    if (!picks.some((q) => q.kind === p.kind)) picks.push(p)
  }
  for (const p of places) {
    if (picks.length === 6) break
    if (!picks.some((q) => q.place.name === p.place.name)) picks.push(p)
  }
  return picks.sort((a, b) => a.meters - b.meters)
}
export function landmarkKeys(center: Anchor, available: Set<string>) {
  const keys: string[] = []
  // 每格 0.1 度，跨邊界時同時取鄰格，至少涵蓋中心半徑 2 公里。
  for (
    let x = Math.floor(center.longitude * 10 - 0.3);
    x <= Math.floor(center.longitude * 10 + 0.3);
    x++
  )
    for (
      let y = Math.floor(center.latitude * 10 - 0.3);
      y <= Math.floor(center.latitude * 10 + 0.3);
      y++
    ) {
      const key = x + '-' + y
      if (available.has(key)) keys.push(key)
    }
  return keys
}

export function addLandmarkStyle(style: StyleSpecification, night: boolean) {
  style.sources[landmarkSource] = {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    maxzoom: 17
  }
  style.layers.push({
    id: landmarkLayer,
    type: 'symbol',
    source: landmarkSource,
    minzoom: 12,
    filter: ['>=', ['zoom'], ['get', 'showAt']],
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['case', ['<=', ['get', 'priority'], 1], 14, 12],
      'text-anchor': 'center',
      'text-max-width': 10,
      'text-padding': 5,
      'symbol-sort-key': ['get', 'priority']
    },
    paint: {
      'text-color': [
        'match',
        ['get', 'kind'],
        ['車站', '轉運站', '捷運出入口', '機場'],
        night ? '#8ad8ff' : '#095786',
        '便利商店',
        night ? '#91edce' : '#00664b',
        night ? '#ffdfab' : '#594126'
      ],
      'text-halo-color': night ? '#121b25' : '#fffcf5',
      'text-halo-width': 2
    }
  })
}

// 每張地圖有自己的小型快取。只在鏡頭停穩後查詢，過期請求不可蓋掉新街區。
export function landmarkLoader(
  onData: (rows: Landmark[], status: 'loading' | 'ready' | 'error', date: string) => void
) {
  const cache = new Map<string, Landmark[]>()
  let keys: Set<string> | undefined,
    date = '',
    request: AbortController | undefined
  let last: Anchor | undefined, lastMap: VectorMap | undefined
  let lastBand = 0
  async function refresh(map: VectorMap) {
    const source = map.getSource(landmarkSource) as GeoJSONSource | undefined
    if (!source) return
    const { lng: longitude, lat: latitude } = map.getCenter()
    const center = { longitude, latitude }
    const band = map.getZoom() < 12 ? 0 : map.getZoom() < 15 ? 1 : 2
    if (
      lastMap === map &&
      last &&
      lastBand === band &&
      relativePosition(last, center).meters < (band === 2 ? 100 : 350)
    )
      return
    lastMap = map
    last = center
    lastBand = band
    request?.abort()
    if (!band) {
      source.setData({ type: 'FeatureCollection', features: [] })
      onData([], 'ready', date)
      return
    }
    const controller = (request = new AbortController())
    const signal = controller.signal
    onData([], 'loading', date)
    const read = async <T>(file: string) => {
      const response = await fetch('/hospital-landmarks/' + file + '.json', { signal })
      if (!response.ok) throw new Error('landmark data unavailable')
      return (await response.json()) as T
    }
    try {
      if (!keys) {
        const index = await read<Index>('index')
        if (signal.aborted) return
        keys = new Set(index.keys)
        date = index.timestamp.slice(0, 10)
      }
      const tiles = await Promise.all(
        landmarkKeys(center, keys).map(async (key) => {
          const rows = cache.get(key) ?? (await read<Landmark[]>(key))
          if (!signal.aborted) {
            cache.delete(key)
            cache.set(key, rows)
            if (cache.size > 7) cache.delete(cache.keys().next().value!)
          }
          return rows
        })
      )
      if (signal.aborted) return
      const rows = tiles
        .flat()
        .filter((r) => Math.abs(r[1] - longitude) < 0.028 && Math.abs(r[2] - latitude) < 0.026)
      // 同一地標可能同時標在基地和建物。僅合併同類別、同名、幾乎重疊的圖徵。
      const byName = new Map<string, Landmark[]>()
      for (const row of rows) {
        const key = row[4] + ':' + normalized(row[3])
        const group = byName.get(key) ?? []
        const i = group.findIndex(
          (q) => Math.abs(q[1] - row[1]) < 0.0001 && Math.abs(q[2] - row[2]) < 0.0001
        )
        if (i < 0) group.push(row)
        else if ((row[5] || 0) > (group[i][5] || 0)) group[i] = row
        byName.set(key, group)
      }
      const unique = Array.from(byName.values()).flat()
      const features = unique.flatMap((row) => {
        const rank = priority(row)
        const showAt = [12, 13, 14, 15, 16][rank]
        if (band === 1 && showAt >= 15) return []
        const [ref, x, y, name, kind] = row
        return [
          {
            type: 'Feature' as const,
            geometry: { type: 'Point' as const, coordinates: [x, y] },
            properties: {
              ref,
              name: kind.endsWith('車站') && !name.endsWith('站') ? name + '站' : name,
              kind: kind.endsWith('車站') ? '車站' : kind,
              priority: rank,
              showAt
            }
          }
        ]
      })
      source.setData({ type: 'FeatureCollection', features })
      onData(unique, 'ready', date)
    } catch {
      if (signal.aborted) return
      source.setData({ type: 'FeatureCollection', features: [] })
      onData([], 'error', date)
    }
  }
  return {
    refresh,
    reset() {
      request?.abort()
      last = undefined
      lastMap = undefined
    }
  }
}
