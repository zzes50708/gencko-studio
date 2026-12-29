import type { RoadSegment, Track, Vehicle } from './hospitalTraffic'
import { stepWalker, type Walker } from './hospitalWalkers'
import { dwellSeconds } from './hospitalTransit'
import { reverseTime, type Visit } from './hospitalShopping'

type Point = RoadSegment['a']
// 秒數取整，讓車流和頂點著色器共用同一張燈色表。每個方向綠燈 8 秒、黃燈 2 秒，再全紅 2 秒。
export const cycle = 24
export const red = 0,
  amber = 1,
  green = 2
export function aspect(seconds: number, offset: number) {
  const phase = (seconds + offset) % cycle
  return phase < 8 ? green : phase < 10 ? amber : red
}

function segments(track: Track) {
  return track.points.slice(1).map((b, i) => {
    const a = track.points[i]
    return {
      track,
      a,
      dx: b[0] - a[0],
      dy: b[1] - a[1],
      left: Math.min(a[0], b[0]),
      right: Math.max(a[0], b[0]),
      start: track.distances[i],
      length: track.distances[i + 1] - track.distances[i]
    }
  })
}

// 地圖線段未必在岔路處分割。沿 X 軸掃描，包含丁字路口，排除平行車道、急彎與斜接匝道。
export function addSignals(tracks: Track[], seed: (p: Point) => number, limit: number) {
  const lines = tracks.flatMap(segments).sort((a, b) => a.left - b.left)
  const crossings = []
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i]
    // 圖磚簡化後支路端點可能略短於主路中心線，容許一公尺的投影落差。
    const tolerance = 1
    for (let j = i + 1; j < lines.length && lines[j].left <= a.right + tolerance; j++) {
      const b = lines[j]
      if (a.track === b.track) continue
      const det = a.dx * b.dy - a.dy * b.dx
      if (Math.abs(det) < a.length * b.length * 0.58) continue
      const x = b.a[0] - a.a[0],
        y = b.a[1] - a.a[1]
      const u = (x * b.dy - y * b.dx) / det
      const v = (x * a.dy - y * a.dx) / det
      if (
        u * a.length < -tolerance ||
        (u - 1) * a.length > tolerance ||
        v * b.length < -tolerance ||
        (v - 1) * b.length > tolerance
      )
        continue
      const da = a.start + u * a.length,
        db = b.start + v * b.length
      if (Math.min(da, a.track.length - da) < 5 && Math.min(db, b.track.length - db) < 5) continue
      const p: Point = [a.a[0] + u * a.dx, a.a[1] + u * a.dy]
      crossings.push({ a, b, da, db, p, range: Math.hypot(...p) })
    }
  }
  const accepted: Point[] = []
  for (const { a, b, da, db, p } of crossings.sort((a, b) => a.range - b.range)) {
    if (accepted.length >= limit) break
    if (accepted.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 17)) continue
    const phase = seed(p) % (cycle / 2)
    const eastWest = Math.abs(a.dx / a.length) > Math.abs(b.dx / b.length)
    function approaches(track: Track, at: number, width: number, first: boolean) {
      const offset = phase + (first ? 0 : cycle / 2)
      // 車身中心至路緣保留停止線、緩衝區和行穿線的寬度。
      const setback = width + 7.4
      const crossing = {
        from: Math.max(0, at - setback),
        to: Math.min(track.length, at + setback),
        offset: (offset + cycle / 2) % cycle,
        occupied: false,
        blocked: false
      }
      const stops = []
      for (const direction of track.oneWay ? [1] : [1, -1]) {
        const distance = at - direction * setback
        if (distance > 7 && distance < track.length - 7)
          stops.push({ distance, direction, offset, crossing })
      }
      return stops
    }
    const along = approaches(a.track, da, b.track.edge, eastWest)
    const across = approaches(b.track, db, a.track.edge, !eastWest)
    if (!along.length || !across.length) continue
    a.track.stops.push(...along)
    b.track.stops.push(...across)
    accepted.push(p)
  }
  return accepted.length
}

