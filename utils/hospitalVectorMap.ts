import { duringGesture, HOSPITAL_GESTURE, styleHospitalBuildings } from './hospitalArchitecture'
import { addLandmarkStyle } from './hospitalLandmarks'
import type { StyleSpecification, ExpressionSpecification } from 'maplibre-gl'
import { preciseMapHospitals, type MapHospital } from './hospitalMap'

export const HOSPITAL_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'
export const HOSPITAL_SOURCE = 'gencko-hospitals'
const detailOpacity: ExpressionSpecification = ['case', duringGesture, 0, 1]
export const HOSPITAL_LAYERS = [
  'gencko-cluster-rings',
  'gencko-clusters',
  'gencko-points',
  'gencko-hospital-names',
  'gencko-cluster-count'
]
/** 以本島取景，有離島院所時再向外擴展，避免窄螢幕把北部壓到控制列下。 */
export function hospitalOverviewBounds(
  hospitals: MapHospital[]
): [[number, number], [number, number]] {
  const island: [[number, number], [number, number]] = [
    [119.85, 21.82],
    [122.15, 25.42]
  ]
  const bounds = hospitalGeographicBounds(hospitals)
  if (!bounds) return island
  const [[west, south], [east, north]] = bounds
  return [
    [Math.min(island[0][0], west), Math.min(island[0][1], south)],
    [Math.max(island[1][0], east), Math.max(island[1][1], north)]
  ]
}

/** 缺少道路編號長度時，以超過盾牌上限的值略過，避免空值／字串造成型別警告。 */
function roadRefLengthFilter(value: unknown): unknown {
  if (!Array.isArray(value)) return value
  if (value[0] === 'get' && value[1] === 'ref_length')
    return ['to-number', ['coalesce', ['get', 'ref_length'], 7], 7]
  return value.map(roadRefLengthFilter)
}

