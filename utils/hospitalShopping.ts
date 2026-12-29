import type { Entrance } from './hospitalShopfronts'
import type { RoadSegment, Track } from './hospitalTraffic'
import { createWalker, walkerPose } from './hospitalWalkers'

type Point = RoadSegment['a']
export const maxVisits = 8
export const reverseTime = 1.65
const dismount = 1.15
const ease = (v: number) => {
  const x = Math.max(0, Math.min(1, v))
  return x * x * (3 - 2 * x)
}
export function storefront(e: Entrance, along: number, out: number): Point {
  return [e.origin[0] + e.dx * along - e.dy * out, e.origin[1] + e.dy * along + e.dx * out]
}

export type Errand = {
  distance: number
  bay: Point
  heading: number
  elapsed: number
  returnAt: number
  reversing: number
  carIndex: number
}
export type Visit = ReturnType<typeof visit>
function visit(door: Entrance, points: [Point, Point, Point, Point], ride?: Errand) {
  const path = createWalker(points, 1.12 + (door.seed % 5) * 0.06, 0, 1)
  const walk = path.end / path.speed
  const inside = 2.6 + (door.seed % 7) * 0.38
  const duration = 2 * walk + inside
  if (ride) ride.returnAt = duration + 2 * dismount
  return { door, path, ride, walk, duration }
}

// 車格與行人使用同一個門口座標。只選門面同側的直線段，避開停止線和候車亭。
export function planShopping(
  entrances: Entrance[],
  tracks: Track[],
  mobile: boolean,
  limit: number,
  vacant: (p: Point) => boolean,
  walkable: (p: Point) => boolean,
  reserve: (p: Point) => void
) {
  const visits: Visit[] = []
  const riders: { track: Track; direction: number; ride: Errand }[] = []
  const priority = (e: Entrance) => Math.hypot(...e.origin) - (e.style === 0 ? 8 : 0)
  const order = [...entrances].sort((a, b) => priority(a) - priority(b))
  const cap = Math.min(mobile ? 5 : maxVisits, limit)
  for (const door of order) {
    if (riders.length >= Math.min(mobile ? 2 : 4, cap)) break
    const { origin, dx, dy } = door
    if (Math.hypot(...origin) > (mobile ? 100 : 150)) continue
    search: for (const track of tracks) {
      if (riders.some((r) => r.track === track)) continue
      searchSegment: for (let i = 1; i < track.points.length; i++) {
        const a = track.points[i - 1],
          b = track.points[i]
        const len = track.distances[i] - track.distances[i - 1]
        if (len < 19) continue
        const tx = (b[0] - a[0]) / len,
          ty = (b[1] - a[1]) / len
        const facing = tx * dx + ty * dy
        if (Math.abs(facing) < 0.96) continue
        const direction = -Math.sign(facing)
        if (track.oneWay && direction < 0) continue
        const x = origin[0] - a[0],
          y = origin[1] - a[1]
        const setback = (tx * y - ty * x) * direction - track.edge
        if (setback < 1.55 || setback > 8 || setback < door.depth + 0.3) continue
        const u = x * tx + y * ty - 2.35 * direction
        const distance = track.distances[i - 1] + u
        if (
          (direction > 0 ? u : len - u) < 12 ||
          (direction > 0 ? len - u : u) < 7 ||
          track.stops.some((s) => Math.abs(s.distance - distance) < 15)
        )
          continue
        const fx = direction * tx,
          fy = direction * ty
        // 與街邊固定車格採同一條基準線，留足騎樓柱與路肩之間的淨空。
        const curb = (along: number): Point => [
          a[0] + tx * u + fx * along - fy * (track.edge - 0.68),
          a[1] + ty * u + fy * along + fx * (track.edge - 0.68)
        ]
        const bay = curb(0)
        if (!vacant(bay) || !vacant(curb(-1)) || !vacant(curb(1))) continue
        const start = curb(0.84)
        const gate = storefront(
          door,
          0,
          Math.max(1.12, Math.min(setback - 0.22, door.depth + 0.35))
        )
        const middle = storefront(door, 0, Math.max(0.7, door.depth * 0.48))
        if (!walkable(gate) || !walkable(middle)) continue
        for (let j = 1; j <= 5; j++) {
          const f = j / 5
          const p: Point = [
            start[0] + (gate[0] - start[0]) * f,
            start[1] + (gate[1] - start[1]) * f
          ]
          if (!walkable(p)) continue searchSegment
        }
        const ride: Errand = {
          distance,
          bay,
          heading: Math.atan2(fy, fx) + 1.23,
          elapsed: -1,
          returnAt: 0,
          reversing: -1,
          carIndex: -1
        }
        visits.push(visit(door, [start, gate, middle, storefront(door, 0, 0.1)], ride))
        riders.push({ track, direction, ride })
        reserve(bay)
        reserve(start)
        reserve(gate)
        break search
      }
    }
  }
  // 騎樓內沿櫥窗走，再轉向入口。無騎樓的店面需另確認路肩淨寬。
  for (const door of order) {
    if (visits.length >= cap) break
    if (visits.some((v) => v.door === door)) continue
    const sign = door.seed % 2 ? 1 : -1
    const lane = door.arcade ? door.depth * 0.52 : 1.05
    const first = storefront(door, sign * (door.width / 2 - 0.76), lane)
    const corner = storefront(door, sign * 0.43, lane)
    const middle = storefront(door, 0, lane * 0.67)
    if (!walkable(first) || !walkable(corner) || !walkable(middle)) continue
    visits.push(visit(door, [first, corner, middle, storefront(door, 0, 0.1)]))
    reserve(first)
    reserve(corner)
  }
  return { visits, riders }
}