function forwardGap(car: Vehicle, from: number, to: number) {
  const delta = (to - from) * car.direction
  if (Math.abs(delta) < 1e-7) return 0
  return delta < 0 ? delta + car.track.length : delta
}

// 只在重建、機車停妥或準備併回時更新前車。購物期間車流可從旁邊通過。
export function createFlow(cars: Vehicle[]) {
  const flow = cars.map((car) => {
    const controls = car.track.stops.filter((s) => s.direction === car.direction)
    // 丁字路口的短端可能沒有進入方向的號誌，從該端淡入的車仍須禮讓行人。
    for (const { crossing } of car.track.stops) {
      if (!crossing || controls.some((s) => s.crossing === crossing)) continue
      controls.push({
        crossing,
        distance: car.direction > 0 ? crossing.from : crossing.to,
        direction: car.direction,
        offset: -1
      })
    }
    const extra = car.bus ? 3 : 0
    if (car.bus) car.bus.elapsed = -1
    if (car.ride) car.ride.elapsed = car.ride.reversing = -1
    return {
      car,
      leader: -1,
      controls,
      extra,
      following: 6.2 + extra,
      distance: car.start,
      velocity: car.speed,
      step: 0
    }
  })
  relink(flow)
  return flow
}

type LaneState = {
  car: Vehicle
  distance: number
  leader: number
  following: number
  extra: number
}
function relink(flow: LaneState[]) {
  for (const state of flow) {
    const { car } = state
    state.leader = -1
    let best = Infinity
    for (let j = 0; j < flow.length; j++) {
      const other = flow[j]
      const ride = other.car.ride
      if (
        state === other ||
        other.car.track !== car.track ||
        other.car.direction !== car.direction ||
        (ride && ride.elapsed >= 0 && ride.reversing < 0)
      )
        continue
      const gap = forwardGap(car, state.distance, other.distance)
      if (gap < best) {
        best = gap
        state.leader = j
      }
    }
    state.following = 6.2 + state.extra + (flow[state.leader]?.car.bus ? 3 : 0)
  }
}

// 倒推四秒再跑到目前燈色，讓重建時剛好佔用路口的初始車位能先完成停等或淨空。
export function initializeFlow(
  cars: Vehicle[],
  seconds: number,
  walkers: Walker[] = [],
  previous: Visit[] = [],
  visits: Visit[] = []
) {
  const flow = createFlow(cars)
  if (!walkers.length && !flow.some(({ car }) => car.track.stops.length || car.ride)) return flow
  const lead = 4
  for (const state of flow) {
    const { speed, direction, track, start } = state.car
    const before = start - lead * speed * direction
    state.distance = ((before % track.length) + track.length) % track.length
  }
  for (let i = 1; i <= lead * 8; i++)
    advanceFlow(flow, seconds + cycle - lead + i / 8, 1 / 8, walkers)
  // 圖磚和相機改變會重建局部座標。重新找到同一間店時，保留已停妥的購物進度。
  let restored = false
  for (const { door, ride } of visits) {
    if (!ride) continue
    const old = previous.find((v) => v.door.seed === door.seed)?.ride
    if (
      !old ||
      old.elapsed < 0 ||
      old.reversing >= 0 ||
      Math.cos(old.heading - ride.heading) < 0.99
    )
      continue
    const state = flow[ride.carIndex]
    state.distance = ride.distance
    state.velocity = 0
    ride.elapsed = Math.min(ride.returnAt, (old.elapsed * ride.returnAt) / old.returnAt)
    ride.reversing = -1
    restored = true
  }
  if (restored) relink(flow)
  return flow
}