/** 道路、文字與建築共用相同向量底圖，不另疊一張地圖。 */
export function hospitalVectorStyle(
  original: StyleSpecification,
  night = false
): StyleSpecification {
  const style = JSON.parse(JSON.stringify(original)) as StyleSpecification
  style.state = { ...style.state, [HOSPITAL_GESTURE]: { default: false } }
  const water = night ? '#0a1e2c' : '#92c9dc'
  const land = night ? '#222930' : '#f3efe7'
  const casing = night ? '#282d33' : '#cfc6b6'
  for (const layer of style.layers) {
    // 手勢期間只改繪製屬性，避免變更篩選或配置而讓向量圖磚重新排版。
    if (
      layer.type === 'symbol' &&
      /^(poi_r20|poi_r7|poi_r1|highway-name-path|road_one_way_arrow.*)$/.test(layer.id)
    ) {
      layer.paint = {
        ...layer.paint,
        'icon-opacity': detailOpacity,
        'icon-opacity-transition': { duration: 0 },
        'text-opacity': detailOpacity,
        'text-opacity-transition': { duration: 0 }
      }
    }
    if (layer.type === 'line' && /(_casing|_hatching|_outline)$/.test(layer.id)) {
      const opacity = layer.paint?.['line-opacity']
      // 細街的原始樣式用 zoom 控制出現時機，保持 zoom 運算式在最外層。
      if (opacity === undefined || /_(minor|street)_casing$/.test(layer.id)) {
        layer.paint = {
          ...layer.paint,
          'line-opacity':
            opacity === undefined
              ? detailOpacity
              : ['interpolate', ['linear'], ['zoom'], 12, 0, 12.5, detailOpacity],
          'line-opacity-transition': { duration: 0 }
        }
      }
    }
    if (layer.type === 'symbol' && /shield/.test(layer.id) && layer.filter)
      layer.filter = roadRefLengthFilter(layer.filter) as typeof layer.filter
    if (
      layer.type === 'symbol' &&
      layer['source-layer'] === 'poi' &&
      layer.layout?.['icon-image']
    ) {
      // 使用同一套圖示集的停車圖示與中性標記；文字與實際地點類型保持原資料。
      const originalIcon = layer.layout['icon-image']
      if (typeof originalIcon !== 'string' && !Array.isArray(originalIcon)) continue
      layer.layout['icon-image'] = [
        'coalesce',
        ['image', originalIcon],
        [
          'image',
          [
            'match',
            originalIcon,
            'motorcycle_parking',
            'parking',
            ['cycle_barrier', 'bollard'],
            'circle_stroked',
            originalIcon
          ]
        ],
        ['image', 'circle_stroked']
      ] as ExpressionSpecification
    }
    if (layer.type === 'background') layer.paint = { ...layer.paint, 'background-color': land }
    if (layer.type === 'raster' && layer.id === 'natural_earth')
      layer.paint = {
        ...layer.paint,
        'raster-saturation': -1,
        'raster-brightness-max': night ? 0.26 : 1
      }
    if (layer.type === 'fill') {
      const source = layer['source-layer']
      let color: string | undefined
      if (source === 'water') color = water
      else if (source === 'park' || source === 'landcover')
        color = /sand|ice/.test(layer.id) ? land : night ? '#1c3935' : '#b9d9ba'
      else if (source === 'landuse')
        color = /school|hospital/.test(layer.id)
          ? night
            ? '#39333a'
            : '#efdecc'
          : night
            ? '#272f38'
            : '#e7e4da'
      else if (source === 'building') color = night ? '#495867' : '#c4cbd0'
      else if (source === 'aeroway' || source === 'transportation') color = land
      if (color) layer.paint = { ...layer.paint, 'fill-color': color, 'fill-outline-color': color }
    }
    if (layer.type === 'line') {
      const source = layer['source-layer']
      // 街區層級的車輛採公尺尺寸，道路也要隨倍率等比放大，避免車子超出路面。
      const road = /^road_(minor|secondary_tertiary|trunk_primary)(_casing)?$/.exec(layer.id)
      const width = layer.paint?.['line-width']
      if (road && Array.isArray(width) && width[0] === 'interpolate' && width.at(-2) === 20) {
        const border = road[2] ? 1.6 : 0
        const meters = road[1] === 'minor' ? 5.6 : road[1] === 'secondary_tertiary' ? 7 : 8.4
        const px = meters * 0.92
        // style 已是底圖副本，保留遠景的原始插值和各級停止點。
        width.splice(
          -2,
          2,
          16,
          px + border,
          17,
          px * 2 + border,
          18,
          px * 4 + border,
          19,
          px * 8 + border,
          20,
          px * 16 + border
        )
      }
      let color: string | undefined
      if (source === 'waterway') color = water
      else if (source === 'park') color = night ? '#33534a' : '#98bda2'
      else if (source === 'boundary') color = night ? '#667584' : '#929d9c'
      else if (source === 'aeroway') color = land
      else if (source === 'transportation')
        color = /rail/.test(layer.id)
          ? night
            ? '#798492'
            : '#959c9a'
          : /casing/.test(layer.id)
            ? casing
            : /motorway|trunk|primary/.test(layer.id)
              ? night
                ? '#bd8756'
                : '#f6c483'
              : night
                ? '#536271'
                : '#ffffff'
      if (color) layer.paint = { ...layer.paint, 'line-color': color }
    }
    if (layer.type === 'symbol' && layer.layout?.['text-field'] && !/shield|arrow/.test(layer.id))
      layer.paint = {
        ...layer.paint,
        'text-color': /water/.test(layer.id)
          ? night
            ? '#9ccbdc'
            : '#326b81'
          : night
            ? '#e0e7ee'
            : '#374651',
        'text-halo-color': night ? '#19212b' : '#fffdf6',
        'text-halo-width': 1.25
      }
    if (
      layer.type === 'symbol' &&
      layer.layout?.['text-field'] &&
      /name/.test(JSON.stringify(layer.layout['text-field'])) &&
      !/shield|arrow/.test(layer.id)
    ) {
      layer.layout['text-field'] = [
        'coalesce',
        ['get', 'name:zh-Hant'],
        ['get', 'name:zh'],
        ['get', 'name:nonlatin'],
        ['get', 'name'],
        ['get', 'name:latin'],
        ['get', 'name_en']
      ]
    }
  }
  styleHospitalBuildings(style, night)
  addLandmarkStyle(style, night)
  return style
}

export function hospitalFeatures(
  hospitals: MapHospital[],
  wishlist: (string | number)[],
  selected?: string | number
) {
  const saved = new Set(wishlist.map(String))
  return {
    type: 'FeatureCollection' as const,
    features: preciseMapHospitals(hospitals).map((h) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [h.longitude!, h.latitude!] },
      properties: {
        id: String(h.id),
        name: h.name || '特寵醫院',
        saved: saved.has(String(h.id)),
        selected: String(h.id) === String(selected)
      }
    }))
  }
}

