import { CatmullRomCurve3, Vector3 } from 'three'

const smooth = (t: number) => {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}
export const denX = (small: boolean) => (small ? 0.61 : 1.04)
export const deck = (small: boolean) => (small ? 0.908 : 1.084)

// 前方保留平緩通道，背側逐漸堆高，岩洞內的地面較低。
export function earth(x: number, z: number, small: boolean) {
  const edge = smooth((Math.abs(x) - (small ? 1.34 : 2.16)) / 0.73)
  const back = smooth((-z - 0.44) / 0.98)
  return (
    0.016 +
    0.115 * back +
    0.092 * edge +
    0.055 * smooth((z + 0.2) / 1.55) * Math.exp(-((x + 0.21) ** 2) / 0.78) +
    (0.011 * Math.sin(x * 6 + z * 3) +
      0.009 * Math.cos(z * 8 - x * 3) +
      0.007 * Math.cos(x * 11 + z * 7)) *
      (0.6 + back)
  )
}

// 以同一條中心線建構沉木及足部路徑。中段跨過洞頂，兩端向前落到坡地。
export function branch(small: boolean) {
  const x = denX(small),
    y = deck(small),
    r = small ? 1.49 : 2.18
  // 轉折留在洞外，緩坡先從前方逐漸抬起。兩端保留四肢展開的寬度。
  const stations = [
    [x + 0.03, 0, 0.94],
    [x + (r - x) * 0.57, 0.006, 0.871],
    [r - (small ? 0.076 : 0.137), small ? 0.117 : 0.187, 0.625],
    [r, small ? 0.384 : 0.461, 0.246],
    [r - (small ? 0.102 : 0.138), small ? 0.767 : 0.728, -0.126],
    [x + (r - x) * 0.57, 0.944, -0.341],
    [x, 1, -0.426],
    [x * 0.41, 1.047, -0.389],
    [0, 1.034, -0.35],
    [-x * 0.58, 0.993, -0.397],
    [-x, 1, -0.45],
    [-x - (r - x) * 0.54, 0.964, -0.37],
    [-r + 0.153, 0.745, -0.126],
    [-r + 0.054, 0.399, 0.193],
    [-r + (small ? 0.202 : 0.148), 0.138, 0.532],
    [-x - (r - x) * 0.413, 0.005, 0.791],
    [-x - 0.03, 0, 0.94]
  ]
  return new CatmullRomCurve3(stations.map(([px, py, pz]) => new Vector3(px, py * y, pz)))
}

