import type { MapGeoJSONFeature } from 'maplibre-gl'
import {
  maxCars,
  sample,
  trafficTracks,
  vehiclePose,
  type RoadSegment,
  type Vehicle
} from './hospitalTraffic'
import { addSignals } from './hospitalSignals'
import { planStops, platform } from './hospitalTransit'
import { transitMesh } from './hospitalTransitMesh'
import { shopSigns } from './hospitalShopAtlas'
import { shopfronts } from './hospitalShopfronts'
import { planShopping, storefront } from './hospitalShopping'
import { createWalker, maxWalkers, type Walker } from './hospitalWalkers'

type Point = [number, number]
type Vertex = [number, number, number]
type Feature = Pick<MapGeoJSONFeature, 'geometry' | 'properties' | 'sourceLayer'>
type House = { ring: Point[]; facadeHeight: number; center: Point; seed: number }

const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t
]
const length = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lift = (p: Point, z: number): Vertex => [p[0], p[1], z]
const tau = Math.PI * 2
const wrap = (p: Point, q: Point, r: Point) =>
  (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

function inside(p: Point, ring: Point[]) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j]
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      hit = !hit
  }
  return hit
}

/** 以公尺建模，所有物件合在同一批頂點。只在鏡頭停穩後重建，移動時由地圖矩陣投影。 */
export function streetGeometry(
  features: Feature[],
  origin: Point,
  radius: number,
  mobile: boolean,
  night: boolean,
  poi: Feature[] = []
) {
  const positions: number[] = []
  const colors: number[] = []
  const counts = {
    trees: 0,
    cars: 0,
    scooters: 0,
    buses: 0,
    passengers: 0,
    junctions: 0,
    lamps: 0,
    crosswalks: 0,
    walkers: 0,
    shops: 0,
    arcades: 0,
    blades: 0,
    parked: 0,
    shoppers: 0,
    riders: 0
  }
  const houses: House[] = []
  const streets: RoadSegment[] = []
  const vehicles: Vehicle[] = []
  const walkers: Walker[] = []
  const motion: number[] = []
  let actor = 0
  let light = 0
  let treeHeight = 0
  const seen = new Set<string>()
  // 與 MapLibre 的平均地球半徑一致，避免遠處屋脊相對建物偏移。
  const latScale = (6371008.8 * Math.PI) / 180
  const lonScale = latScale * Math.cos((origin[1] * Math.PI) / 180)
  const project = (p: number[]): Point => [
    (p[0] - origin[0]) * lonScale,
    (origin[1] - p[1]) * latScale
  ]
  // 以地理位置作穩定種子。同高的多棟建物在向量圖磚中經常共用一個編號。
  function seed(p: Point) {
    const x = Math.round((origin[0] + p[0] / lonScale) * 1e6)
    const y = Math.round((origin[1] - p[1] / latScale) * 1e6)
    return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0
  }
  const near = (p: Point) => Math.abs(p[0]) < radius && Math.abs(p[1]) < radius
  const distance = (p: Point) => p[0] * p[0] + p[1] * p[1]
  for (const f of features) {
    const g = f.geometry,
      props = f.properties
    if (f.sourceLayer === 'building') {
      if ('hide_3d' in props) continue
      const polys =
        g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
      for (const polygon of polys) {
        const outer = polygon[0]
        if (!outer || outer.length < 4) continue
        const first = project(outer[0])
        if (Math.abs(first[0]) > radius + 150 || Math.abs(first[1]) > radius + 150) continue
        const ring = outer.slice(0, -1).map(project)
        const center: Point = [0, 0]
        ring.forEach((p) => {
          center[0] += p[0] / ring.length
          center[1] += p[1] / ring.length
        })
        const id = seed(center)
        const value = Number(props.render_height)
        const height = value > 0 && value <= 600 && value !== 5 ? value : 0
        const key = id + '@' + height
        if (seen.has(key)) continue
        seen.add(key)
        houses.push({
          ring,
          center,
          seed: id,
          facadeHeight: polygon.length > 1 || Number(props.render_min_height) ? 0 : height
        })
      }
    } else if (f.sourceLayer === 'transportation') {
      if (props.brunnel || props.ramp || Number(props.layer)) continue
      const lines =
        g.type === 'LineString'
          ? [g.coordinates]
          : g.type === 'MultiLineString'
            ? g.coordinates
            : []
      const edge =
        props.class === 'primary' || props.class === 'trunk'
          ? 6.2
          : props.class === 'secondary' || props.class === 'tertiary'
            ? 5.5
            : 4.5
      for (const line of lines) {
        for (let i = 1; i < line.length; i++) {
          const a = project(line[i - 1]),
            b = project(line[i]),
            d = length(a, b)
          if (
            d < 0.3 ||
            Math.min(a[0], b[0]) > radius ||
            Math.max(a[0], b[0]) < -radius ||
            Math.min(a[1], b[1]) > radius ||
            Math.max(a[1], b[1]) < -radius
          )
            continue
          const key = 'r' + Math.min(seed(a), seed(b)) + '/' + Math.max(seed(a), seed(b))
          if (seen.has(key)) continue
          seen.add(key)
          const reverse = Number(props.oneway) === -1
          streets.push({
            a: reverse ? b : a,
            b: reverse ? a : b,
            length: d,
            edge,
            oneWay:
              reverse ||
              Number(props.oneway) === 1 ||
              props.oneway === 'yes' ||
              props.oneway === true
          })
        }
      }
    }
  }

  // 將固定日照烘進頂點色，不啟用逐物件燈光、陰影貼圖或每幀材質更新。
  function triangle(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    rgb: number,
    shade = 1,
    alpha = 1,
    centerAlpha = alpha
  ) {
    positions.push(...a, ...b, ...c)
    // 正數依序編排車輛和行人，負數為樹冠的風相位。樹根、房屋與地面保持靜止。
    if (treeHeight) {
      motion.push(
        actor,
        (a[2] / treeHeight) ** 2,
        actor,
        (b[2] / treeHeight) ** 2,
        actor,
        (c[2] / treeHeight) ** 2
      )
    } else motion.push(actor, light, actor, light, actor, light)
    const r = ((rgb >> 16) / 255) ** 2.2 * shade,
      g = (((rgb >> 8) & 255) / 255) ** 2.2 * shade,
      blue = ((rgb & 255) / 255) ** 2.2 * shade
    colors.push(r, g, blue, alpha, r, g, blue, alpha, r, g, blue, centerAlpha)
  }
  function quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: number, shade = 1) {
    triangle(a, b, c, color, shade)
    triangle(a, c, d, color, shade)
  }
  function strip(low: Vertex[], high: Vertex[], color: number) {
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length
      const dx = low[j][0] - low[i][0],
        dy = low[j][1] - low[i][1]
      const facing = (dx * 0.57 + dy * 0.82) / Math.max(0.01, Math.hypot(dx, dy))
      quad(low[i], low[j], high[j], high[i], color, 0.71 + 0.29 * facing)
    }
  }
  function circle(p: Point, z: number, r: number, n = 7): Vertex[] {
    return Array.from({ length: n }, (_, i) => [
      p[0] + r * Math.cos((tau * i) / n),
      p[1] + r * Math.sin((tau * i) / n),
      z
    ])
  }
  function cap(points: Vertex[], tip: Vertex, color: number, alpha = 1) {
    points.forEach((v, i) =>
      triangle(
        v,
        points[(i + 1) % points.length],
        tip,
        color,
        0.94 + 0.17 * Math.sin((tau * i) / points.length),
        alpha
      )
    )
  }
  // 在燈芯與光斑邊緣之間插值透明度，避免逐盞光源與全畫面泛光後製。
  function glow(center: Vertex, rx: number, ry: number, rgb: number, alpha: number) {
    const ring = circle([center[0], center[1]], center[2], 1, 10)
    for (const v of ring) {
      v[0] = center[0] + (v[0] - center[0]) * rx
      v[1] = center[1] + (v[1] - center[1]) * ry
    }
    ring.forEach((v, i) => triangle(v, ring[(i + 1) % ring.length], center, rgb, 1, 0, alpha))
  }
  // 建物高度、頂面與退縮全部由底圖的建築分件決定，不再隨機加蓋屋頂或水塔。
  const foliage = night
    ? [0x22564a, 0x2d6454, 0x316353, 0x224949]
    : [0x49865c, 0x699c56, 0x80a75e, 0x428773]
  const paint = [0xfaf6eb, 0xd6e0e1, 0xf0b434, 0x375579, 0xad503e, 0x899da8]
  const occupied: Point[] = []
  const pavement: Point[] = []
  const onPavement = (p: Point) =>
    pavement.some(
      (q) => Math.abs(p[0] - q[0]) < 1.5 && Math.abs(p[1] - q[1]) < 1.5 && length(p, q) < 1.5
    )
  const clear = (p: Point, gap = 5.8) =>
    near(p) &&
    occupied.every((q) => length(p, q) > gap) &&
    !houses.some(
      (h) =>
        Math.abs(h.center[0] - p[0]) < 100 &&
        Math.abs(h.center[1] - p[1]) < 100 &&
        inside(p, h.ring)
    )
  streets.sort((a, b) => distance(mix(a.a, a.b, 0.5)) - distance(mix(b.a, b.b, 0.5)))
  const tracks = trafficTracks(streets, radius)
  counts.junctions = addSignals(tracks, seed, mobile ? 8 : 18)
  const onRoad = (p: Point) =>
    streets.some((s) => {
      const u =
        ((p[0] - s.a[0]) * (s.b[0] - s.a[0]) + (p[1] - s.a[1]) * (s.b[1] - s.a[1])) / s.length
      return u >= 0 && u <= s.length && Math.abs(wrap(s.a, s.b, p)) / s.length < s.edge - 1
    })
  const transit = transitMesh(
    {
      strip,
      cap,
      quad,
      glow,
      detail: (value) => {
        light = value
      }
    },
    night
  )
  const busStops = planStops(
    tracks,
    mobile,
    (p) => clear(p, 1) && !onRoad(p),
    houses.some((h) => h.facadeHeight >= 3 && distance(h.center) < 45 * 45) ? 22 : 0
  )
  counts.buses = busStops.length
  counts.passengers = counts.buses * 3
  let walkerLimit = (mobile ? 20 : maxWalkers) - counts.passengers
  for (const stop of busStops) {
    transit.stop(stop)
    for (let u = -8; u <= 8; u += 2) pavement.push(platform(stop, u, 2.5), platform(stop, u, 3.8))
  }
  // 沿路緣試走，遇到建物、另一條車道或先前保留的步道便縮短路徑。
  function sidewalk(p: Point, dx: number, dy: number, limit: number): Point {
    let end = p
    for (let t = 1; t <= limit; t++) {
      const q: Point = [p[0] + t * dx, p[1] + t * dy]
      if (!clear(q, 0.85) || onPavement(q) || onRoad(q)) break
      end = q
    }
    return end
  }
  function pave(a: Point, b: Point, roadSide: number, ramp?: Point) {
    const len = length(a, b)
    const dx = (b[0] - a[0]) / len,
      dy = (b[1] - a[1]) / len
    const side = (p: Point, v: number, h = 0.065): Vertex => [
      p[0] - dy * v * roadSide,
      p[1] + dx * v * roadSide,
      h
    ]
    const panels = Math.ceil(len / 2.4)
    for (let i = 0; i < panels; i++) {
      const start = mix(a, b, i / panels),
        end = mix(a, b, (i + 1) / panels)
      quad(
        side(start, -0.86),
        side(end, -0.86),
        side(end, 0.68),
        side(start, 0.68),
        night ? 0x59606b : 0xc8c1b5,
        i % 2 ? 0.92 : 1
      )
    }
    quad(side(a, 0.68), side(b, 0.68), side(b, 0.86), side(a, 0.86), night ? 0x899097 : 0xe5ded0)
    if (ramp) {
      // 路緣的止滑警示磚標示行穿線入口。
      const q = mix(ramp, ramp === a ? b : a, 0.84 / len)
      quad(
        side(ramp, 0.23, 0.08),
        side(q, 0.23, 0.08),
        side(q, 0.77, 0.08),
        side(ramp, 0.77, 0.08),
        night ? 0xb7894c : 0xe5ae49
      )
    }
    for (let t = 0; t <= len; t += 2) pavement.push(mix(a, b, t / len))
    pavement.push(b)
  }
  const steel = night ? 0x78828a : 0x505c63
  function pole(p: Point, h: number) {
    strip(circle(p, 0.08, 0.17, 4), circle(p, h, 0.105, 4), steel)
    strip(circle(p, 0.08, 0.26, 4), circle(p, 0.66, 0.22, 4), steel)
  }
  for (const track of tracks) {
    for (const stop of track.stops) {
      const p: Point = [0, 0],
        ahead: Point = [0, 0]
      sample(track, stop.distance, p)
      sample(track, stop.distance + stop.direction * 3, ahead)
      const len = length(p, ahead)
      if (len < 0.01) continue
      const dx = (ahead[0] - p[0]) / len,
        dy = (ahead[1] - p[1]) / len
      const at = (u: number, v: number, z: number): Vertex => [
        p[0] + dx * u - dy * v,
        p[1] + dy * u + dx * v,
        z
      ]
      const edge = track.edge
      const base = at(3.2, edge + 0.55, 0)
      const foot: Point = [base[0], base[1]]
      occupied.push(foot)
      pole(foot, 5.8)
      const curb = edge - 0.55
      const stripes = Math.round((2 * curb) / 1.04)
      const pitch = (2 * curb) / stripes
      for (let i = 0; i < stripes; i++) {
        const v = (i + 0.5) * pitch - curb
        quad(
          at(3.8, v - 0.29, 0.07),
          at(6.5, v - 0.29, 0.07),
          at(6.5, v + 0.29, 0.07),
          at(3.8, v + 0.29, 0.07),
          night ? 0xc4cac9 : 0xfffdf3
        )
      }
      counts.crosswalks++
      if (stop.crossing) {
        const zone = stop.crossing
        // 行人燈與垂直車道同步，獨立於高處的車道號誌。
        const lamp: Point = [foot[0] - dy * 0.17, foot[1] + dx * 0.17]
        strip(circle(lamp, 2.15, 0.34, 4), circle(lamp, 2.8, 0.34, 4), 0x1e272c)
        cap(circle(lamp, 2.81, 0.34, 4), lift(lamp, 2.81), 0x1e272c)
        for (let i = 0; i < 3; i++) {
          light = -(1 + zone.offset * 3 + i)
          const color = i === 2 ? 0x23ff94 : 0xff4428
          cap(circle(lamp, 2.84, 0.23, 7), lift(lamp, 2.93), color)
          glow(lift(lamp, 2.96), 0.62, 0.62, color, 0.52)
        }
        light = 0
        const key = seed(foot)
        const point = (v: number): Point => [p[0] + dx * 5.15 - dy * v, p[1] + dy * 5.15 + dx * v]
        const b = point(-curb),
          c = point(curb)
        const extent = Math.min(
          12 + (key % 7),
          (stop.direction > 0 ? stop.distance : track.length - stop.distance) + 4
        )
        const a = sidewalk(b, -dx, -dy, extent),
          d = sidewalk(c, -dx, -dy, extent)
        if (
          walkers.length < walkerLimit - (houses.length ? (mobile ? 4 : 6) : 0) &&
          length(a, b) >= 2 &&
          length(c, d) >= 2 &&
          clear(b, 0.5) &&
          clear(c, 0.5)
        ) {
          pave(a, b, 1, b)
          pave(c, d, 1, c)
          walkers.push(
            createWalker(
              [a, b, c, d],
              1.18 + (key % 7) * 0.055,
              0.52 + (key % 42) / 100,
              key % 2 ? 1 : -1,
              zone
            )
          )
        }
      }
      const left = track.oneWay ? -edge + 0.9 : 0.1
      quad(
        at(2.6, left, 0.06),
        at(2.95, left, 0.06),
        at(2.95, edge - 0.8, 0.06),
        at(2.6, edge - 0.8, 0.06),
        0xdad9cd
      )
      const lane = track.oneWay ? 0 : edge * 0.43
      const bar = (
        w: number,
        h: number,
        start: number,
        end: number
      ): [Vertex, Vertex, Vertex, Vertex] => [
        at(3.2 - w, start, h),
        at(3.2 + w, start, h),
        at(3.2 + w, end, h),
        at(3.2 - w, end, h)
      ]
      strip(bar(0.09, 5.45, lane, edge + 0.55), bar(0.09, 5.68, lane, edge + 0.55), steel)
      quad(...bar(0.09, 5.68, lane, edge + 0.55), steel)
      const lid = bar(0.46, 5.8, lane - 1.34, lane + 1.34)
      strip(bar(0.46, 4.95, lane - 1.34, lane + 1.34), lid, 0x11191e)
      cap(lid, at(3.2, lane, 5.82), 0x182229)
      // 斜向來車的燈面，從地圖俯角也能辨認亮燈位置。
      const lenses = [0xff3929, 0xffbb24, 0x21ff98]
      for (let i = 0; i < 3; i++) {
        const v = lane + (i - 1) * 0.84
        const lens = (r: number, shift: number) =>
          circle([0, 0], 0, r, 8).map(([x, y]) =>
            at(2.69 + x * 0.7 - shift, v + y, 5.81 + x * 0.7 + shift)
          )
        cap(lens(0.37, 0), at(2.68, v, 5.82), 0x303839)
        light = -(1 + stop.offset * 3 + i)
        cap(lens(0.34, 0.03), at(2.6, v, 5.9), lenses[i])
        glow(
          at(2.6, v, 5.96),
          night ? 1.65 : 0.85,
          night ? 1.65 : 0.85,
          lenses[i],
          night ? 0.68 : 0.48
        )
        light = 0
      }
    }
  }
  const contacts = poi.flatMap(({ geometry, properties: p }) => {
    if (geometry.type !== 'Point') return []
    const point = project(geometry.coordinates)
    if (!near(point)) return []
    const name = [p['name:zh-Hant'], p['name:zh'], p.name].find(
      (n) => typeof n === 'string' && n.trim()
    )
    const style = shopSigns.findIndex(([kind]) => kind === (p.subclass || p.class))
    if (!name || style < 0 || name.length > 30) return []
    const key = 'poi' + seed(point) + name
    if (seen.has(key)) return []
    seen.add(key)
    return [{ style, name: name.trim(), point }]
  })
  const shops = shopfronts({
    houses,
    streets,
    contacts,
    inside,
    mobile,
    night,
    clear,
    onRoad,
    onPavement,
    pavement,
    quad,
    strip,
    glow
  })
  counts.shops = shops.styles.length
  counts.arcades = shops.arcades
  counts.blades = shops.blades
  const { visits, riders } = planShopping(
    shops.entrances,
    tracks,
    mobile,
    walkerLimit - walkers.length,
    (p) => clear(p, 1.3) && !onPavement(p) && !onRoad(p),
    (p) => clear(p, 0.62) && !onRoad(p),
    (p) => pavement.push(p)
  )
  counts.shoppers = visits.length
  counts.riders = riders.length
  walkerLimit -= visits.length
  // 入口背後保留暖色室內，玻璃雙扇、門框和腰帶共用同一份橫移量。
  for (const [slot, { door }] of visits.entries()) {
    const w = door.width * 0.15
    const top = Math.min(door.ceiling - 0.1, 2.72)
    function pane(
      left: number,
      right: number,
      bottom: number,
      high: number,
      offset: number,
      color: number
    ) {
      const at = (x: number, z: number): Vertex => lift(storefront(door, x, offset), z)
      quad(at(left, bottom), at(right, bottom), at(right, high), at(left, high), color)
    }
    pane(-w, w, 0.18, top, 0.15, night ? 0xffc678 : 0x312e29)
    pane(-w, w, 0.19, 0.65, 0.16, night ? 0xb57a46 : 0x615141)
    for (const side of [-1, 1]) {
      light = slot * 2 + (side === 1 ? 2 : 1)
      pane(0, side * w, 0.18, top, 0.21, night ? 0xffedbb : 0x547284)
      pane(0, side * w, 1.28, 1.43, 0.23, paint[door.style % paint.length])
      pane(0, side * 0.055, 0.18, top, 0.25, 0x2b343a)
      pane(side * 0.11, side * 0.16, 0.93, 1.48, 0.26, 0xf9d799)
    }
    light = 0
  }
  for (const { ride } of riders) {
    const fx = Math.cos(ride.heading),
      fy = Math.sin(ride.heading)
    const mark = (u: number, v: number): Vertex => [
      ride.bay[0] + fx * u - fy * v,
      ride.bay[1] + fy * u + fx * v,
      0.063
    ]
    for (const v of [-0.64, 0.58])
      quad(
        mark(-1.1, v),
        mark(1.1, v),
        mark(1.1, v + 0.065),
        mark(-1.1, v + 0.065),
        night ? 0x979ea1 : 0xe7e6da
      )
  }
  for (const path of shops.passages.slice(0, mobile ? 2 : 5)) {
    if (walkers.length >= walkerLimit) break
    if (visits.some(({ door }) => length(door.origin, mix(path[0], path[1], 0.5)) < 2)) continue
    const key = seed(path[0])
    walkers.push(
      createWalker(path, 1.04 + (key % 5) * 0.07, 0.18 + (key % 60) / 100, key % 2 ? 1 : -1)
    )
  }
  for (const { a, b, length: len, edge } of streets) {
    const dx = (b[0] - a[0]) / len,
      dy = (b[1] - a[1]) / len
    const at = (u: number, v: number): Point => [a[0] + dx * u - dy * v, a[1] + dy * u + dx * v]
    const key = seed(a)
    if (walkers.length < walkerLimit && len > 17) {
      for (const side of key % 2 ? [1, -1] : [-1, 1]) {
        const p = at(len / 2, side * (edge - 0.55))
        if (!clear(p, 2) || onPavement(p) || onRoad(p)) continue
        const extent = Math.min(17, len / 2 - 3)
        const first = sidewalk(p, -dx, -dy, extent),
          last = sidewalk(p, dx, dy, extent)
        if (length(first, last) < 10) continue
        pave(first, last, -side)
        walkers.push(
          createWalker([first, last], 1.06 + (key % 9) * 0.06, 0.1 + (key % 80) / 100, side)
        )
        break
      }
    }
    const lampLimit = mobile ? 24 : 48
    for (let t = 14 + (key % 9); t < len - 6 && counts.lamps < lampLimit; t += 34) {
      const side = (Math.floor(t / 34) + key) % 2 ? 1 : -1
      const p = at(t, side * edge)
      if (!clear(p) || onPavement(p) || onRoad(p)) continue
      const bulb = at(t, side * (edge - 2))
      occupied.push(p)
      pole(p, 6.6)
      strip(circle(p, 6.5, 0.12, 4), circle(bulb, 7, 0.12, 4), steel)
      strip(circle(bulb, 6.85, 0.53, 6), circle(bulb, 7.14, 0.38, 6), steel)
      cap(circle(bulb, 7.15, 0.42, 6), lift(bulb, 7.22), night ? 0xfff6cd : 0xabb7bd)
      if (night) {
        glow(lift(bulb, 0.04), 6.4, 6.4, 0xffb557, 0.43)
        glow(lift(bulb, 7.24), 2.6, 2.6, 0xffb64b, 0.56)
        glow(lift(bulb, 7.26), 0.95, 0.95, 0xfff8da, 1)
      }
      counts.lamps++
    }
    const treeLimit = mobile ? 64 : 125
    for (let t = 9 + (key % 6); t < len - 6 && counts.trees < treeLimit; t += 15 + (key % 6)) {
      for (const side of [-1, 1]) {
        if (counts.trees >= treeLimit) break
        const p = at(t, side * edge)
        const id = seed(p)
        if (!clear(p) || id % 5 === 0 || (edge < 5 && id % 3 !== 0)) continue
        if (onPavement(p) || onRoad(p)) continue
        occupied.push(p)
        const h = 5.8 + (id % 9) * 0.44,
          r = h * (0.29 + (id % 3) * 0.04),
          rgb = foliage[id % 4]
        const foot = circle([p[0] + 1.4, p[1] - 1], 0.09, r * 1.13)
        cap(foot, lift(p, 0.09), 0x1c3029, 0.23)
        actor = -1 - (id % 628) / 100
        treeHeight = h
        strip(circle(p, 0.1, 0.26, 4), circle(p, h * 0.53, 0.17, 4), night ? 0x443b35 : 0x745740)
        const crown = circle(p, h * 0.64, r),
          upper = circle([p[0] - 0.24, p[1] + 0.1], h * 0.9, r * 0.7)
        cap(crown, lift(p, h * 0.32), rgb)
        strip(crown, upper, rgb)
        cap(upper, lift(p, h * 1.06), rgb)
        actor = treeHeight = 0
        counts.trees++
      }
    }
  }
  // 在行人、站位、騎樓與街樹都定位後才補入斜停機車。車格沿道路切線排列。
  const parkingLimit = mobile ? 16 : 32
  const parked: Point[] = []
  for (const { a, b, length: len, edge, oneWay } of streets) {
    if (counts.parked >= parkingLimit) break
    if (len < 19) continue
    const dx = (b[0] - a[0]) / len,
      dy = (b[1] - a[1]) / len
    // 以道路端點為基準試排，鏡頭小幅平移時車格不會跟著漂移。
    const center = Math.max(8, Math.min(len - 11, -a[0] * dx - a[1] * dy))
    const start = 8 + Math.round((center - 8) / 4) * 4
    const key = seed(a)
    // 分隔道路的單向車道只在行車右側設格，避免把安全島當成路肩。
    for (const side of oneWay ? [1] : key % 2 ? [1, -1] : [-1, 1]) {
      const curb = (t: number, v = 0): Point => [
        a[0] + dx * t - dy * side * (edge - 0.68 + v),
        a[1] + dy * t + dx * side * (edge - 0.68 + v)
      ]
      for (let step = 0; step < 27 && counts.parked < parkingLimit; step++) {
        const u = start + Math.ceil(step / 2) * (step % 2 ? 4 : -4)
        if (u < 7 || u > len - 10) continue
        if (
          ![-1.1, 0, 1.2, 2.4, 3.6].every((dt) => {
            const p = curb(u + dt)
            return (
              clear(p, 2.2) &&
              !onRoad(p) &&
              !onPavement(p) &&
              clear(curb(u + dt, 0.95), 1) &&
              !parked.some((q) => length(p, q) < 2.2)
            )
          })
        )
          continue
        const group = Math.min(parkingLimit - counts.parked, 2 + (seed(curb(u)) % 2))
        for (let i = 0; i <= group; i++) {
          const t = u + (i - 0.5) * 1.18
          quad(
            lift(curb(t - 0.31, -0.98), 0.055),
            lift(curb(t + 0.35, 0.98), 0.055),
            lift(curb(t + 0.44, 0.98), 0.055),
            lift(curb(t - 0.22, -0.98), 0.055),
            night ? 0x979ea1 : 0xdedfd8
          )
          if (i === group) break
          const p = curb(u + i * 1.18),
            id = seed(p)
          const angle = 0.27 + (id % 5) * 0.035
          const fx = dx * Math.sin(angle) - dy * side * Math.cos(angle),
            fy = dy * Math.sin(angle) + dx * side * Math.cos(angle)
          transit.scooter(id, paint[id % paint.length], (x, y, z) => [
            p[0] + fx * x - fy * (y - z * 0.08),
            p[1] + fy * x + fx * (y - z * 0.08),
            z
          ])
          parked.push(p)
          counts.parked++
        }
        break
      }
    }
  }
  const pose = new Float32Array(4)
  const roadSpeed = (edge: number, key: number) => (edge > 5 ? 6.8 : 4.2) + (key % 9) * 0.17
  // 公車與機車都算入原本的車輛上限。先排入公車，再保留同向車流的前後安全距離。
  for (const bus of busStops) {
    const { track, direction, distance } = bus
    const speed = roadSpeed(track.edge, seed(track.points[0]))
    const start = distance - direction * (30 + bus.index * 4)
    actor = vehicles.push({ track, start, direction, speed, bus })
    transit.bus(bus)
    counts.cars++
  }
  for (const { track, direction, ride } of riders) {
    const speed = 4.6
    const start =
      ride.distance -
      direction * Math.min(16, (direction > 0 ? ride.distance : track.length - ride.distance) - 4)
    const id = seed(ride.bay)
    ride.carIndex = vehicles.length
    actor = vehicles.push({ track, direction, speed, start, scooter: true, ride })
    transit.scooter(id, paint[id % paint.length], undefined, true)
    counts.cars++
    counts.scooters++
  }
  for (const track of tracks) {
    if (counts.cars >= (mobile ? 34 : maxCars)) break
    const key = seed(track.points[0])
    const spacing = (track.edge > 5 ? 25 : 35) + (key % 10)
    const count = Math.max(1, Math.round(track.length / spacing))
    const speed = roadSpeed(track.edge, key)
    const route = vehicles.find((v) => v.bus && v.track === track)
    for (let i = 0; i < count && counts.cars < (mobile ? 34 : maxCars); i++) {
      const start = (track.length * (i + 0.28 + (key % 43) / 100)) / count
      const direction = track.oneWay || (key + i) % 2 ? 1 : -1
      if (
        vehicles.some(
          (v) =>
            v.ride &&
            v.track === track &&
            v.direction === direction &&
            Math.abs(v.start - start) < 11
        )
      )
        continue
      if (route && direction === route.direction) {
        const delta = Math.abs(start - route.start)
        if (Math.min(delta, track.length - delta) < 13) continue
      }
      const scooter = (key + i) % 3 === 0 || (!counts.scooters && counts.cars > counts.buses)
      const vehicle = { track, start, direction, speed, scooter }
      vehiclePose(vehicle, start, pose, 0)
      const p: Point = [pose[0], pose[1]]
      if (!clear(p, 3.5)) continue
      const id = seed(p)
      occupied.push(p)
      actor = vehicles.push(vehicle)
      if (scooter) {
        transit.scooter(id, paint[id % paint.length])
        counts.scooters++
        counts.cars++
        continue
      }
      // 車身、輪胎、陰影與頭燈共用車體局部座標，由頂點著色器一次旋轉和平移。
      const car = (u: number, v: number, z: number): Vertex => [u, v, z]
      const rect = (
        front: number,
        back: number,
        w: number,
        z: number
      ): [Vertex, Vertex, Vertex, Vertex] => [
        car(front, w, z),
        car(back, w, z),
        car(back, -w, z),
        car(front, -w, z)
      ]
      const color = paint[id % paint.length]
      const chassis = rect(2.15, -2.15, 0.91, 0.92),
        top = rect(0.75, -1.21, 0.73, 1.55)
      cap(rect(2.55, -2.38, 1.08, 0.08), [0, 0, 0.08], 0x132333, 0.32)
      strip(rect(2.16, -2.16, 0.93, 0.18), chassis, color)
      quad(...chassis, color, night ? 0.32 : 1)
      strip(rect(1.32, -1.67, 0.88, 0.94), top, night ? 0x1a2b42 : 0x385265)
      quad(...top, color, night ? 0.4 : 1)
      for (const side of [-1, 1]) {
        for (const u of [-1.38, 1.38]) {
          const hub = car(u, side * 0.96, 0.36)
          const tire = circle([0, 0], 0, 0.35, 8).map(([x, y]) => car(u + x, side * 0.96, 0.36 + y))
          cap(tire, hub, 0x192129)
        }
        const y = side * 0.64
        if (night) {
          const beam = car(2.22, y, 0.13)
          const rim = [
            car(2.2, y - 0.25, 0.13),
            car(7.2, y - 1.38, 0.13),
            car(10, y, 0.13),
            car(7.2, y + 1.38, 0.13),
            car(2.2, y + 0.25, 0.13)
          ]
          for (let j = 1; j < rim.length; j++)
            triangle(rim[j - 1], rim[j], beam, 0xfff2cb, 1, 0, 0.63)
          glow(car(2.18, y, 0.98), 1.12, 0.84, 0xfff3c8, 0.95)
        }
        quad(
          car(2.17, y - 0.19, 0.57),
          car(2.17, y + 0.19, 0.57),
          car(2.17, y + 0.19, 0.85),
          car(2.17, y - 0.19, 0.85),
          night ? 0xfffbe5 : 0xc7ccce
        )
        light = 1
        if (night) glow(car(-2.18, y, 0.98), 0.94, 0.73, 0xff2718, 0.44)
        quad(
          car(-2.17, y - 0.2, 0.57),
          car(-2.17, y + 0.2, 0.57),
          car(-2.17, y + 0.2, 0.86),
          car(-2.17, y - 0.2, 0.86),
          0xe43525
        )
        light = 0
      }
      counts.cars++
    }
  }
  // 行人以腳下中心為原點。四肢的正負索引代表左右，由同一個著色器交錯擺動。
  const coats = [0xe5a333, 0x4296a8, 0xe16352, 0xf1e7cd, 0x6f85bd, 0x699467, 0xbf7297]
  const skin = [0xefba8d, 0xd69266, 0xb6724d, 0xe7ac7e]
  counts.walkers = walkers.length + visits.length
  const people = [
    ...busStops.flatMap((stop) => [-2, 3, 4].map((u) => platform(stop, u, 3))),
    ...visits.map((v) => v.path.points[0]),
    ...walkers.map((w) => w.points[0])
  ]
  for (const [index, point] of people.entries()) {
    const key = seed(point)
    actor = maxCars + index + 1
    const customer = visits[index - counts.passengers]
    const scale = customer?.ride ? 1 : 0.98 + (key % 9) * 0.022
    const coat =
      coats[index < counts.passengers ? (index * 2 + 1) % coats.length : key % coats.length]
    const face = skin[(key >> 4) & 3]
    const jeans = key % 3 ? 0x29374a : 0x645043
    const hair = key % 5 ? 0x312728 : 0x946540
    const part = (
      x: number,
      y: number,
      z: number,
      h: number,
      r: number,
      top: number,
      rgb: number
    ) => {
      const low = circle([x, y], z * scale, r, 5)
      const high = circle([x, y], (z + h) * scale, top, 5)
      strip(low, high, rgb)
      cap(high, [x, y, (z + h + 0.025) * scale], rgb)
    }
    light = 3
    glow([0.05, 0, 0.09], 0.63, 0.41, 0x111922, 0.56)
    light = 0
    part(0, 0, 0.83, 0.65, 0.225, 0.265, coat)
    part(0.025, 0, 1.48, 0.32, 0.175, 0.21, face)
    if (customer?.ride) {
      part(0, 0, 1.65, 0.27, 0.266, 0.2, key % 2 ? 0xffeccc : 0xe24b34)
      part(0.165, 0, 1.63, 0.1, 0.148, 0.15, 0x203544)
    } else part(-0.017, 0, 1.73, 0.13, 0.225, 0.165, hair)
    if (customer) {
      light = 4
      part(0.04, 0.39, 0.39, 0.34, 0.155, 0.184, 0xffca54)
      part(0.04, 0.39, 0.69, 0.16, 0.088, 0.04, 0xfff1c3)
    } else if (key % 3 === 1) part(-0.225, 0, 0.94, 0.43, 0.165, 0.135, 0x50433c)
    for (const side of [-1, 1]) {
      light = side
      part(0, side * 0.12, 0.16, 0.74, 0.085, 0.118, jeans)
      part(0.055, side * 0.12, 0.09, 0.112, 0.12, 0.105, key % 2 ? 0xd6cdc0 : 0x292329)
      light = 2 * side
      part(0, side * 0.285, 0.91, 0.52, 0.068, 0.102, coat)
      part(0.02, side * 0.285, 0.79, 0.15, 0.074, 0.075, face)
    }
    light = 0
  }
  return { positions, colors, counts, motion, vehicles, walkers, busStops, shops, parked, visits }
}
