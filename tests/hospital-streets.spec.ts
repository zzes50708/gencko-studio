import { describe, expect, it } from 'vitest'
import { streetGeometry } from '../utils/hospitalStreets'
import { shopSigns } from '../utils/hospitalShopAtlas'
import { initializeFlow } from '../utils/hospitalSignals'

type Feature = Parameters<typeof streetGeometry>[0][number]
const center: [number, number] = [121.51, 25.06]
function block(x: number, height = 9): Feature {
  const west = center[0] + x * 0.00024
  const east = west + 0.00018
  const north = center[1] + 0.00024
  const south = north - 0.00011
  return {
    sourceLayer: 'building',
    properties: { render_height: height },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [west, north],
          [east, north],
          [east, south],
          [west, south],
          [west, north]
        ]
      ]
    }
  }
}
const street: Feature = {
  sourceLayer: 'transportation',
  properties: { class: 'primary' },
  geometry: {
    type: 'LineString',
    coordinates: [
      [center[0] - 0.002, center[1]],
      [center[0] + 0.002, center[1]]
    ]
  }
}
const shops: Feature[] = shopSigns.map(([subclass], i) => ({
  sourceLayer: 'poi',
  properties: { subclass, name: '測試門市' + i },
  geometry: {
    type: 'Point',
    coordinates: [center[0] + (i - 4) * 0.00024 + 0.000045, center[1] + 0.00011]
  }
}))
const build = (features: Feature[], night = false, poi = shops) =>
  streetGeometry(features, center, 400, true, night, poi)

