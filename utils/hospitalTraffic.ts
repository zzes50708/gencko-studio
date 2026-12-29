import type { BusStop } from './hospitalTransit'
import { parkPose, type Errand } from './hospitalShopping'

type Point = [number, number]
export type RoadSegment = { a: Point; b: Point; length: number; edge: number; oneWay: boolean }
export type Track = {
  points: Point[]
  distances: number[]
  length: number
  oneWay: boolean
  edge: number
  nearest: number
  stops: Stop[]
}
// 同一路口、同一條路的兩個行車方向共用過街狀態。
export type Crossing = {
  from: number
  to: number
  offset: number
  occupied: boolean
  blocked: boolean
}
export type Stop = { distance: number; direction: number; offset: number; crossing?: Crossing }
export type Vehicle = {
  track: Track
  start: number
  direction: number
  speed: number
  bus?: BusStop
  scooter?: boolean
  ride?: Errand
}
export const maxCars = 70

const node = ([x, y]: Point) => Math.round(x * 10) + ',' + Math.round(y * 10)
const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

// 沿原線段裁到街區邊界。即使兩端都在畫面外，也保留穿越街區的部分。
function clipRoad(road: RoadSegment, radius: number): RoadSegment | null {
  let entry = 0,
    exit = 1
  const { a, b } = road
  for (const axis of [0, 1]) {
    const delta = b[axis] - a[axis]
    if (!delta) {
      if (Math.abs(a[axis]) > radius) return null
      continue
    }
    const lo = (-radius - a[axis]) / delta,
      hi = (radius - a[axis]) / delta
    entry = Math.max(entry, Math.min(lo, hi))
    exit = Math.min(exit, Math.max(lo, hi))
  }
  if ((exit - entry) * road.length < 0.3) return null
  if (!entry && exit === 1) return road
  const at = (t: number): Point => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
  return { ...road, a: at(entry), b: at(exit), length: (exit - entry) * road.length }
}

// 只接合端點相同、道路等級及行駛方向相容的線段。在岔路優先延續目前方向。
export function trafficTracks(segments: RoadSegment[], radius = Infinity) {
  const roads = segments
    .map((segment) => clipRoad(segment, radius))
    .filter((road): road is RoadSegment => !!road)
  const connected = new Map<string, RoadSegment[]>()
  const remaining = new Set(roads)
  for (const road of roads)
    for (const p of [road.a, road.b]) {
      const key = node(p)
      if (!connected.has(key)) connected.set(key, [])
      connected.get(key)!.push(road)
    }
  function extend(first: RoadSegment, reverse: boolean) {
    const points: Point[] = reverse ? [first.b, first.a] : [first.a, first.b]
    while (true) {
      const p = points[points.length - 1],
        prev = points[points.length - 2]
      let score = -0.15
      let next: RoadSegment | undefined, tip: Point | undefined
      for (const road of connected.get(node(p)) ?? []) {
        if (!remaining.has(road) || road.oneWay !== first.oneWay || road.edge !== first.edge)
          continue
        const backwards = node(road.b) === node(p)
        if (road.oneWay && backwards !== reverse) continue
        const end = backwards ? road.a : road.b
        const turn =
          ((p[0] - prev[0]) * (end[0] - p[0]) + (p[1] - prev[1]) * (end[1] - p[1])) /
          (gap(prev, p) * road.length)
        if (turn > score) {
          score = turn
          next = road
          tip = end
        }
      }
      if (!next || !tip) break
      remaining.delete(next)
      points.push(tip)
      if (node(tip) === node(points[0])) break
    }
    return points
  }
  const tracks: Track[] = []
  for (const first of roads) {
    if (!remaining.delete(first)) continue
    const forward = extend(first, false)
    const points =
      node(forward[0]) === node(forward[forward.length - 1])
        ? forward
        : [...extend(first, true).slice(2).reverse(), ...forward]
    const distances = [0]
    let nearest = Infinity
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const d = gap(a, b)
      distances.push(distances[i - 1] + d)
      const t = Math.min(1, Math.max(0, -(a[0] * (b[0] - a[0]) + a[1] * (b[1] - a[1])) / (d * d)))
      nearest = Math.min(nearest, Math.hypot(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
    }
    const length = distances[distances.length - 1]
    if (length >= 26)
      tracks.push({
        points,
        distances,
        length,
        nearest,
        edge: first.edge,
        oneWay: first.oneWay,
        stops: []
      })
  }
  return tracks.sort((a, b) => a.nearest - b.nearest)
}

export function sample(track: Track, distance: number, out: Point) {
  const { points, distances } = track
  let lo = 0,
    hi = points.length - 1
  while (hi > lo + 1) {
    const mid = (lo + hi) >> 1
    if (distances[mid] < distance) lo = mid
    else hi = mid
  }
  const t = (distance - distances[lo]) / (distances[hi] - distances[lo])
  out[0] = points[lo][0] + t * (points[hi][0] - points[lo][0])
  out[1] = points[lo][1] + t * (points[hi][1] - points[lo][1])
}

// 前後輪取樣同一條折線。座標為東向右、南向下，沿行進方向的右側車道行駛。
const front: Point = [0, 0],
  rear: Point = [0, 0]
export function vehiclePose(car: Vehicle, distance: number, out: Float32Array, index: number) {
  const { track, direction } = car
  sample(track, Math.min(track.length, distance + 1.6), front)
  sample(track, Math.max(0, distance - 1.6), rear)
  const factor = direction / Math.max(0.001, gap(front, rear))
  const dx = (front[0] - rear[0]) * factor,
    dy = (front[1] - rear[1]) * factor
  let lane = track.oneWay ? 0 : track.edge > 6 ? 1.85 : 1.3
  if (car.scooter) lane += 0.78
  let turn = 0
  if (car.bus) {
    const delta = (distance - car.bus.distance) * direction
    const ease = Math.min(1, Math.max(0, (Math.abs(delta) - 1) / 15))
    const shift = track.edge - 2.55 - lane
    lane += shift * (1 - ease * ease * (3 - 2 * ease))
    turn = (-Math.sign(delta) * shift * 6 * ease * (1 - ease)) / 15
  }
  out[index] = (front[0] + rear[0]) / 2 - dy * lane
  out[index + 1] = (front[1] + rear[1]) / 2 + dx * lane
  const norm = 1 / Math.sqrt(1 + turn * turn)
  out[index + 2] = (dx - dy * turn) * norm
  out[index + 3] = (dy + dx * turn) * norm
  if (car.ride) parkPose(car.ride, (distance - car.ride.distance) * direction, out, index)
  // 開放路段的兩端短暫淡出，避免車子穿越沒有道路相連的街廓。
  return Math.max(
    0,
    Math.min(1, (Math.min(distance, track.length - distance) - (car.bus ? 5.2 : 2.4)) / 4)
  )
}
