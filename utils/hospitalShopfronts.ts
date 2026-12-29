import { atlasSize, panels, shopSigns, type Panel, type ShopSign } from './hospitalShopAtlas'
import type { RoadSegment } from './hospitalTraffic'

type Point = RoadSegment['a']
type Vertex = [number, number, number]
export type Entrance = {
  origin: Point
  dx: number
  dy: number
  width: number
  depth: number
  arcade: boolean
  style: number
  seed: number
  ceiling: number
}
type Wall = { ring: Point[]; facadeHeight: number; seed: number; center: Point }
type Lot = {
  wall: Wall
  origin: Point
  dx: number
  dy: number
  width: number
  depth: number
  height: number
  seed: number
  range: number
}
type Scene = {
  houses: Wall[]
  streets: RoadSegment[]
  mobile: boolean
  contacts: (ShopSign & { point: Point })[]
  inside: (p: Point, ring: Point[]) => boolean
  night: boolean
  clear: (p: Point, gap: number) => boolean
  onRoad: (p: Point) => boolean
  onPavement: (p: Point) => boolean
  pavement: Point[]
  quad: (a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: number, shade?: number) => void
  strip: (bottom: Vertex[], top: Vertex[], color: number) => void
  glow: (center: Vertex, x: number, y: number, color: number, alpha: number) => void
}

// 選與道路近似平行的外牆，量出兩端至路緣的較小退縮距離。局部正 Y 一律朝街。
function frontages(houses: Wall[], streets: RoadSegment[], mobile: boolean) {
  const lots: Lot[] = []
  const limit = mobile ? 140 : 240
  for (const h of houses) {
    if (h.facadeHeight < 3 || Math.abs(h.center[0]) > limit || Math.abs(h.center[1]) > limit)
      continue
    for (let i = 0; i < h.ring.length; i++) {
      const a = h.ring[i],
        b = h.ring[(i + 1) % h.ring.length]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 4.3) continue
      const tx = (b[0] - a[0]) / len,
        ty = (b[1] - a[1]) / len
      const pieces = Math.min(12, Math.max(1, Math.round(len / 8)))
      const width = Math.min(11, len / pieces) - 0.18
      for (let k = 0; k < pieces; k++) {
        const u = ((k + 0.5) * len) / pieces
        const x = a[0] + tx * u,
          y = a[1] + ty * u
        const range = x * x + y * y
        if (range > limit * limit) continue
        let nearest = Infinity,
          side = 0,
          depth = 0
        for (const road of streets) {
          const rx = (road.b[0] - road.a[0]) / road.length,
            ry = (road.b[1] - road.a[1]) / road.length
          const align = tx * rx + ty * ry
          if (Math.abs(align) < 0.94) continue
          const along = (x - road.a[0]) * rx + (y - road.a[1]) * ry
          if (along < -1 || along > road.length + 1) continue
          const cross = (road.a[1] - y) * rx - (road.a[0] - x) * ry
          const dist = Math.abs(cross)
          if (dist >= nearest || dist > road.edge + 8) continue
          nearest = dist
          side = Math.sign(cross * align)
          const margin = dist - road.edge - (Math.abs(tx * ry - ty * rx) * width) / 2
          depth = Math.min(3.2, margin - (margin >= 2.65 ? 0.98 : 0.35))
        }
        if (!side || depth < -0.45) continue
        lots.push({
          wall: h,
          origin: [x, y],
          dx: tx * side,
          dy: ty * side,
          width,
          depth: Math.max(0.36, depth),
          height: h.facadeHeight,
          seed: (h.seed + i * 17 + k) >>> 0,
          range
        })
      }
    }
  }
  return lots.sort((a, b) => a.range - b.range)
}