// 停靠時沿著同一條道路減速入格，回程先倒車，再併回原車道。
export function parkPose(ride: Errand, delta: number, pose: Float32Array, index: number) {
  if (delta < -8 || (delta > 0 && ride.elapsed < 0)) return
  const reverse = ride.reversing >= 0
  const t = reverse ? 1 - ease(ride.reversing / reverseTime) : Math.min(1, (delta + 8) / 8)
  const angle = Math.atan2(pose[index + 3], pose[index + 2])
  const dx = ride.bay[0] - pose[index],
    dy = ride.bay[1] - pose[index + 1]
  const shift = -dx * Math.sin(angle) + dy * Math.cos(angle)
  // 三次曲線在入口與車道相切，末端沿車格方向收正車頭。
  const bend = shift / Math.tan(ride.heading - angle)
  const along = reverse ? -3.6 * t * (1 - t) : (8 - bend) * t * t * (1 - t)
  const lateral = shift * t * t * (2 - t)
  const heading =
    angle +
    (reverse
      ? Math.atan2(Math.sin(ride.heading - angle), Math.cos(ride.heading - angle)) * t
      : Math.atan2(shift * t * (4 - 3 * t), 8 + (8 - bend) * t * (2 - 3 * t)))
  pose[index] += Math.cos(angle) * along - Math.sin(angle) * lateral
  pose[index + 1] += Math.sin(angle) * along + Math.cos(angle) * lateral
  pose[index + 2] = Math.cos(heading)
  pose[index + 3] = Math.sin(heading)
}

// 每間店一位顧客。動作依時間取樣，手勢、暫停、背景分頁都跟隨街景時鐘。
export function visitPose(
  v: Visit,
  seconds: number,
  dt: number,
  cars: Float32Array,
  alpha: Float32Array,
  people: Float32Array,
  index: number,
  actions: Float32Array,
  doors: Float32Array,
  slot: number
) {
  const { path, ride, door, duration, walk } = v
  const t = ride
    ? ride.elapsed - dismount
    : ((seconds + (door.seed % 113) / 8) % (duration + 1.1)) - 0.55
  const leaving = t > duration / 2
  const elapsed = leaving ? duration - t : t
  const distance = Math.max(0, Math.min(path.end, elapsed * path.speed))
  const remaining = path.end - distance
  path.distance = distance
  path.direction = leaving ? -1 : 1
  path.waiting = distance === 0 || remaining === 0
  path.stride = (distance * Math.PI) / 0.72
  walkerPose(path, people, index, dt)
  const k = slot * 4
  let visibility = ease((remaining - 0.06) / 0.45)
  let seat = 0
  if (ride) {
    const car = ride.carIndex * 4
    seat = 1 - ease((elapsed + dismount - 0.14) / (dismount - 0.3))
    if (seat > 0) {
      const c = cars[car + 2],
        s = cars[car + 3]
      people[index] += (cars[car] - 0.09 * c - people[index]) * seat
      people[index + 1] += (cars[car + 1] - 0.09 * s - people[index + 1]) * seat
      const turn = Math.atan2(s, c) - people[index + 2]
      people[index + 2] += Math.atan2(Math.sin(turn), Math.cos(turn)) * seat
      visibility *= Math.abs(alpha[ride.carIndex])
    }
  }
  actions[k] = visibility
  actions[k + 1] = seat
  actions[k + 2] = leaving && seat < 0.3 ? 1 : 0
  actions[k + 3] = 0
  const slide =
    ease((1.5 - remaining) / 0.83) * ease((walk + 0.55 - elapsed) / 0.44) * door.width * 0.135
  doors[slot * 2] = door.dx * slide
  doors[slot * 2 + 1] = door.dy * slide
}
