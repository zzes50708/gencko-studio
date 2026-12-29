import { describe, expect, it } from 'vitest'
import { maxCars, trafficTracks, vehiclePose, type RoadSegment } from '../utils/hospitalTraffic'
import { streetGeometry } from '../utils/hospitalStreets'
import { createWalker, walkerPose } from '../utils/hospitalWalkers'
import { dwellSeconds, passengerPoses, planStops, platform } from '../utils/hospitalTransit'
import {
  addSignals,
  advanceFlow,
  createFlow,
  initializeFlow,
  aspect,
  green,
  amber,
  red
} from '../utils/hospitalSignals'

function segment(a: RoadSegment['a'], b: RoadSegment['b'], oneWay = true): RoadSegment {
  return { a, b, oneWay, edge: 6.2, length: Math.hypot(b[0] - a[0], b[1] - a[1]) }
}
function sample(track: ReturnType<typeof trafficTracks>[number], time: number, direction = 1) {
  const out = new Float32Array(4)
  const flow = createFlow([{ track, speed: 5, start: 5, direction }])
  for (let i = 0; i < time * 10; i++) advanceFlow(flow, i / 10, 0.1)
  const alpha = vehiclePose(flow[0].car, flow[0].distance, out, 0)
  return { pose: Array.from(out), alpha }
}
describe('公車靠站、上下車與機車', () => {
  function route(reverse = false) {
    const [track] = trafficTracks([segment([-100, 0], [100, 0], false)])
    const [bus] = planStops([track], true, ([, y]) => (reverse ? y < 0 : y > 0))
    const { direction, distance } = bus
    const cars = [
      { track, bus, direction, start: distance - direction * 30, speed: 7 },
      { track, scooter: true, direction, start: distance - direction * 48, speed: 7 }
    ]
    return { bus, flow: createFlow(cars) }
  }
  it.each([false, true])('雙向靠右進站、關門再駛離，後方機車保留車距，反向 %s', (reverse) => {
    const { bus, flow } = route(reverse)
    const [coach, bike] = flow
    const pose = new Float32Array(4)
    let stops = 0,
      held = 0,
      departure = false
    for (let i = 0; i < 1200; i++) {
      advanceFlow(flow, i / 20, 0.05)
      const gap = (coach.distance - bike.distance) * bus.direction
      expect(gap < 0 ? gap + bus.track.length : gap).toBeGreaterThanOrEqual(9.1999)
      if (bus.elapsed === 0) stops++
      if (bus.elapsed >= 0 && bus.elapsed < dwellSeconds) {
        held++
        expect(coach.distance).toBe(bus.distance)
        expect(coach.velocity).toBe(0)
        vehiclePose(coach.car, coach.distance, pose, 0)
        expect(pose[0]).toBeCloseTo(bus.origin[0])
        expect(pose[1]).toBeCloseTo(bus.origin[1])
        expect(pose[2]).toBe(bus.direction)
      }
      if (bus.elapsed > dwellSeconds && coach.velocity > 0) departure = true
    }
    expect(stops).toBe(2)
    expect(held).toBeGreaterThanOrEqual(298)
    expect(departure).toBe(true)
  })
  it('停妥前兩人候車，後門下車、前門依序上車，離站後才補上下一批', () => {
    const { bus } = route()
    const people = new Float32Array(12),
      boarding = new Float32Array(4)
    const at = (t: number) => {
      bus.elapsed = t
      passengerPoses(bus, people, 0, boarding)
      return Array.from(boarding)
    }
    expect(at(-1)).toEqual([0, 0, 1, 1])
    expect(at(1)).toEqual([1, 1, 1, 1])
    const rear = people[1]
    at(2.2)
    expect(people[1]).toBeGreaterThan(rear)
    const front = people[5]
    at(3.5)
    expect(people[5]).toBeLessThan(front)
    expect(at(4.4)).toEqual([1, 1, 0, 1])
    expect(at(6.1)).toEqual([1, 1, 0, 0])
    expect(at(7.4)).toEqual([0, 0, 0, 0])
    expect(at(13.9)).toEqual([0, 0, 1, 1])
  })
  it('站位避開路口、建物、短路段及狹窄巷弄', () => {
    const tracks = trafficTracks([segment([-100, 0], [100, 0]), segment([0, -100], [0, 100])])
    addSignals(tracks, () => 0, 8)
    const stops = planStops(tracks, true, () => true)
    expect(stops.length).toBeGreaterThan(0)
    for (const stop of stops) {
      expect(Math.abs(stop.distance - 100)).toBeGreaterThan(27)
      expect(platform(stop, 0, 2.55)).not.toEqual(stop.origin)
    }
    expect(planStops(tracks, true, () => false)).toHaveLength(0)
    const minor = trafficTracks([
      { ...segment([-120, 0], [120, 0]), edge: 4.5 },
      segment([0, 40], [30, 40])
    ])
    expect(planStops(minor, true, () => true)).toHaveLength(0)
  })
  it('公車依車頭長度停等紅燈，經過停止線前不開門', () => {
    const { bus } = route()
    bus.track.stops.push({ distance: bus.distance - 20, direction: 1, offset: 12 })
    const flow = createFlow([
      { track: bus.track, bus, direction: 1, start: bus.distance - 38, speed: 7 }
    ])
    for (let i = 0; i < 100; i++) advanceFlow(flow, i / 10, 0.1)
    expect(flow[0].distance).toBeCloseTo(bus.distance - 23)
    expect(bus.elapsed).toBe(-1)
  })
})
describe('路緣等候、過街與行人優先', () => {
  function junction(direction = 1) {
    const tracks = trafficTracks([
      segment([-60, 0], [60, 0], false),
      segment([0, -60], [0, 60], false)
    ])
    addSignals(tracks, () => 0, 8)
    const track = tracks[0]
    const zone = track.stops[0].crossing!
    const walker = createWalker(
      [
        [-8, -5],
        [0, -5],
        [0, 5],
        [-8, 5]
      ],
      1,
      1,
      direction,
      zone
    )
    const flow = createFlow(
      track.stops.map((stop) => ({
        track,
        start: stop.distance,
        direction: stop.direction,
        speed: 6
      }))
    )
    return { zone, walker, flow }
  }
  it.each([1, -1])('行人方向 %i 紅燈在路緣停步，綠燈才走，雙向來車等行人走完', (direction) => {
    const { zone, walker, flow } = junction(direction)
    const start = walker.distance
    const pose = new Float32Array(4)
    advanceFlow(flow, 11, 0.1, [walker])
    walkerPose(walker, pose, 0, 0.1)
    expect(walker.distance).toBe(start)
    expect(walker.waiting).toBe(true)
    expect(pose[3]).toBe(0)
    expect(zone.occupied).toBe(false)
    // 在行人綠燈後段才進入，車道轉綠時仍在斑馬線上。
    for (let i = 0; i < 90; i++) {
      advanceFlow(flow, 18 + i / 10, 0.1, [walker])
      expect(zone.occupied).toBe(true)
      expect(flow.every((s) => s.velocity === 0 && s.distance === s.car.start)).toBe(true)
    }
    walkerPose(walker, pose, 0, 0.1)
    expect(pose[1]).toBeCloseTo(4 * direction)
    expect(aspect(27, flow[0].controls[0].offset)).toBe(green)
    for (let i = 90; i < 103; i++) advanceFlow(flow, 18 + i / 10, 0.1, [walker])
    expect(zone.occupied).toBe(false)
    expect(flow.every((s) => s.velocity > 0)).toBe(true)
  })
  it('行人綠燈亮起時先讓路口內的車淨空，後到的行人不會消除先行者的佔用', () => {
    const { zone, walker, flow } = junction()
    flow[0].distance = zone.to - 1
    advanceFlow(flow, 12, 0.1, [walker])
    expect(walker.waiting).toBe(true)
    flow[0].distance = zone.to + 1
    advanceFlow(flow, 13, 0.1, [walker])
    expect(walker.waiting).toBe(false)
    const other = createWalker(
      [
        [-8, -5],
        [0, -5],
        [0, 5],
        [-8, 5]
      ],
      1,
      1,
      -1,
      zone
    )
    advanceFlow(flow, 22, 0.1, [walker, other])
    expect(other.waiting).toBe(true)
    expect(zone.occupied).toBe(true)
  })
  it('連續三個燈號週期，只有綠燈可進入，車輛與行人不會同時佔用路口', () => {
    const { zone, walker, flow } = junction()
    let entries = 0
    for (let i = 0; i < 1440; i++) {
      const wasOccupied = zone.occupied
      advanceFlow(flow, i / 20, 0.05, [walker])
      if (zone.occupied && !wasOccupied) {
        entries++
        expect(aspect(i / 20, zone.offset)).toBe(green)
      }
      if (zone.occupied)
        expect(flow.every((s) => s.distance <= zone.from || s.distance >= zone.to)).toBe(true)
    }
    expect(entries).toBeGreaterThan(1)
  })
})
describe('模擬號誌與停等', () => {
  it('新街區在紅燈中段載入時，停等車不會直接生成在路口中央', () => {
    const [track] = trafficTracks([segment([0, 0], [120, 0])])
    track.stops.push({ distance: 50, direction: 1, offset: 0 })
    const cars = [{ track, start: 59, speed: 6, direction: 1 }]
    const [waiting] = initializeFlow(cars, 19)
    expect(waiting.distance).toBeCloseTo(50)
    expect(waiting.velocity).toBe(0)
    expect(initializeFlow(cars, 7)[0].distance).toBeCloseTo(59)
  })
  it('十字路口兩向各有停止線，交叉向錯開，全紅後才放行', () => {
    const tracks = trafficTracks([
      segment([-60, 0], [0, 0], false),
      segment([0, 0], [60, 0], false),
      segment([0, -60], [0, 60], false)
    ])
    expect(addSignals(tracks, () => 0, 8)).toBe(1)
    const [east, south] = tracks
    expect(east.stops.map((s) => s.direction)).toEqual([1, -1])
    expect(south.stops).toHaveLength(2)
    const phases = [0, 8, 10, 12, 20, 22, 24].map((t) =>
      tracks.map((track) => aspect(t, track.stops[0].offset))
    )
    expect(phases).toEqual([
      [green, red],
      [amber, red],
      [red, red],
      [red, green],
      [red, amber],
      [red, red],
      [green, red]
    ])
  })
  it('支路端點容許圖磚精度誤差，單行車道只在進入端停等', () => {
    const tracks = trafficTracks([
      segment([-60, 0], [60, 0]),
      segment([0, 60], [0, 0.4]),
      segment([20, 60], [20, 3])
    ])
    expect(addSignals(tracks, () => 0, 8)).toBe(1)
    expect(tracks.map((t) => t.stops.length)).toEqual([1, 1, 0])
    expect(tracks[0].stops[0].distance).toBeCloseTo(46.4)
  })
  it.each([1, -1])('行進方向 %i 遇紅燈逐步減速排隊，綠燈起步並保持車距', (direction) => {
    const [track] = trafficTracks([segment([0, 0], [120, 0], false)])
    track.stops.push({ distance: 60, direction, offset: 12 })
    const flow = createFlow(
      [28, 15].map((gap) => ({ track, start: 60 - direction * gap, speed: 7, direction }))
    )
    for (let i = 1; i <= 235; i++) {
      advanceFlow(flow, i / 20, 0.05)
      expect(direction * (flow[1].distance - flow[0].distance)).toBeGreaterThanOrEqual(6.1999)
      expect(direction * (flow[1].distance - 60)).toBeLessThanOrEqual(0)
    }
    expect(flow.map((s) => s.velocity)).toEqual([0, 0])
    expect(flow[1].distance).toBeCloseTo(60)
    expect(flow[0].distance).toBeCloseTo(60 - direction * 6.2)
    advanceFlow(flow, 12, 0.05)
    expect(flow[1].velocity).toBeCloseTo(0.14)
    expect(flow[0].velocity).toBeCloseTo(0)
    advanceFlow(flow, 12.05, 0.05)
    expect(flow[0].velocity).toBeGreaterThan(0)
  })
  it('號誌、路燈與夜間光斑共用街景頂點，避開高架道路', () => {
    const roads = [
      [
        [121.509, 25.06],
        [121.511, 25.06]
      ],
      [
        [121.51, 25.059],
        [121.51, 25.061]
      ]
    ].map((coordinates) => ({
      sourceLayer: 'transportation',
      properties: { class: 'primary', layer: 0 },
      geometry: { type: 'LineString' as const, coordinates }
    }))
    const build = (night: boolean) => streetGeometry(roads, [121.51, 25.06], 150, true, night)
    const day = build(false),
      night = build(true)
    expect(day.counts.junctions).toBe(1)
    expect(day.counts.crosswalks).toBe(4)
    expect(day.walkers.some((w) => w.crossing)).toBe(true)
    expect(day.walkers.length).toBe(day.counts.walkers)
    expect(day.counts.buses).toBeGreaterThan(0)
    expect(day.counts.scooters).toBeGreaterThan(0)
    expect(day.counts.passengers).toBe(day.counts.buses * 3)
    expect(day.walkers.length + day.counts.passengers).toBeLessThanOrEqual(20)
    expect(day.motion.some((value, i) => i % 2 === 0 && value > maxCars)).toBe(true)
    expect(day.counts.lamps).toBeGreaterThan(0)
    expect(night.counts).toEqual(day.counts)
    expect(night.positions.length).toBeGreaterThan(day.positions.length)
    expect(night.motion.length / 2).toBe(night.positions.length / 3)
    expect(night.colors.length / 4).toBe(night.positions.length / 3)
    expect(night.motion.some((value, i) => i % 2 === 1 && value < 0)).toBe(true)
    roads[1].properties.layer = 1
    expect(build(true).counts.junctions).toBe(0)
    expect(build(true).counts.crosswalks).toBe(0)
  })
})
describe('街景行車與樹木', () => {
  it('長路段穿過畫面時保留局部路線，車子不會繞到遠離鏡頭的地方', () => {
    const [track] = trafficTracks([segment([-500, -250], [500, 250])], 100)
    expect(track.points).toEqual([
      [-100, -50],
      [100, 50]
    ])
    expect(trafficTracks([segment([-500, 170], [500, 170])], 100)).toHaveLength(0)
    expect(trafficTracks([segment([200, 0], [0, 200])], 100)).toHaveLength(0)
  })
  it('跨段維持公尺速度，彎道中車頭隨前後輪轉向', () => {
    const tracks = trafficTracks([segment([20, 0], [20, 40]), segment([0, 0], [20, 0])])
    expect(tracks).toHaveLength(1)
    const [track] = tracks
    expect(sample(track, 0).pose).toEqual([5, 0, 1, 0])
    expect(sample(track, 2).pose).toEqual([15, 0, 1, 0])
    const { pose } = sample(track, 3)
    expect(pose[2]).toBeCloseTo(Math.SQRT1_2)
    expect(pose[3]).toBeCloseTo(Math.SQRT1_2)
    expect(sample(track, 5).pose).toEqual([20, 10, 0, 1])
    expect(sample(track, 11).alpha).toBe(0)
    expect(sample(track, 12)).toEqual(sample(track, 0))
  })
  it('岔路取直，禁止逆接單行道或跨越不相連路段', () => {
    const tracks = trafficTracks([
      segment([0, 0], [40, 0]),
      segment([40, 0], [40, 30]),
      segment([40, 0], [80, 0]),
      segment([130, 0], [80, 0]),
      segment([140, 0], [190, 0])
    ])
    expect(tracks[0].points).toEqual([
      [0, 0],
      [40, 0],
      [80, 0]
    ])
    expect(tracks).toHaveLength(4)
  })
  it('雙向道路依行駛方向靠右行駛', () => {
    const [track] = trafficTracks([segment([0, 0], [60, 0], false)])
    const forward = sample(track, 0, 1).pose,
      reverse = sample(track, 0, -1).pose
    expect(forward[1]).toBeGreaterThan(0)
    expect(reverse[1]).toBeCloseTo(-forward[1])
    expect(reverse[2]).toBe(-1)
  })
  it('保留短彎道、逆向單行與車身頂點對應，樹梢擺動大於根部', () => {
    const center: [number, number] = [121.51, 25.06]
    const batch = streetGeometry(
      [
        {
          sourceLayer: 'transportation',
          properties: { class: 'primary', oneway: -1 },
          geometry: {
            type: 'LineString',
            coordinates: [
              [121.508, 25.06],
              [121.509, 25.06],
              [121.50903, 25.06001],
              [121.512, 25.0601]
            ]
          }
        }
      ],
      center,
      400,
      true,
      false
    )
    expect(batch.motion.length / 2).toBe(batch.positions.length / 3)
    expect(batch.vehicles.length).toBe(batch.counts.cars)
    expect(batch.vehicles.length).toBeGreaterThan(0)
    expect(
      batch.vehicles.every(
        (v) => v.direction === 1 && v.track.points.length === 4 && v.track.points[0][0] > 0
      )
    ).toBe(true)
    const ids = new Set<number>(),
      flex: number[] = []
    for (let i = 0; i < batch.motion.length; i += 2) {
      const id = batch.motion[i]
      if (id > maxCars) continue
      if (id > 0) ids.add(id)
      if (id < 0) flex.push(batch.motion[i + 1])
      else if (id === 0) expect(batch.motion[i + 1]).toBe(0)
      else if (batch.vehicles[id - 1].bus) expect([0, 1, 2, 3]).toContain(batch.motion[i + 1])
      else expect([0, 1]).toContain(batch.motion[i + 1])
    }
    expect(ids.size).toBe(batch.counts.cars)
    expect(Math.min(...flex)).toBeLessThan(0.001)
    expect(Math.max(...flex)).toBeGreaterThan(1)
  })
})