export function hospitalGeographicBounds(
  hospitals: MapHospital[]
): [[number, number], [number, number]] | null {
  const points = preciseMapHospitals(hospitals)
  if (!points.length) return null
  return [
    [Math.min(...points.map((h) => h.longitude!)), Math.min(...points.map((h) => h.latitude!))],
    [Math.max(...points.map((h) => h.longitude!)), Math.max(...points.map((h) => h.latitude!))]
  ]
}

export interface HospitalMapPlace {
  id: string
  height?: number
  part?: string
  name: string
  address: string
  longitude: number
  latitude: number
}

/** 搜尋 API 是另一個資料邊界；格式錯誤不能當成零筆或直接交給地圖。 */
export function hospitalPlaceSearchResults(response: unknown): HospitalMapPlace[] | null {
  const rows = (response as { places?: unknown } | null)?.places
  if (!Array.isArray(rows) || rows.length > 6) return null
  const places: HospitalMapPlace[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') return null
    const { id, name, address, longitude, latitude } = row
    if (
      typeof id !== 'string' ||
      !id ||
      id.length > 512 ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 120 ||
      typeof address !== 'string' ||
      address.length > 240 ||
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude) ||
      longitude < 118 ||
      longitude > 124 ||
      latitude < 20 ||
      latitude > 27
    )
      return null
    places.push({ id, name: name.trim(), address, longitude, latitude })
  }
  return places
}

/** 標籤可能偏離點位；導航必須優先使用圖徵的實際座標。 */
export function hospitalMapFeaturePlace(
  feature: {
    id?: string | number
    properties?: Record<string, unknown> | null
    geometry?: { type: string; coordinates?: unknown }
  },
  clicked: [number, number]
): HospitalMapPlace | null {
  const p = feature.properties || {}
  const name = ['name:zh-Hant', 'name:zh', 'name:nonlatin', 'name', 'name:latin', 'name_en']
    .map((key) => p[key])
    .find((value) => typeof value === 'string' && value.trim())
  if (typeof name !== 'string') return null
  const coordinate = feature.geometry?.type === 'Point' ? feature.geometry.coordinates : clicked
  if (
    !Array.isArray(coordinate) ||
    !Number.isFinite(coordinate[0]) ||
    !Number.isFinite(coordinate[1]) ||
    Math.abs(coordinate[0]) > 180 ||
    Math.abs(coordinate[1]) > 90
  )
    return null
  return {
    id: String(feature.id || ''),
    name: name.trim().slice(0, 120),
    address: '',
    longitude: coordinate[0],
    latitude: coordinate[1]
  }
}
/** 僅回傳台灣範圍內的地點摘要，不信任第三方回傳的任意連結或 HTML。 */
export function photonPlaces(response: unknown): HospitalMapPlace[] {
  if (!response || !Array.isArray((response as any).features)) return []
  const places: HospitalMapPlace[] = [],
    seen = new Set<string>()
  for (const feature of (response as any).features) {
    if (!Array.isArray(feature?.geometry?.coordinates)) continue
    const [longitude, latitude] = feature.geometry.coordinates
    const p = feature?.properties || {}
    if (
      feature?.geometry?.type !== 'Point' ||
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude) ||
      longitude < 118 ||
      longitude > 124 ||
      latitude < 20 ||
      latitude > 27 ||
      (p.countrycode && String(p.countrycode).toUpperCase() !== 'TW')
    )
      continue
    const candidate = p.name || p.street
    const name = typeof candidate === 'string' ? candidate.trim().slice(0, 120) : ''
    if (!name) continue
    const address = [
      ...new Set(
        [p.state, p.city, p.district, p.street, p.housenumber]
          .filter((v) => typeof v === 'string' || typeof v === 'number')
          .map(String)
      )
    ]
      .join(' ')
      .slice(0, 240)
    const id = `${longitude}/${latitude}/${name}`
    if (seen.has(id)) continue
    if (
      places.some(
        (place) =>
          place.name === name &&
          (!place.address || !address || place.address === address) &&
          Math.hypot(
            (place.longitude - longitude) * 111320 * Math.cos((latitude * Math.PI) / 180),
            (place.latitude - latitude) * 110540
          ) < 60
      )
    )
      continue
    seen.add(id)
    places.push({ id, name, address, longitude, latitude })
    if (places.length === 6) break
  }
  return places
}