describe('台灣街邊店面與機車格', () => {
  // 測試門面離道路中心約 10 公尺，留出路肩與騎樓的空間。
  const row = Array.from({ length: 8 }, (_, i) => {
    const house = block(i - 4, 12)
    if (house.geometry.type === 'Polygon')
      for (const p of house.geometry.coordinates[0]) p[1] -= 0.00004
    return house
  })
  it('僅顯示建築內唯一可對應的具名店家，沒有點位就不掛招牌', () => {
    expect(build([street, ...row], false, []).shops.signs).toEqual([])
    expect(build([street, ...row], false, [shops[4]]).shops.signs).toEqual([
      { style: 4, name: '測試門市4' }
    ])
    expect(
      build([street, ...row], false, [
        shops[4],
        { ...shops[4], properties: { name: '另一家店', subclass: 'bakery' } }
      ]).shops.signs
    ).toEqual([])
    expect(
      build([street, ...row], false, [{ ...shops[4], properties: { subclass: 'bakery' } }]).shops
        .signs
    ).toEqual([])
  })
  it('店家進出和靠邊機車共用人車上限，日夜重建仍在同一間店購物', () => {
    const day = build([street, ...row])
    const night = build([street, ...row], true)
    expect(day.counts.riders).toBeGreaterThan(0)
    expect(day.counts.riders).toBeLessThanOrEqual(2)
    expect(day.visits.length).toBeLessThanOrEqual(5)
    expect(day.visits.length + day.walkers.length).toBe(day.counts.walkers)
    expect(day.vehicles.length).toBe(day.counts.cars)
    expect(day.vehicles.length).toBeLessThanOrEqual(34)
    expect(day.visits).toEqual(night.visits)
    const ride = day.visits[0].ride!
    ride.elapsed = ride.returnAt / 2
    const flow = initializeFlow(night.vehicles, 12, night.walkers, day.visits, night.visits)
    const resumed = night.visits[0].ride!
    expect(resumed.elapsed).toBeCloseTo(ride.elapsed)
    expect(flow[resumed.carIndex].velocity).toBe(0)
    expect(flow[resumed.carIndex].distance).toBe(resumed.distance)
  })
  it('相鄰店面共用圖集，轉換日夜只換光色與貼圖，店面和停車位置不變', () => {
    const day = build([street, ...row])
    const night = build([street, ...row], true)
    expect(day.counts.arcades).toBeGreaterThan(0)
    expect(day.counts.blades).toBeGreaterThan(0)
    expect(day.shops.styles).toContain(0)
    expect(new Set(day.shops.styles).size).toBeGreaterThanOrEqual(3)
    expect(day.shops.styles.every((s) => s >= 0 && s < shopSigns.length)).toBe(true)
    expect(day.shops.uvs.every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(day.shops.positions.length / 3).toBe(day.shops.uvs.length / 2)
    expect(day.shops.positions.every(Number.isFinite)).toBe(true)
    expect(day.shops).toEqual(night.shops)
    expect(day.parked).toEqual(night.parked)
    expect(day.counts.shops).toBeLessThanOrEqual(22)
    expect(day.counts.parked).toBeLessThanOrEqual(16)
    expect(day.counts.walkers + day.counts.passengers).toBeLessThanOrEqual(20)
    expect(day.motion.length / 2).toBe(day.positions.length / 3)
    expect(day.colors.length / 4).toBe(day.positions.length / 3)
  })
  it('不在建築背面、架空層或沒有道路的地方開店', () => {
    const elevated = block(0, 14)
    elevated.properties.render_min_height = 4
    expect(build([street, elevated]).counts.shops).toBe(0)
    expect(build(row).counts.shops).toBe(0)
    expect(build([street]).counts.shops).toBe(0)
    const front = build([street, ...row])
    for (let i = 1; i < front.shops.positions.length; i += 3)
      expect(front.shops.positions[i]).toBeLessThan(-5)
  })
  it('單行道只在右側停放，反向後停車側隨之改變，重複圖磚不疊放', () => {
    for (const oneway of [1, -1]) {
      const road = { ...street, properties: { class: 'secondary', oneway } }
      const batch = build([road])
      expect(batch.parked.length).toBeGreaterThan(0)
      expect(batch.parked.every(([, y]) => y * oneway > 4)).toBe(true)
      expect(batch.vehicles.length).toBe(batch.counts.cars)
      expect(build([road, road]).parked).toEqual(batch.parked)
      for (const p of batch.parked)
        for (const bus of batch.busStops)
          expect(Math.hypot(p[0] - bus.origin[0], p[1] - bus.origin[1])).toBeGreaterThan(8)
    }
  })
})

describe('醫院街景細節', () => {
  it('無屋頂資料時不加蓋斜屋頂、平台或水塔', () => {
    const blocks = Array.from({ length: 8 }, (_, i) => block(i))
    expect(build([...blocks, ...blocks, block(10, 45)]).positions).toHaveLength(0)
    const flat = block(1, 45),
      hidden = block(2, 45),
      court = block(3, 45)
    flat.properties['roof:shape'] = 'flat'
    hidden.properties.hide_3d = 1
    if (court.geometry.type === 'Polygon')
      court.geometry.coordinates.push(court.geometry.coordinates[0])
    expect(build([flat, hidden, court]).positions).toHaveLength(0)
  })
  it('路旁有樹及車，切換日夜保持原位，橋梁和隧道不補放街景', () => {
    const day = build([street]),
      night = build([street], true)
    expect(day.counts.trees).toBeGreaterThan(0)
    expect(day.counts.cars).toBeGreaterThan(0)
    expect(night.counts).toEqual(day.counts)
    expect(day.colors.length * 3).toBe(day.positions.length * 4)
    expect(night.colors).not.toEqual(day.colors)
    expect(
      build(['bridge', 'tunnel'].map((brunnel) => ({ ...street, properties: { brunnel } })))
        .positions
    ).toHaveLength(0)
  })
  it('密集街區限制手機幾何數量，重疊圖磚不會疊車', () => {
    const roads = Array.from({ length: 24 }, (_, i) => ({
      ...street,
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [121.508, 25.06 + i * 0.00015],
          [121.512, 25.06 + i * 0.00015]
        ]
      }
    }))
    const batch = build(roads)
    expect(batch.counts.trees).toBeLessThanOrEqual(64)
    expect(batch.counts.cars).toBeLessThanOrEqual(34)
    expect(build([...roads, ...roads]).counts).toEqual(batch.counts)
  })
})
