import type { Crossing, RoadSegment } from './hospitalTraffic'

type Point = RoadSegment['a']
export const maxWalkers = 36
export type Walker = ReturnType<typeof createWalker>

// 一般步道只有兩個端點。過街路線的中間兩點是兩側路緣，折返時仍要重新等待。
export function createWalker(
  points: [Point, Point] | [Point, Point, Point, Point],
  speed: number,
  progress: number,
  direction: number,
  crossing?: Crossing
) {
  const marks = [0]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    marks.push(marks[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  const end = marks[marks.length - 1]
  const distance = crossing
    ? direction > 0
      ? marks[1] * progress
      : end - (end - marks[2]) * progress
    : end * progress
  return {
    points,
    marks,
    speed,
    distance,
    direction,
    end,
    crossing,
    stride: 0,
    heading: NaN,
    waiting: false
  }
}

export function stepWalker(walker: Walker, dt: number, canEnter: boolean) {
  const { direction, speed, distance, end, marks, crossing } = walker
  let next = Math.max(0, Math.min(end, distance + direction * speed * dt))
  walker.waiting = false
  if (crossing) {
    const curb = direction > 0 ? marks[1] : marks[2]
    if ((curb - distance) * direction >= 0 && (next - curb) * direction >= 0 && !canEnter) {
      next = curb
      walker.waiting = true
    }
    // 已在斑馬線上時繼續走到對岸，晚到的行人不可跟著闖入。
    if (next > marks[1] && next < marks[2]) crossing.occupied = true
  }
  walker.distance = next
  walker.stride += (Math.abs(next - distance) * Math.PI) / 0.72
  if (next === 0 || next === end) walker.direction *= -1
}

// 每人只送出一個 vec4。以行走距離帶動步幅，轉角逐漸轉身，停等時雙腳收回。
export function walkerPose(walker: Walker, out: Float32Array, index: number, dt: number) {
  const { points, marks, distance, direction } = walker
  let i = 0
  while (
    i < points.length - 2 &&
    (distance > marks[i + 1] || (distance === marks[i + 1] && direction > 0))
  )
    i++
  const a = points[i],
    b = points[i + 1]
  const t = (distance - marks[i]) / (marks[i + 1] - marks[i])
  const angle = Math.atan2(direction * (b[1] - a[1]), direction * (b[0] - a[0]))
  if (!Number.isFinite(walker.heading)) walker.heading = angle
  const turn = angle - walker.heading
  walker.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9)
  out[index] = a[0] + t * (b[0] - a[0])
  out[index + 1] = a[1] + t * (b[1] - a[1])
  out[index + 2] = walker.heading
  out[index + 3] = walker.waiting ? 0 : Math.sin(walker.stride)
}
