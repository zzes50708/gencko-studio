import { sample, type RoadSegment, type Track } from './hospitalTraffic'

type Point = RoadSegment['a']
export const maxBuses = 4
export const dwellSeconds = 7.5
export const frontDoor = 3.55
export const rearDoor = -1.85
export type BusStop = {
  index: number
  track: Track
  direction: number
  distance: number
  elapsed: number
  origin: Point
  dx: number
  dy: number
}

// 以停妥的公車中心為原點，前方為正，右側為月台。車門與乘客共用這組座標。
export function platform(stop: BusStop, forward: number, right: number): Point {
  const { origin, dx, dy } = stop
  return [origin[0] + dx * forward - dy * right, origin[1] + dy * forward + dx * right]
}

// 只在主次幹道的直線路肩設模擬站。路口、斑馬線與建物留空，優先選擇靠近鏡頭的站位。
export function planStops(
  tracks: Track[],
  mobile: boolean,
  available: (p: Point) => boolean,
  frontage = 0
) {
  const stops: BusStop[] = []
  const a: Point = [0, 0],
    b: Point = [0, 0],
    mid: Point = [0, 0]
  for (const track of tracks) {
    if (stops.length >= (mobile ? 2 : maxBuses)) break
    if (track.edge < 5 || track.length < 88) continue
    const candidates: { range: number; stop: BusStop }[] = []
    for (let distance = 22; distance <= track.length - 22; distance += 5) {
      if (
        track.stops.some(
          (s) => s.crossing && distance > s.crossing.from - 15 && distance < s.crossing.to + 15
        )
      )
        continue
      sample(track, distance - 12, a)
      sample(track, distance + 12, b)
      sample(track, distance, mid)
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 23.96 || Math.hypot((a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1]) > 0.23)
        continue
      // 商業街優先把候車亭放到鄰近街段，保留中央店面前的停車、出入動線。
      const range = Math.abs(Math.hypot(...mid) - frontage)
      if (stops.some((s) => Math.hypot(s.origin[0] - mid[0], s.origin[1] - mid[1]) < 68)) continue
      for (const direction of track.oneWay ? [1] : [1, -1]) {
        if ((direction === 1 ? distance : track.length - distance) < 42) continue
        const dx = ((b[0] - a[0]) / len) * direction,
          dy = ((b[1] - a[1]) / len) * direction
        const offset = track.edge - 2.55
        const origin: Point = [mid[0] - dy * offset, mid[1] + dx * offset]
        const stop = {
          index: stops.length,
          track,
          direction,
          distance,
          elapsed: -1,
          origin,
          dx,
          dy
        }
        candidates.push({ range, stop })
      }
    }
    // 先排距離再做建物與路網檢查，找到第一個可用站位就停止。
    const best = candidates
      .sort((a, b) => a.range - b.range)
      .find(({ stop }) =>
        [-8, -5, -2, 1, 4, 7, 8].every(
          (u) => available(platform(stop, u, 2.35)) && available(platform(stop, u, 3.85))
        )
      )
    if (best) stops.push(best.stop)
  }
  return stops
}

const ramp = (t: number, start: number, duration: number) =>
  t <= start ? 0 : t >= start + duration ? 1 : (t - start) / duration
// 每站三位乘客。後門先下，前門依序上，車輛離站之後下一批才沿人行道走來。
export function passengerPoses(
  stop: BusStop,
  poses: Float32Array,
  start: number,
  boarding: Float32Array
) {
  const t = stop.elapsed
  const base = stop.index * 4
  boarding[base] = ramp(t, 0, 0.55) * (1 - ramp(t, 6.55, 0.6))
  const heading = Math.atan2(stop.dy, stop.dx)
  for (let i = 0; i < 3; i++) {
    let x: number, y: number, angle: number, alpha: number, stride: number
    if (i === 0) {
      const exit = ramp(t, 0.65, 1.5),
        away = ramp(t, 2.15, 4.8)
      x = rearDoor - away * 6.2
      y = 0.96 + exit * 1.32 + away * 0.5
      angle = Math.PI / 2 + (Math.PI / 2) * ramp(t, 2, 0.35)
      alpha = ramp(t, 0.65, 0.3) * (1 - ramp(t, 6.2, 0.75))
      stride = exit * 1.32 + away * 6.2
    } else {
      const enter = ramp(t, i === 1 ? 2.25 : 4.15, 1.9)
      const refill = t < 0 ? 1 : ramp(t, 8.4, 4.8)
      const queue = frontDoor + 0.36 + (i - 1) * 1.28
      const arriving = t >= dwellSeconds
      x = arriving ? queue + (1 - refill) * 3 : queue - (queue - frontDoor) * enter
      y = arriving ? 2.85 : 2.85 - 1.9 * enter
      angle = arriving ? Math.PI + (ramp(t, 13.2, 0.5) * Math.PI) / 2 : -Math.PI / 2
      alpha = arriving ? ramp(t, 8.4, 0.65) : 1 - ramp(enter, 0.8, 0.2)
      stride = arriving ? (1 - refill) * 3 : enter * Math.hypot(queue - frontDoor, 1.9)
    }
    const k = (start + i) * 4
    poses[k] = stop.origin[0] + stop.dx * x - stop.dy * y
    poses[k + 1] = stop.origin[1] + stop.dy * x + stop.dx * y
    poses[k + 2] = heading + angle
    poses[k + 3] = Math.sin((stride * Math.PI) / 0.7)
    boarding[base + i + 1] = alpha
  }
}