type Point = { pos: Vector3; s: number; high: boolean }
export function createRoute(small: boolean, natural: boolean, soil: boolean) {
  const x = denX(small),
    span = branch(small)
  const height = (u: number, v: number) => (soil ? earth(u, v, small) : 0)
  const points: Point[] = []
  const stops: { s: number; pause: number; activity: string }[] = []
  let distance = 0,
    dir = 1,
    last = '',
    visit = 0
  function append(pos: Vector3, high = false) {
    const p = points[points.length - 1]
    if (p) {
      const step = p.pos.distanceTo(pos)
      if (step < 1e-6) return
      distance += step
    }
    points.push({ pos, s: distance, high })
  }
  function ground(pairs: number[][]) {
    const curve = new CatmullRomCurve3(pairs.map(([a, b]) => new Vector3(dir * a, 0, b)))
    const n = Math.ceil(curve.getLength() * 65)
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n)
      p.y = height(p.x, p.z)
      append(p)
    }
  }
  function stop(activity: string, pause: number) {
    stops.push({ s: distance, activity, pause })
  }
  function climb(first = false) {
    ground([
      [0, 0.94],
      [0.38, 0.94],
      [x + 0.03, 0.94]
    ])
    for (let i = 0; i <= 440; i++) {
      const p = span.getPointAt(dir > 0 ? i / 440 : 1 - i / 440)
      p.y += height(p.x, p.z) * Math.max(0, 1 - 2 * p.y)
      append(p, true)
      if (i === 220 && !first) stop('攀上沉木', 2.1 + Math.random() * 2.2)
      if (i === 252 && first) stop('沉木上觀察', 0.72)
    }
    ground([
      [-x - 0.03, 0.94],
      [-0.34, 0.94],
      [0, 0.94]
    ])
  }
  function hide() {
    // 從洞口右側進，沿內壁蜷身，再從同一個洞口左側探頭。
    const a = natural ? x : small ? 0.92 : 1.76
    ground([
      [0, 0.94],
      [a * 0.47, 0.897],
      [a - 0.022, 0.751],
      [a + 0.14, 0.464],
      [a + 0.155, 0.045],
      [a + 0.271, -0.586],
      [a + 0.201, -0.754],
      [a, -0.837],
      [a - 0.201, -0.754],
      [a - 0.27, -0.518]
    ])
    stop('躲進躲避屋', 2.7 + Math.random() * 3)
    ground([
      [a - 0.27, -0.518],
      [a - 0.164, 0.01],
      [a - 0.171, 0.378]
    ])
    stop('探頭觀察', 0.52 + Math.random() * 0.94)
    ground([
      [a - 0.171, 0.378],
      [a - 0.245, 0.688],
      [a * 0.34, 0.889],
      [0, 0.94]
    ])
    dir = -dir
  }
  function investigate() {
    const end = small ? 1.04 : 1.53
    // 小造景缸的水盆和沉木限制橫向空間，轉身時向後多走一段，
    // 留足一整個身長再回到前緣，避免前腳踩到尚未離開的尾尖。
    if (natural && small) {
      ground([
        [0, 0.94],
        [0.36, 1.005],
        [0.592, 0.936],
        [0.655, 0.728]
      ])
      stop('停下探看', 1.1 + Math.random() * 1.85)
      ground([
        [0.655, 0.728],
        [0.571, 0.442],
        [0.339, 0.325],
        [0.104, 0.397],
        [0.096, 0.741],
        [0, 0.94]
      ])
      dir = -dir
      return
    }
    const far = natural ? 1.17 : end
    ground([
      [0, 0.94],
      [far * 0.44, 0.99],
      [far - 0.335, 1.025],
      [far, 0.728]
    ])
    stop('停下探看', 1.1 + Math.random() * 1.85)
    ground([
      [far, 0.728],
      [far - 0.173, 0.447],
      [far * 0.65, 0.445],
      [far * 0.37, 0.534],
      [far * 0.24, 0.826],
      [0, 0.94]
    ])
    dir = -dir
  }
  if (natural) {
    climb(true)
    last = 'wood'
  } else {
    // 從朝向暖側的姿勢開始，為尾部預留一段已走過的路。
    ground([
      [-1.18, -0.22],
      [-1.34, 0.15],
      [-1.16, 0.662],
      [-0.66, 0.94],
      [0, 0.94]
    ])
    stop('觀察環境', 0.24)
  }
  function plan() {
    const canHide = dir > 0 || (!small && natural)
    const choices: string[] = []
    if (natural && last !== 'wood') choices.push('wood')
    if (canHide && last !== 'hide') choices.push('hide')
    if (last !== 'look') choices.push('look')
    let action = choices[Math.floor(Math.random() * choices.length)] ?? 'look'
    if (visit === 0) action = 'hide'
    else if (visit === 1 && natural) action = 'wood'
    else if (!natural && dir > 0 && last !== 'hide') action = 'hide'
    else if (!natural) action = 'look'
    if (action === 'hide') hide()
    else if (action === 'wood') climb()
    else investigate()
    last = action
    visit++
  }
  let cursor = 0
  // 用固定弧長量切線。轉彎和不同密度的路段交界處，腳掌方向也必須連續。
  const behind = new Vector3(),
    ahead = new Vector3()
  function locate(s: number, out: Vector3) {
    let low = 0,
      hi = points.length - 1
    while (hi - low > 1) {
      const mid = (hi + low) >> 1
      if (points[mid].s < s) low = mid
      else hi = mid
    }
    const p = points[low],
      q = points[hi]
    out.lerpVectors(p.pos, q.pos, Math.min(1, Math.max(0, (s - p.s) / (q.s - p.s))))
    return p.high || q.high
  }
  function sample(
    s: number,
    lateral: number,
    out: Vector3,
    woodHeight?: (x: number, z: number) => number
  ) {
    const high = locate(s, out)
    locate(s - 0.135, behind)
    locate(s + 0.135, ahead)
    const theta = Math.atan2(ahead.z - behind.z, ahead.x - behind.x)
    out.x -= lateral * Math.sin(theta)
    out.z += lateral * Math.cos(theta)
    if (high)
      out.y = Math.max(
        height(out.x, out.z),
        woodHeight ? woodHeight(out.x, out.z) : out.y - 0.038 * (lateral / 0.33) ** 2
      )
    else out.y = height(out.x, out.z)
    return theta
  }
  // 在兩次停留之間完成整數步，腳掌在停下時均位於支撐期。
  let start = stops[0].s,
    elapsed = 0,
    steps = 0,
    progress = 0,
    step = 0.42,
    previousStep = step,
    period = 1
  const state = { s: start, step, phase: 0, rest: 1, activity: stops[0].activity }
  function next() {
    const old = stops.shift()!
    start = old.s
    if (!stops.length) plan()
    const run = stops[0].s - start
    steps = Math.max(1, Math.round(run / 0.406))
    previousStep = step
    step = run / steps
    period = run / (0.64 + Math.random() * 0.12) + 0.5
    progress = 0
    // 僅保留尾端仍會用到的軌跡。
    while (cursor < points.length - 2 && points[cursor + 1].s < start - 2.6) cursor++
    if (cursor > 0) {
      points.splice(0, cursor)
      cursor = 0
    }
  }
  function advance(dt: number) {
    elapsed += dt
    if (elapsed >= (steps ? period : 0) + stops[0].pause) {
      elapsed = 0
      next()
    }
    const u = steps ? Math.min(1, elapsed / period) : 1
    const r = Math.min(0.24, 0.39 / period)
    progress =
      (u < r ? (u * u) / (2 * r) : u > 1 - r ? 1 - r - (1 - u) ** 2 / (2 * r) : u - r / 2) / (1 - r)
    state.step = previousStep + (step - previousStep) * smooth(u / r)
    state.phase = progress * steps
    state.s = start + state.phase * step
    state.rest = 1 - smooth(u / r) + (1 - smooth((1 - u) / r))
    // 起步第一格仍停在上一個地點，開始移動後才更新目標。
    if (u > 0) state.activity = stops[0].activity
  }
  return { sample, advance, state, height }
}
