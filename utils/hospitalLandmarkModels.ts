import parts from './hospitalLandmarkParts.json'

// 原始座標與分件對應見 public/hospital-landmarks/models.md。圖磚保留周圍裙樓和低層建築。
const groups = {
  taipei: [198637969, 615183621, 615183622, 615184269, 615183623],
  kaohsiung: [34170948, 344740871, 344740872, 344740873, 344740874, 345038766, 345038767],
  memorial: [1052759768]
} as const
export type Model = keyof typeof groups
type Point = [number, number]
type XYZ = [number, number, number]
type PartId = keyof typeof parts

export function localModel(longitude: number, latitude: number, zoom: number): Model | undefined {
  if (zoom < 14) return
  // 取景接近時才建立模型。兩個台北地標在同一個視野時優先顯示較近者。
  let nearest = 2300
  let selected: Model | undefined
  for (const key of Object.keys(groups) as Model[]) {
    const [x, y] = parts[groups[key][0]].footprint[0]
    const d = Math.hypot((longitude - x) * 100800, (latitude - y) * 111195)
    if (d < nearest) {
      nearest = d
      selected = key
    }
  }
  return selected
}

// OpenFreeMap 的 OSM way 編號以十倍加 2 編碼。僅替換確切分件，不依名稱或整區範圍遮蔽。
export const replacedParts = (model: Model) => groups[model].map((id) => id * 10 + 2)

export function landmarkGeometry(model: Model, anchor: Point, night: boolean) {
  const positions: number[] = [],
    colors: number[] = []
  const scale = (Math.PI * 6371008.8) / 180
  const east = scale * Math.cos((anchor[1] * Math.PI) / 180)
  function triangle(a: XYZ, b: XYZ, c: XYZ, colour: number, light: number) {
    positions.push(...a, ...b, ...c)
    const r = (((colour >> 16) & 255) / 255) ** 2.2 * light
    const g = (((colour >> 8) & 255) / 255) ** 2.2 * light
    const blue = ((colour & 255) / 255) ** 2.2 * light
    for (let j = 0; j < 3; j++) colors.push(r, g, blue)
  }
  for (const id of groups[model]) {
    const { footprint, height, base, roof } = parts[String(id) as PartId]
    const ring: Point[] = footprint.map(([x, y]) => [
      (x - anchor[0]) * east,
      (anchor[1] - y) * scale
    ])
    const xs = ring.map((p) => p[0]),
      ys = ring.map((p) => p[1])
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cy = (Math.min(...ys) + Math.max(...ys)) / 2
    const at = ([x, y]: Point, z: number, f: number): XYZ => [
      cx + (x - cx) * f,
      cy + (y - cy) * f,
      z
    ]
    const trim = night ? 0xe5c386 : 0xadd2c7
    function band(bottom: number, top: number, lo: number, hi: number, color: number) {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i],
          q = ring[(i + 1) % ring.length]
        const x = q[0] - p[0],
          y = q[1] - p[1]
        const shade = 0.73 + (x * 0.32 + y * 0.41) / Math.max(0.001, Math.hypot(x, y))
        const a = at(p, bottom, lo),
          b = at(q, bottom, lo),
          c = at(q, top, hi),
          d = at(p, top, hi)
        triangle(a, b, c, color, shade)
        triangle(a, c, d, color, shade)
      }
    }
    function cap(z: number, f: number, color: number) {
      for (let i = 0; i < ring.length; i++)
        triangle(at(ring[i], z, f), at(ring[(i + 1) % ring.length], z, f), [cx, cy, z], color, 1.05)
    }
    if (model === 'taipei') {
      const glass = night ? 0x317477 : 0x528e8c
      if (id === 198637969) {
        // 25 層收分基座與八組八層模組。模組高度按樓層比例插值，外擴量為示意。
        const start = (height * 25) / 89
        band(0, start, 1, 0.72, glass)
        for (let i = 0; i < 8; i++) {
          const low = start + ((height - start) * i) / 8
          const high = start + ((height - start) * (i + 1)) / 8
          band(low, high - 2, 0.76, 0.94, glass)
          band(high - 2, high, 0.94, 0.95, trim)
          band(high, high, 0.95, 0.76, 0x24494e)
        }
        cap(height, 0.95, glass)
      } else if (id === 615183622) {
        band(base, height - 2, 0.8, 1, glass)
        band(height - 2, height, 1, 1, trim)
        cap(height, 1, glass)
      } else {
        band(base, height, 1, 1, id === 615183623 ? 0xb4c4bf : trim)
        cap(height, 1, trim)
      }
    } else {
      const color =
        model === 'memorial'
          ? night
            ? 0x41689c
            : 0x275384
          : id === 34170948 || id === 344740873
            ? night
              ? 0x8a796c
              : 0xe8c9b8
            : id === 345038767
              ? 0xffffff
              : night
                ? 0x426875
                : 0x678086
      band(base, height - roof, 1, 1, color)
      if (roof) band(height - roof, height, 1, 0, color)
      else cap(height, 1, color)
    }
  }
  return { positions, colors }
}
