import { describe, expect, it } from 'vitest'
import { planShopping, visitPose, reverseTime } from '../utils/hospitalShopping'
import { createFlow, advanceFlow } from '../utils/hospitalSignals'
import { trafficTracks, vehiclePose, type Vehicle } from '../utils/hospitalTraffic'
import type { Entrance } from '../utils/hospitalShopfronts'

const door: Entrance = {
  origin: [0, 10],
  dx: -1,
  dy: 0,
  depth: 3,
  width: 8,
  arcade: true,
  style: 0,
  seed: 32,
  ceiling: 3.4
}
function scene(oneWay = true) {
  const tracks = trafficTracks([{ a: [-60, 0], b: [60, 0], edge: 5.5, length: 120, oneWay }])
  const plan = (e: Entrance, free = true) =>
    planShopping(
      [e],
      tracks,
      true,
      5,
      () => free,
      () => true,
      () => {}
    )
  return { tracks, plan }
}

function simulation() {
  const { plan } = scene()
  const { visits, riders } = plan(door)
  const { track, ride, direction } = riders[0]
  ride.carIndex = 0
  const car: Vehicle = {
    track,
    ride,
    direction,
    scooter: true,
    speed: 4.6,
    start: ride.distance - 12
  }
  const follower: Vehicle = { track, direction, speed: 6, start: car.start - 16 }
  const flow = createFlow([car, follower])
  const p = new Float32Array(4),
    body = new Float32Array(4),
    alpha = new Float32Array([1])
  const actions = new Float32Array(4),
    doors = new Float32Array(2)
  let time = 0
  const tick = () => {
    time += 0.05
    advanceFlow(flow, time, 0.05)
    vehiclePose(car, flow[0].distance, p, 0)
    visitPose(visits[0], time, 0.05, p, alpha, body, 0, actions, doors, 0)
  }
  return { ride, p, body, actions, doors, flow, tick }
}

describe('騎樓顧客與購物機車', () => {
  it('只有同側且淨空的路肩可以停車，單向道不能逆駛到對面', () => {
    const { plan } = scene()
    const opposite = { ...door, dx: 1, origin: [0, -10] as [number, number] }
    expect(plan(door).riders).toHaveLength(1)
    expect(plan(door, false).riders).toHaveLength(0)
    expect(plan(opposite).riders).toHaveLength(0)
    expect(scene(false).plan(opposite).riders[0].direction).toBe(-1)
    expect(plan({ ...door, origin: [0, 6] }).riders).toHaveLength(0)
    const road = scene()
    road.tracks[0].stops.push({ distance: 59, direction: 1, offset: 0 })
    expect(road.plan(door).riders).toHaveLength(0)
  })

  it('沿騎樓轉入門口、在室內停留、帶提袋回到原來的步道', () => {
    const v = scene().plan(door, false).visits[0]
    const p = new Float32Array(4),
      a = new Float32Array(4),
      d = new Float32Array(2)
    const states = new Set<string>()
    for (let i = 0; i < 360; i++) {
      visitPose(v, i / 20, 0.05, p, p, p, 0, a, d, 0)
      expect(Math.abs(p[0])).toBeLessThan(door.width / 2)
      expect(p[1]).toBeGreaterThan(door.origin[1] - door.depth)
      if (a[0] === 0 && d[0] === 0) states.add('inside')
      if (Math.abs(d[0]) > 0.7 && a[0] > 0) states.add(a[2] ? 'exit' : 'entry')
      if (Math.abs(p[0]) > 2 && a[2]) states.add('bag')
    }
    expect(states).toEqual(new Set(['entry', 'inside', 'exit', 'bag']))
  })

  it('先停穩再下車，後車通過時車身留在原格，回程上車後才駛離', () => {
    const { ride, p, body, actions, doors, flow, tick } = simulation()
    const phases = new Set<string>()
    for (let i = 0; i < 510; i++) {
      tick()
      if (ride.elapsed < 0) {
        expect(actions[1]).toBe(1)
        if (flow[0].distance > ride.distance + 1) phases.add('depart')
        continue
      }
      if (ride.reversing < 0) {
        expect(flow[0].velocity).toBe(0)
        expect(p[0]).toBeCloseTo(ride.bay[0], 4)
        expect(p[1]).toBeCloseTo(ride.bay[1], 4)
        if (flow[1].distance > ride.distance) phases.add('passed')
        if (actions[1] > 0 && actions[1] < 1) phases.add('dismount')
        if (actions[0] === 0 && doors[0] === 0) phases.add('inside')
        if (actions[0] === 1 && actions[2] === 1 && body[1] > 6) phases.add('return')
      } else {
        phases.add('reverse')
        expect(actions[1]).toBe(1)
        expect(ride.elapsed).toBeGreaterThanOrEqual(ride.returnAt)
        if (ride.reversing < reverseTime) expect(flow[0].velocity).toBe(0)
      }
    }
    expect(phases).toEqual(new Set(['dismount', 'inside', 'passed', 'return', 'reverse', 'depart']))
  })

  it('來車太近時不倒車，恢復跟車距離才重新併入', () => {
    const { ride, flow, tick } = simulation()
    for (let i = 0; i < 160; i++) tick()
    ride.elapsed = ride.returnAt
    flow[1].distance = ride.distance - 9
    tick()
    expect(ride.reversing).toBe(-1)
    flow[1].distance = ride.distance - 22
    tick()
    expect(ride.reversing).toBe(0)
    expect(flow[1].leader).toBe(0)
  })
})
