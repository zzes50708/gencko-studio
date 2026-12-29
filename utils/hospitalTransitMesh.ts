import { frontDoor, rearDoor, platform, type BusStop } from './hospitalTransit'

type Vertex = [number, number, number]
type Frame = (x: number, y: number, z: number) => Vertex
type Mesh = {
  strip: (a: Vertex[], b: Vertex[], color: number) => void
  cap: (ring: Vertex[], center: Vertex, color: number, alpha?: number) => void
  quad: (a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: number) => void
  glow: (center: Vertex, x: number, y: number, color: number, alpha: number) => void
  detail: (value: number) => void
}

const local: Frame = (x, y, z) => [x, y, z]
const steel = 0x475a64,
  glass = 0x183344,
  teal = 0x008d83

// 所有細節直接寫進街景的共用頂點陣列，不額外建立 Mesh、材質或光源。
export function transitMesh({ strip, cap, quad, glow, detail }: Mesh, night: boolean) {
  const ivory = night ? 0x94a6ad : 0xf3f1e3
  const led = night ? 0xffc054 : 0xe9911a
  function box(
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    h: number,
    color: number,
    at = local
  ) {
    const ring = (height: number): [Vertex, Vertex, Vertex, Vertex] => [
      at(x - l / 2, y - w / 2, height),
      at(x + l / 2, y - w / 2, height),
      at(x + l / 2, y + w / 2, height),
      at(x - l / 2, y + w / 2, height)
    ]
    const top = ring(z + h)
    strip(ring(z), top, color)
    quad(...top, color)
  }
  function disk(x: number, y: number, z: number, r: number, color: number, at = local) {
    const rim = Array.from({ length: 10 }, (_, i) =>
      at(x + r * Math.cos((i * Math.PI) / 5), y, z + r * Math.sin((i * Math.PI) / 5))
    )
    cap(rim, at(x, y, z), color)
  }
  function stop(s: BusStop) {
    const at: Frame = (x, y, z) => [...platform(s, x, y), z]
    // 黃色停靠框、綠色雨棚、站牌與候車椅。
    quad(
      at(-8.4, 1.48, 0.072),
      at(8.4, 1.48, 0.072),
      at(8.4, 4.32, 0.072),
      at(-8.4, 4.32, 0.072),
      night ? 0x56616d : 0xc6c5ba
    )
    for (const v of [-1.55, 1.43])
      quad(
        at(-6.8, v, 0.076),
        at(6.8, v, 0.076),
        at(6.8, v + 0.13, 0.076),
        at(-6.8, v + 0.13, 0.076),
        0xf3b739
      )
    for (const side of [-1, 1]) {
      const x = side * 6.8
      quad(
        at(x, -1.55, 0.076),
        at(x + side * 1.35, 1.55, 0.076),
        at(x + side * 1.2, 1.55, 0.076),
        at(x - side * 0.15, -1.55, 0.076),
        0xf3b739
      )
      box(side * 2.25, 4.06, 0.08, 0.15, 0.16, 2.72, steel, at)
      box(side * 1.2, 3.8, 0.08, 0.16, 0.4, 0.44, steel, at)
    }
    box(0, 3.83, 0.51, 3.25, 0.53, 0.14, 0xb07b49, at)
    box(0, 4.05, 0.68, 3.25, 0.1, 0.46, 0xc18a53, at)
    box(0, 3.51, 2.68, 5.18, 1.75, 0.14, teal, at)
    box(0, 3.53, 2.83, 4.98, 1.53, 0.08, night ? 0x517381 : 0x82b5bc, at)
    box(0, 2.62, 2.55, 5.18, 0.09, 0.15, night ? 0xffedb5 : ivory, at)
    box(5.7, 2.03, 0.08, 0.12, 0.12, 2.93, steel, at)
    box(5.7, 2.03, 1, 0.84, 0.14, 1.15, ivory, at)
    for (let j = 0; j < 4; j++)
      box(5.7, 1.95, 1.14 + j * 0.22, 0.64, 0.025, 0.095, j % 2 ? teal : 0x446496, at)
    disk(5.7, 1.94, 2.8, 0.58, 0x1366ac, at)
    disk(5.7, 2.12, 2.8, 0.58, 0x1366ac, at)
    box(5.7, 2.03, 2.53, 0.53, 0.23, 0.55, 0xffffff, at)
    box(5.7, 2.03, 2.76, 0.43, 0.25, 0.24, 0x165ea0, at)
    if (night) glow(at(0, 2.64, 0.09), 4, 4, 0xffd78b, 0.46)
  }
  function bus(s: BusStop) {
    glow([0, 0, 0.085], 6.8, 1.98, 0x111821, 0.74)
    box(0, 0, 0.25, 10.1, 2.44, 1.08, ivory)
    box(0, 0, 0.34, 10.15, 2.46, 0.51, teal)
    box(0, 0, 0.93, 10.14, 2.46, 0.095, 0xf6a329)
    box(0, 0, 1.34, 10.05, 2.41, 1.45, glass)
    box(-0.05, 0, 2.8, 10.08, 2.49, 0.23, ivory)
    box(-1.45, 0, 3.04, 3.65, 1.74, 0.24, night ? 0x637480 : 0xb1babd)
    for (let j = 0; j < 7; j++) box(-2.99 + j * 0.46, 0, 3.29, 0.16, 1.28, 0.04, steel)
    box(2.45, 0, 3.04, 1.1, 1, 0.1, steel)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        const x = -4.15 + j * 1.28
        if (side === 1 && (Math.abs(x - frontDoor) < 1 || Math.abs(x - rearDoor) < 1)) continue
        box(
          x,
          side * 1.21,
          1.53,
          1.17,
          0.02,
          1.03,
          night ? (j % 3 ? 0xf5c678 : 0xba8e5b) : 0x385c70
        )
      }
      for (const x of [-3.13, 3.07]) {
        disk(x, side * 1.245, 0.53, 0.54, 0x16222c)
        disk(x, side * 1.255, 0.53, 0.27, 0x85949e)
      }
      box(4.87, side * 1.37, 2.17, 0.22, 0.3, 0.42, steel)
      const y = side * 0.87
      box(5.09, y, 0.58, 0.06, 0.44, 0.22, 0xfff8d7)
      if (night) {
        glow([5.25, y, 0.91], 1.38, 0.87, 0xfff4ce, 0.95)
        glow([8.1, y, 0.15], 4.2, 1.6, 0xffedbb, 0.45)
      }
      detail(1)
      box(-5.09, y, 0.64, 0.06, 0.29, 0.48, 0xf53618)
      if (night) glow([-5.21, y, 0.86], 1.05, 0.7, 0xff3322, 0.55)
      detail(0)
    }
    // 橘色點陣方向幕與前後雙扇車門。每站以一個 uniform 控制開合。
    for (let i = 0; i < 9; i++)
      box(5.04, (i - 4) * 0.19, 2.43, 0.035, 0.135, i % 3 ? 0.18 : 0.24, led)
    for (const x of [frontDoor, rearDoor]) {
      box(x, 1.235, 0.27, 1.42, 0.03, 2.39, 0x101e22)
      box(x, 1.28, 0.28, 1.39, 0.11, 0.1, led)
      for (const side of [-1, 1]) {
        detail(2 + s.index * 2 + (side === 1 ? 1 : 0))
        box(x + side * 0.34, 1.27, 0.39, 0.66, 0.045, 2.19, teal)
        box(x + side * 0.34, 1.3, 0.64, 0.54, 0.018, 1.79, night ? 0x8e7953 : glass)
      }
      detail(0)
    }
  }
  function scooter(id: number, color: number, parked?: Frame, detachable = false) {
    const at = parked ?? local
    glow(at(0, 0, 0.09), parked ? 0.74 : 1.42, parked ? 1.08 : 0.58, 0x14202d, 0.68)
    for (const x of [-0.66, 0.69]) {
      for (const side of [-1, 1]) disk(x, side * 0.1, 0.3, 0.29, 0x17222c, at)
      box(x, 0, 0.18, 0.28, 0.2, 0.29, steel, at)
    }
    box(-0.39, 0, 0.41, 1.03, 0.58, 0.42, color, at)
    box(-0.31, 0, 0.84, 0.88, 0.53, 0.12, 0x232d3a, at)
    box(0.51, 0, 0.36, 0.34, 0.54, 0.77, color, at)
    box(0.42, 0, 1.1, 0.18, 0.92, 0.1, steel, at)
    if (parked || detachable) {
      for (const side of [-1, 1]) {
        box(0.5, side * 0.35, 1.19, 0.06, 0.06, 0.19, steel, at)
        box(0.49, side * 0.38, 1.34, 0.095, 0.16, 0.11, 0x8099a4, at)
      }
      box(-0.94, 0, 0.43, 0.05, 0.32, 0.14, 0xd8d8cd, at)
      box(-0.94, 0, 0.66, 0.06, 0.32, 0.11, 0x8e2b28, at)
      box(0.7, 0, 0.94, 0.06, 0.25, 0.16, 0xabb1ab, at)
      if (detachable) {
        if (night) {
          detail(-1)
          glow([1.42, 0, 0.14], 2.32, 0.63, 0xffefc3, 0.71)
          glow([-0.98, 0, 0.74], 0.6, 0.42, 0xff3318, 0.7)
          detail(0)
        }
        return
      }
      quad(
        at(0, -0.1, 0.44),
        at(0, -0.36, 0.07),
        at(-0.12, -0.36, 0.07),
        at(-0.1, -0.1, 0.44),
        steel
      )
      if (id % 4 === 0) box(-0.73, 0, 0.96, 0.44, 0.55, 0.32, 0x293139, at)
      return
    }
    const jacket = [0x5583ac, 0xedd048, 0x676474, 0xdf6151, 0x549582][id % 5]
    box(-0.06, 0, 0.94, 0.4, 0.46, 0.56, jacket)
    for (const side of [-1, 1]) {
      box(0.08, side * 0.28, 0.47, 0.24, 0.16, 0.5, 0x253446)
      box(0.17, side * 0.285, 1.19, 0.5, 0.14, 0.13, jacket)
      box(0.52, side * 0.39, 1.24, 0.095, 0.13, 0.14, steel)
    }
    const helmet = id % 3 === 0 ? 0xe85043 : id % 3 === 1 ? 0xfff6df : 0x374353
    const ring = (r: number, z: number) =>
      Array.from({ length: 7 }, (_, i) =>
        local(0.03 + r * Math.cos((i * 6.283) / 7), r * Math.sin((i * 6.283) / 7), z)
      )
    const rim = ring(0.265, 1.71)
    strip(ring(0.21, 1.48), rim, helmet)
    cap(rim, [0.03, 0, 1.9], helmet)
    box(0.261, 0, 1.54, 0.09, 0.35, 0.16, glass)
    if (id % 4 === 0) box(-0.69, 0, 0.97, 0.55, 0.65, 0.5, 0xda5845)
    box(0.7, 0, 0.96, 0.08, 0.28, 0.17, 0xfff2cd)
    if (night) glow([1.42, 0, 0.14], 2.32, 0.63, 0xffefc3, 0.71)
    detail(1)
    box(-0.93, 0, 0.65, 0.09, 0.3, 0.14, 0xeb2916)
    if (night) glow([-0.98, 0, 0.74], 0.6, 0.42, 0xff3318, 0.7)
    detail(0)
  }
  return { stop, bus, scooter }
}