export function shopfronts(scene: Scene) {
  const { houses, streets, mobile, night, clear, onRoad, onPavement, pavement, quad, strip, glow } =
    scene
  const positions: number[] = [],
    uvs: number[] = [],
    styles: number[] = []
  const centers: Point[] = []
  const reserved: Point[] = []
  const signs: ShopSign[] = []
  const used = new Set<Point>()
  const passages: [Point, Point][] = []
  const entrances: Entrance[] = []
  let arcades = 0,
    blades = 0
  // 同一張圖集只需一批帶有 UV 的三角形。直招兩面各自排字，從反方向看也不會鏡像。
  function panel(style: number, kind: Panel, a: Vertex, b: Vertex, c: Vertex, d: Vertex) {
    const [x, y, w, h] = panels[kind]
    const left = ((style % 2) * 512 + x + 1) / atlasSize,
      right = left + (w - 2) / atlasSize
    const top = 1 - (Math.floor(style / 2) * 256 + y + 1) / atlasSize,
      bottom = top - (h - 2) / atlasSize
    positions.push(...a, ...b, ...c, ...a, ...c, ...d)
    uvs.push(left, bottom, right, bottom, right, top, left, bottom, right, top, left, top)
  }
  for (const lot of frontages(houses, streets, mobile)) {
    if (signs.length >= 8 || used.size === scene.contacts.length) break
    const { origin, dx, dy, width, depth, height, seed } = lot
    const half = width / 2
    const point = (u: number, v: number): Point => [
      origin[0] + dx * u - dy * v,
      origin[1] + dy * u + dx * v
    ]
    const at = (u: number, v: number, z: number): Vertex => [...point(u, v), z]
    const open = (p: Point) => clear(p, 0.88) && !onPavement(p) && !onRoad(p)
    if (centers.some((p) => Math.hypot(p[0] - origin[0], p[1] - origin[1]) < 3.8)) continue
    // 牆後若還有另一棟建物或站體，便略過。避開人行道與過街端點。
    if (![-half + 0.25, 0, half - 0.25].every((u) => open(point(u, 0.19)) && open(point(u, depth))))
      continue
    // 點位須落在原多邊形內，且正對這段門面。多店重疊或無法歸屬就只留原始地標。
    const matches = scene.contacts.filter(({ point: p }) => {
      const x = p[0] - origin[0],
        y = p[1] - origin[1]
      const inward = x * dy - y * dx
      return (
        inward >= 0 &&
        inward <= 12 &&
        Math.abs(x * dx + y * dy) < half &&
        scene.inside(p, lot.wall.ring)
      )
    })
    if (matches.length !== 1 || used.has(matches[0].point)) continue
    const { style, name, point: location } = matches[0]
    used.add(location)
    const slot = signs.length
    signs.push({ name, style })
    centers.push(origin)
    const arcade = depth >= 1.65 && height >= 4.2
    styles.push(style)
    const color = parseInt(shopSigns[style][2].slice(1), 16)
    const ceiling = Math.min(3.42, height - 0.85)
    entrances.push({ origin, dx, dy, width, depth, arcade, style, seed, ceiling })
    const signTop = ceiling + Math.min(1.4, width * 0.2)
    const concrete = night ? 0x77706b : 0xe6d7bd
    const trim = night ? 0x445058 : 0x767776
    function box(
      x: number,
      y: number,
      z: number,
      w: number,
      d: number,
      h: number,
      rgb: number,
      lip = 0
    ) {
      const ring = (level: number, front = 0): [Vertex, Vertex, Vertex, Vertex] => [
        at(x - w / 2, y - d / 2, level),
        at(x + w / 2, y - d / 2, level),
        at(x + w / 2, y + d / 2 + front, level),
        at(x - w / 2, y + d / 2 + front, level)
      ]
      const top = ring(z + h)
      strip(ring(z, lip), top, rgb)
      quad(...top, rgb)
    }
    // 玻璃門面、門檻和鋁框。
    panel(
      slot,
      'window',
      at(-half, 0.12, 0.17),
      at(half, 0.12, 0.17),
      at(half, 0.12, ceiling),
      at(-half, 0.12, ceiling)
    )
    box(0, 0.16, 0.07, width, 0.32, 0.11, trim)
    if (arcade) {
      arcades++
      if (depth > 2 && width >= 7)
        passages.push([point(0.7 - half, depth * 0.45), point(half - 0.7, depth * 0.45)])
      const cols = Math.max(3, Math.round(width / 1.24))
      for (let j = 0; j < cols; j++) {
        const x = -half + (j * width) / cols
        quad(
          at(x, 0, 0.11),
          at(x + width / cols, 0, 0.11),
          at(x + width / cols, depth, 0.11),
          at(x, depth, 0.11),
          night ? 0x776650 : 0xb5aca0,
          j % 2 ? 0.94 : 1
        )
      }
      for (const side of [-1, 1]) {
        const x = side * (half - 0.23)
        box(x, depth - 0.3, 0.11, 0.38, 0.43, ceiling - 0.11, concrete)
        box(x, depth - 0.3, 0.12, 0.44, 0.48, 0.63, trim)
        box(x, depth - 0.3, 2.42, 0.4, 0.45, 0.17, color)
      }
      box(0, depth / 2, ceiling - 0.18, width, depth, 0.38, concrete)
      quad(
        at(-half, 0, ceiling - 0.18),
        at(-half, depth, ceiling - 0.18),
        at(half, depth, ceiling - 0.18),
        at(half, 0, ceiling - 0.18),
        night ? 0xffe7ae : 0x918e82
      )
      box(0, depth - 0.08, ceiling - 0.25, width - 0.16, 0.15, 0.08, night ? 0xfff0bf : 0xe9eeec)
    }
    // 燈箱底緣略向外傾斜，從地圖俯角仍能辨識店名。
    // 有騎樓時固定在外梁，窄店面則從外牆延伸至燈箱，側板跟隨招牌傾角。
    const backing = arcade ? 0.3 : depth
    box(0, depth - backing / 2, ceiling, width, backing, signTop - ceiling, color, 0.235)
    panel(
      slot,
      'fascia',
      at(-half, depth + 0.26, ceiling),
      at(half, depth + 0.26, ceiling),
      at(half, depth + 0.025, signTop),
      at(-half, depth + 0.025, signTop)
    )
    if (style === 1 || style === 3 || style === 4 || style === 5) {
      // 餐飲店的帆布雨棚有獨立斜面及垂片。
      const stripes = Math.ceil(width / 0.61)
      const fabric = night ? 0xe6bc8d : 0xffe7bd
      for (let j = 0; j < stripes; j++) {
        const a = -half + (width * j) / stripes,
          b = -half + (width * (j + 1)) / stripes
        const rgb = j % 2 ? fabric : color
        quad(
          at(a, depth, ceiling),
          at(b, depth, ceiling),
          at(b, depth + 0.78, ceiling - 0.38),
          at(a, depth + 0.78, ceiling - 0.38),
          rgb
        )
        quad(
          at(a, depth + 0.78, ceiling - 0.38),
          at(b, depth + 0.78, ceiling - 0.38),
          at(b, depth + 0.78, ceiling - 0.55),
          at(a, depth + 0.78, ceiling - 0.55),
          rgb,
          0.74
        )
      }
    }
    if (height > 6 && (style === 0 || seed % 4 !== 0)) {
      const x = half - 0.65
      const top = Math.min(height + 0.25, signTop + 4.2)
      const start = Math.max(0.18, depth - 0.9),
        end = start + 1.36
      box(x, (start + end) / 2, signTop, 0.26, end - start, top - signTop, color)
      for (const side of [-1, 1]) {
        const u = x + side * 0.14
        const l = side > 0 ? end : start,
          r = side > 0 ? start : end
        panel(
          slot,
          'blade',
          at(u, l, signTop + 0.12),
          at(u, r, signTop + 0.12),
          at(u, r, top),
          at(u, l, top)
        )
      }
      blades++
    }
    if (night) {
      for (const side of [-1, 1])
        glow(
          at(side * width * 0.23, depth, 0.14),
          2.75,
          2.75,
          style === 0 ? 0xb9ffe8 : 0xffbe68,
          0.54
        )
      glow(at(0, depth + 0.2, signTop + 0.035), width * 0.45, 1.4, color, 0.32)
    }
    for (let u = -half; u <= half; u += 1.4) {
      reserved.push(point(u, 0.28), point(u, depth))
    }
  }
  // 整排完成後才保留騎樓位置，避免相鄰店面彼此排斥。
  pavement.push(...reserved)
  return { positions, uvs, signs, styles, arcades, blades, passages, entrances }
}
