import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Map as VectorMap } from 'maplibre-gl'
import {
  landmarkKeys,
  landmarkLoader,
  landmarkPlace,
  nearbyPlaces,
  osmLink,
  relativePosition,
  searchLandmarks,
  type Landmark
} from '../utils/hospitalLandmarks'
import { landmarkGeometry, localModel, replacedParts } from '../utils/hospitalLandmarkModels'
const read = (key: string) =>
  JSON.parse(readFileSync('public/hospital-landmarks/' + key + '.json', 'utf8'))
const major: Landmark[] = read('major')
const taipei = { longitude: 121.5645, latitude: 25.0338 }
describe('開放地標與立體方位', () => {
  it('每一筆都能回溯到原始 OSM 物件及所在區塊', () => {
    const index = read('index')
    const ids = new Set<string>()
    let total = 0
    for (const key of index.keys) {
      const rows: Landmark[] = read(key)
      const invalid = rows.filter(([id, x, y, name, , height, levels, part]) => {
        const duplicate = ids.has(id)
        ids.add(id)
        return (
          duplicate ||
          !osmLink(id) ||
          !name.trim() ||
          name === '日日便利店' ||
          Math.floor(x * 10) + '-' + Math.floor(y * 10) !== key ||
          (part && !osmLink(part)) ||
          (height !== undefined && !(height >= 0 && height <= 600)) ||
          (levels !== undefined && !(levels >= 0 && levels <= 150))
        )
      })
      expect(invalid).toEqual([])
      total += rows.length
    }
    expect(total).toBe(Object.values<number>(index.counts).reduce((a, b) => a + b, 0))
    expect(major.every((row) => ids.has(row[0]))).toBe(true)
    expect(osmLink('https://invalid.example')).toBeUndefined()
  })
  it('臺台異體、車站名稱和大樓分件可辨識，站體不取代同名景點', () => {
    const result = searchLandmarks(major, '臺北１０１')
    expect(result[0]).toMatchObject({ id: 'w1159328965', height: 508, name: '台北101' })
    expect(searchLandmarks(major, '台中車站')[0].id).toBe('n4449245395')
    expect(searchLandmarks(major, '台中車站').some((p) => p.id === 'n3833813273')).toBe(true)
    expect(searchLandmarks(major, '高鐵台中')[0].address).toContain('高鐵')
    expect(searchLandmarks(major, '台鐵台中站')[0].address).toContain('臺鐵')
    expect(searchLandmarks(major, '中正紀念堂')[0].id).toBe('w1052759757')
    const tower = searchLandmarks(major, '高雄85大樓')[0]
    expect(tower.part).toBe('w345038767')
    expect(tower.address).toContain('最高分件')
    expect(tower.address).not.toContain('高度 50 公尺')
  })
  it('方位與距離取自真北和地理座標，邊界搜尋含相鄰區塊', () => {
    const origin = { latitude: 25, longitude: 121.5 }
    const available = new Set(['1214-249', '1214-250', '1215-249', '1215-250'])
    expect(new Set(landmarkKeys(origin, available))).toEqual(available)
    const east = relativePosition(origin, { ...origin, longitude: 121.501 })
    expect(east.label).toBe('東方約 101 公尺')
    expect(relativePosition(origin, { ...origin, latitude: 25.001 }).label).toBe('北方約 111 公尺')
    const picks = nearbyPlaces(read('1215-250'), { longitude: 121.51212, latitude: 25.06277 })
    expect(picks.some((p) => p.kind === '便利商店' && p.place.name.includes('萊爾富'))).toBe(true)
    expect(picks.every((p) => p.meters <= 2000)).toBe(true)
  })
  it('三個地標的座標、頂高和幾何會對應真實分件，切換日夜不漂移', () => {
    for (const [key, id] of [
      ['taipei', 'w1159328965'],
      ['kaohsiung', 'w34170948'],
      ['memorial', 'w1052759757']
    ] as const) {
      const place = landmarkPlace(major.find((row) => row[0] === id)!)
      const origin: [number, number] = [place.longitude, place.latitude]
      expect(localModel(...origin, 16)).toBe(key)
      expect(replacedParts(key).length).toBeGreaterThan(0)
      const day = landmarkGeometry(key, origin, false)
      const night = landmarkGeometry(key, origin, true)
      expect(day.positions).toEqual(night.positions)
      expect(day.positions.every(Number.isFinite)).toBe(true)
      expect(day.colors.length).toBe(day.positions.length)
      expect(Math.max(...day.positions.filter((_, i) => i % 3 === 2))).toBe(place.height)
    }
    expect(localModel(121.5645, 25.0338, 11)).toBeUndefined()
  })
  it('平移後延遲回應不能蓋掉新的地標或已卸載地圖', async () => {
    let done!: (v: Response) => void
    const slow = new Promise<Response>((resolve) => {
      done = resolve
    })
    const rows: Landmark[] = []
    const f = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ timestamp: '2026-12-28', keys: ['1215-250', '1203-226'] })
      )
      .mockReturnValueOnce(slow)
      .mockResolvedValueOnce(Response.json([major.find((r) => r[0] === 'w34170948')]))
    vi.stubGlobal('fetch', f)
    try {
      const setData = vi.fn()
      let center = { lng: taipei.longitude, lat: taipei.latitude }
      const map = {
        getSource: () => ({ setData }),
        getZoom: () => 16,
        getCenter: () => center
      } as unknown as VectorMap
      const loader = landmarkLoader((data) => rows.push(...data))
      const pending = loader.refresh(map)
      await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2))
      center = { lng: 120.31, lat: 22.61 }
      await loader.refresh(map)
      loader.reset()
      done(Response.json(major))
      await pending
      expect(rows.map((row) => row[0])).toEqual(['w34170948'])
      expect(setData).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