export function advanceFlow(
  flow: ReturnType<typeof createFlow>,
  seconds: number,
  dt: number,
  walkers?: Walker[]
) {
  if (walkers?.length) {
    for (const { crossing } of walkers) {
      if (crossing) crossing.occupied = crossing.blocked = false
    }
    // 已越過停止線的車先通過，避免車輛與行人在路口互等。
    for (const { controls, distance, extra } of flow) {
      for (const { crossing } of controls) {
        if (
          crossing &&
          distance > crossing.from - extra + 0.001 &&
          distance < crossing.to + extra - 0.001
        )
          crossing.blocked = true
      }
    }
    for (const walker of walkers) {
      const zone = walker.crossing
      stepWalker(walker, dt, !zone || (!zone.blocked && aspect(seconds, zone.offset) === green))
    }
  }
  for (const { car, distance } of flow) {
    const ride = car.ride
    if (!ride || ride.elapsed < 0) continue
    ride.elapsed += dt
    if (ride.elapsed < ride.returnAt) continue
    if (ride.reversing >= 0) ride.reversing += dt
    else if (
      !flow.some((other) => {
        if (
          other.car === car ||
          other.car.track !== car.track ||
          other.car.direction !== car.direction
        )
          return false
        const delta = (other.distance - distance) * car.direction
        return Math.abs(delta) < (delta < 0 ? 15 : 8) + other.extra
      })
    ) {
      ride.reversing = 0
      relink(flow)
    }
  }
  for (const state of flow) {
    const { car, distance, leader, velocity } = state
    let remaining = Infinity
    const ride = car.ride
    if (ride) {
      if (ride.elapsed < 0) remaining = forwardGap(car, distance, ride.distance)
      else if (ride.reversing < reverseTime) remaining = 0
    }
    const bus = car.bus
    if (bus) {
      if (bus.elapsed >= 0) {
        bus.elapsed += dt
        if (bus.elapsed < dwellSeconds) remaining = 0
        if (bus.elapsed >= 14 && Math.abs(distance - bus.distance) > 1) bus.elapsed = -1
      }
      if (bus.elapsed < 0) remaining = forwardGap(car, distance, bus.distance)
    }
    for (const stop of state.controls) {
      const line = Math.min(
        car.track.length,
        Math.max(0, stop.distance - state.extra * car.direction)
      )
      const gap = forwardGap(car, distance, line)
      const light = stop.offset < 0 ? green : aspect(seconds, stop.offset)
      // 黃燈時已進入煞停距離的車先通過，已停妥的車則等到綠燈。
      if (
        !stop.crossing?.occupied &&
        (light === green || (light === amber && gap < (velocity * velocity) / 7))
      )
        continue
      remaining = Math.min(remaining, gap)
    }
    if (leader !== -1)
      remaining = Math.min(
        remaining,
        forwardGap(car, distance, flow[leader].distance) - state.following
      )
    remaining = Math.max(0, remaining)
    const speed = Math.min(car.speed, velocity + 2.8 * dt, Math.sqrt(6 * remaining))
    state.step = Math.min(remaining, speed * dt)
    state.velocity = state.step === remaining ? 0 : speed
  }
  for (const state of flow) {
    const { track, direction } = state.car
    state.distance += direction * state.step
    if (state.distance >= track.length) state.distance -= track.length
    if (state.distance < 0) state.distance += track.length
    const ride = state.car.ride
    if (ride) {
      if (ride.elapsed < 0 && Math.abs(state.distance - ride.distance) < 1e-6) {
        state.distance = ride.distance
        state.velocity = 0
        ride.elapsed = 0
        relink(flow)
      } else if (ride.reversing >= reverseTime && state.step > 0) ride.elapsed = ride.reversing = -1
    }
    const bus = state.car.bus
    if (bus && bus.elapsed < 0 && Math.abs(state.distance - bus.distance) < 1e-6) {
      state.distance = bus.distance
      state.velocity = 0
      bus.elapsed = 0
    }
  }
}
