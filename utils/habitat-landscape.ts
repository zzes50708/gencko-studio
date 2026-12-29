import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { branch, denX, earth } from './habitat-route'

type Surface = 'stone' | 'wood' | 'leaf' | 'earth'
const tau = Math.PI * 2
function grain(x: number, y: number, z: number) {
  return (
    Math.sin(x * 5 + y * 3 + Math.sin(z * 7)) * 0.4 +
    Math.cos(y * 6 + z * 5 - x * 2) * 0.28 +
    Math.sin(z * 16 - x * 11 + y * 7) * 0.115 +
    Math.cos(x * 28 + y * 19 + z * 21) * 0.071
  )
}
type Vertex = [number, number, number, number, number, number]
function surface(nx: number, ny: number, point: (u: number, v: number) => Vertex) {
  const g = new PlaneGeometry(1, 1, nx, ny)
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  const light = new Float32Array(p.count)
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i,
        [x, y, z, s, t, a] = point(i / nx, j / ny)
      p.setXYZ(k, x, y, z)
      uv.setXY(k, s, t)
      light[k] = Math.max(0.035, a)
    }
  g.computeVertexNormals()
  g.setAttribute('shade', new Float32BufferAttribute(light, 1))
  return g
}

// 依真正的沉木三角面建立高度表。每格約 1.25 mm，腳趾可直接取樣，
// 不必在手機上每幀對整座造景做射線檢測。底層通道與木面分開取高。
function makeWoodHeight(geometry: BufferGeometry) {
  const scale = 80,
    width = 6 * scale + 1
  const heights = new Float32Array(width * (3 * scale + 1))
  const p = geometry.getAttribute('position'),
    index = geometry.getIndex()!
  for (let k = 0; k < index.count; k += 3) {
    const a = index.getX(k),
      b = index.getX(k + 1),
      c = index.getX(k + 2)
    const x = (p.getX(a) + 3) * scale,
      z = (p.getZ(a) + 1.5) * scale
    const bx = (p.getX(b) - p.getX(a)) * scale,
      bz = (p.getZ(b) - p.getZ(a)) * scale
    const cx = (p.getX(c) - p.getX(a)) * scale,
      cz = (p.getZ(c) - p.getZ(a)) * scale
    const det = bx * cz - cx * bz
    if (Math.abs(det) < 1e-7) continue
    const right = Math.floor(x + Math.max(0, bx, cx))
    const bottom = Math.floor(z + Math.max(0, bz, cz))
    for (let j = Math.ceil(z + Math.min(0, bz, cz)); j <= bottom; j++) {
      for (let i = Math.ceil(x + Math.min(0, bx, cx)); i <= right; i++) {
        const u = ((i - x) * cz - (j - z) * cx) / det,
          v = ((j - z) * bx - (i - x) * bz) / det
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue
        const h = (1 - u - v) * p.getY(a) + u * p.getY(b) + v * p.getY(c)
        heights[j * width + i] = Math.max(h, heights[j * width + i])
      }
    }
  }
  return (x: number, z: number) => {
    const u = (x + 3) * scale,
      v = (z + 1.5) * scale
    if (u < 0 || v < 0 || u >= width - 1 || v >= 3 * scale) return 0
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      k = j * width + i
    // 木緣外是空氣，不能把洞頂和下方地面插值成一面斜坡。
    if (Math.min(heights[k], heights[k + 1], heights[k + width], heights[k + width + 1]) === 0)
      return heights[k + Math.round(a) + Math.round(b) * width]
    return (
      (1 - b) * ((1 - a) * heights[k] + a * heights[k + 1]) +
      b * ((1 - a) * heights[k + width] + a * heights[k + width + 1])
    )
  }
}

export function buildLandscape(
  small: boolean,
  deep: boolean,
  maps: Record<Exclude<Surface, 'leaf'>, MeshStandardMaterial>
) {
  const root = new Group(),
    w = small ? 2 : 3,
    dx = denX(small)
  const ground = (x: number, z: number) => (deep ? earth(x, z, small) : 0)
  let seed = 327613
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const batches = new Map<string, BufferGeometry[]>()
  const mats = new Map<string, MeshStandardMaterial>()
  const add = (geometry: BufferGeometry, key: Surface, tint: string, id = 'back') => {
    const label = id + '/' + key
    if (!batches.has(label)) {
      batches.set(label, [])
      const m = key === 'leaf' ? new MeshStandardMaterial({ roughness: 0.81 }) : maps[key].clone()
      m.color.set(0xffffff)
      m.side = DoubleSide
      m.vertexColors = true
      if (key === 'stone') {
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
           #include <map_fragment>
           float luma=dot(diffuseColor.rgb,vec3(.25,.63,.12));
           diffuseColor.rgb=mix(vec3(luma),diffuseColor.rgb,.14);
         `
          )
        }
      }
      mats.set(label, m)
    }
    const shade = geometry.getAttribute('shade'),
      c = new Color(tint)
    const values = new Float32BufferAttribute(new Float32Array(shade.count * 3), 3)
    for (let i = 0; i < shade.count; i++) {
      const value = shade.getX(i)
      values.setXYZ(i, c.r * value, c.g * value, c.b * value)
    }
    geometry.setAttribute('color', values)
    geometry.deleteAttribute('shade')
    batches.get(label)!.push(geometry)
  }
  // 手工布局、分層破面。每塊石頭的基部與背面較暗，接地縫隙保留深度。
  function stone(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    tint: string,
    id = 'back',
    detail = 1
  ) {
    const t = rand() * 91,
      tilt = (rand() - 0.5) * 0.57
    const rock = surface(detail ? 28 : 9, detail ? 13 : 5, (u, v) => {
      const a = u * tau,
        b = (v - 0.5) * Math.PI
      const sn = Math.sin(a),
        cs = Math.cos(a),
        h = Math.sin(b)
      const n = grain(cs * Math.cos(b) + t, h * 1.6, sn * Math.cos(b))
      const r = Math.cos(b) ** 0.69 * (1 + 0.217 * n + 0.097 * Math.sin(5 * a + t))
      const ax = r * cs,
        az = r * sn
      const yy = y + ry * (Math.sign(h) * Math.abs(h) ** 0.75 + 0.16 * n + ax * tilt)
      const rough = grain(ax * 3.46, h * 3.15, az * 3.5 + t)
      const bump = detail ? 0.044 * rough : 0
      return [
        x + rx * ax * (1 + bump),
        yy + ry * bump,
        z + rz * az * (1 + bump),
        t + ax * rx * 0.81 + az * rz * 0.31,
        yy * 1.16 - az * rz * 0.68,
        (0.89 + 0.36 * h + 0.41 * n + 0.35 * rough) * (0.75 + 0.25 * v)
      ]
    })
    add(rock, 'stone', tint, id)
  }
  // 地表起伏與行走高度共用。靠近岩洞、後壁和大石的底材較深。
  if (deep)
    add(
      surface(106, 62, (u, v) => {
        // 外圈向下包至底材側壁，避免地勢升高處露出縫隙。
        const edge = u === 0 || u === 1 || v === 0 || v === 1
        u = Math.min(1, Math.max(0, (u * 106 - 1) / 104))
        v = Math.min(1, Math.max(0, (v * 62 - 1) / 60))
        const x = (u - 0.5) * (w * 2 - 0.107),
          z = (v - 0.5) * 2.895
        const s = edge ? -0.013 : ground(x, z)
        const shade = 0.38 + 0.62 * Math.min(1, Math.max(0, 1 + z * 0.94))
        return [x, s, z, x * 0.65, z * 0.89, (1 + 0.23 * grain(x, z, s)) * shade]
      }),
      'earth',
      '#ecd8bd',
      'substrate'
    )
  // 斷裂的灰岩一路延伸到兩側，不遮擋前方水盆。
  const palette = ['#a89d8d', '#bab5ab', '#777774', '#85817b', '#cebfaa', '#8e8c87']
  const pick = () => palette[Math.floor(rand() * palette.length)]
  const high = small ? (deep ? 1.48 : 1.77) : deep ? 2.45 : 2.78
  // 留出一整面可見的灰色岩層，只在斷層下緣、兩側做起伏較大的突出部。
  for (const [x, y, rx, ry, depth] of [
    [-0.846, 0.51, 0.138, 0.369, 0.29],
    [-0.698, 0.55, 0.146, 0.24, 0.22],
    [-0.807, 0.81, 0.179, 0.139, 0.2],
    [-0.46, 0.503, 0.249, 0.163, 0.234],
    [-0.279, 0.59, 0.082, 0.126, 0.174],
    [0.57, 0.358, 0.27, 0.19, 0.2],
    [0.848, 0.51, 0.131, 0.303, 0.269],
    [0.872, 0.785, 0.092, 0.124, 0.2]
  ]) {
    stone(
      x * w,
      Math.max(y * high, high * 0.67),
      -1.265,
      rx * w,
      ry * high * 0.78,
      depth * 0.64,
      pick()
    )
  }
  // 不堵住入口。右側為主洞，寬缸在另一端留第二處遮蔽。
  for (const side of [-1, 1]) {
    const x = side * dx,
      cave = side > 0 || !small
    if (cave) {
      // 洞側留出守宮彎身時肘、膝和外側腳掌需要的空間。
      const h = small ? 0.63 : 0.73
      stone(x, h, -0.58, 0.69, 0.073, 0.67, '#cbbca5', 'hide')
      stone(x - 0.012, h + 0.06, -0.958, 0.571, 0.067, 0.334, '#8c8175', 'hide')
      for (const edge of [-1, 1]) {
        const px = x + edge * (small ? 0.691 : 0.74)
        stone(px, h * 0.42, -0.57, small ? 0.063 : 0.124, h * 0.62, 0.533, pick(), 'hide')
        stone(px, h * 0.78, -0.39, small ? 0.074 : 0.134, h * 0.251, 0.376, pick(), 'hide')
        stone(px, 0.124, -0.166, small ? 0.063 : 0.127, 0.174, 0.214, pick(), 'hide')
      }
      if (!deep) stone(x, -0.006, -0.537, 0.598, 0.007, 0.606, '#594639', 'hide')
    } else {
      stone(x, 0.231, -0.578, 0.478, 0.328, 0.54, '#8d857b')
    }
    const rim = w - 0.222
    stone(side * rim, 0.389, -0.816, 0.172, 0.416, 0.326, pick())
    stone(side * (rim - 0.1), 0.248, -0.721, 0.185, 0.299, 0.274, pick())
    if (!small) {
      stone(side * 2.779, 0.282, -0.157, 0.162, side > 0 ? 0.36 : 0.421, 0.402, '#bbb4a4')
      stone(side * 2.799, 0.21, 0.398, 0.132, 0.224, 0.239, '#dbd9d0')
      if (side > 0) {
        stone(2.617, 0.169, 0.898, 0.189, 0.206, 0.215, '#b7b6b4')
        stone(2.811, 0.212, 0.834, 0.115, 0.162, 0.217, '#dad6c6')
        stone(2.316, 0.08, 1.125, 0.128, 0.096, 0.136, '#cbc2b9')
      } else {
        stone(-2.72, 0.254, 0.153, 0.146, 0.398, 0.278, '#c8c9c5')
        stone(-2.683, 0.157, 0.566, 0.163, 0.209, 0.19, '#d4d2ca')
      }
    }
  }
  // 覆蓋樹皮的沉木，切面上方微平，側緣有順著纖維的紋脊。
  const trunk = branch(small)
  const center = new Vector3(),
    tangent = new Vector3()
  const timber = surface(184, 48, (u, v) => {
    trunk.getPointAt(u, center)
    trunk.getTangentAt(u, tangent)
    const a = v * tau
    const len = Math.hypot(tangent.x, tangent.z)
    const edge = Math.sin(a)
    const n =
      0.047 * Math.sin(12 * a + u * 17) +
      0.025 * Math.sin(23 * a - u * 68) +
      0.044 * grain(center.x, edge, center.z)
    const crown = Math.max(0, Math.cos(a))
    const r =
      (small ? 0.393 : 0.431) +
      (0.028 * Math.sin(u * 32) + 0.024 * Math.cos(u * 19) + 0.12 * n) * (1 - crown)
    const side = r * edge
    const slope = Math.cos(a)
    const cap = slope >= 0 ? 0.087 * (1 - slope) : 0.087 - 0.212 * slope
    const x = center.x - (side * tangent.z) / len,
      z = center.z + (side * tangent.x) / len
    const y =
      center.y +
      ground(center.x, center.z) * Math.max(0, 1 - center.y * 2) -
      cap +
      (0.029 + 0.186 * (1 - crown)) * n
    return [x, y, z, v * 1.45, u * 3.4, 0.71 + 0.36 * slope + 0.3 * n]
  })
  const woodHeight = makeWoodHeight(timber)
  add(timber, 'wood', '#9c8d78', 'back')
  // 側枝與木根使用彎曲、收尖的局部截面。
  function limb(pts: number[][], radius: number, tint = '#947152') {
    const curve = new CatmullRomCurve3(pts.map(([x, y, z]) => new Vector3(x, y, z)))
    const frames = curve.computeFrenetFrames(32, false)
    const p = new Vector3()
    add(
      surface(32, 14, (u, v) => {
        curve.getPointAt(u, p)
        const i = Math.round(u * 32),
          a = tau * v + 0.48 * Math.sin(u * 4)
        const r =
          radius *
          (1 - 0.966 * u) ** 0.69 *
          (1 + 0.083 * Math.sin(7 * a + u * 14) + 0.059 * Math.sin(3 * a + u * 4))
        p.addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(
          frames.binormals[i],
          Math.sin(a) * r
        )
        return [p.x, p.y, p.z, v * 0.67, u * 1.32, 0.76 + 0.13 * Math.sin(7 * a)]
      }),
      'wood',
      tint
    )
  }
  const k = small ? 0.62 : 1
  limb(
    [
      [-1.86 * k, 0.15, -1.164],
      [-1.65 * k, 0.64 * k, -1.173],
      [-1.5 * k, 1.22 * k, -1.083],
      [-0.79 * k, 1.52 * k, -1.041],
      [-0.55 * k, 1.9 * k, -1],
      [-0.08, 2.15 * k, -1.05]
    ],
    0.159 * k
  )
  limb(
    [
      [-1.28 * k, 1.39 * k, -0.88],
      [-1.1 * k, 1.71 * k, -0.97],
      [-1.34 * k, 1.99 * k, -0.9],
      [-1.71 * k, 2.11 * k, -0.72]
    ],
    0.089 * k
  )
  limb(
    [
      [-0.65 * k, 1.7 * k, -1],
      [-0.23 * k, 1.76 * k, -1.04],
      [0.19 * k, 1.69 * k, -0.825]
    ],
    0.064 * k
  )
  limb(
    [
      [0.98 * k, 0.68 * k, -1.16],
      [1.04 * k, 1.12 * k, -1.114],
      [1.73 * k, 1.54 * k, -0.99],
      [1.9 * k, 1.85 * k, -1]
    ],
    0.16 * k
  )
  limb(
    [
      [1.41 * k, 1.36 * k, -0.97],
      [1.73 * k, 1.33 * k, -0.83],
      [2.05 * k, 1.52 * k, -0.952]
    ],
    0.072 * k
  )
  limb(
    [
      [-0.61 * k, 0.773, -0.315],
      [-0.35 * k, 0.752, -0.083],
      [0.18 * k, 0.78, -0.033],
      [0.78 * k, 0.717, -0.135]
    ],
    0.077 * k,
    '#a38c75'
  )
  if (!small)
    limb(
      [
        [0, 0.83, -0.45],
        [0.066, 0.57, -0.116],
        [-0.042, 0.289, -0.16],
        [0.17, 0.054, -0.056]
      ],
      0.117
    )
  limb(
    [
      [-1.57 * k, 1.026 * k, -1.16],
      [-2.07 * k, 0.743 * k, -0.94],
      [-2.57 * k, 0.582 * k, -0.754],
      [-2.739 * k, 0.467 * k, -0.187]
    ],
    0.118 * k
  )
  // 空氣鳳梨的長葉往外捲，中央嫩葉直立。沿葉脈及葉緣做亮度變化。
  function tuft(x: number, y: number, z: number, r: number, count: number) {
    for (let j = 0; j < count; j++) {
      const t = j / count,
        a = j * 2.399 + 0.21 * rand(),
        l = (0.66 + 0.61 * rand()) * r
      const length = 0.178 + 0.84 * t,
        width = (0.055 + 0.132 * rand()) * l
      const curl = 0.51 + rand() * 0.86
      add(
        surface(4, 14, (u, v) => {
          const angle = a + 0.24 * Math.sin(v * 5 + a)
          const along = length * l * (v * 0.58 + v * v * 0.43)
          const across = (u - 0.5) * width * (1 - v ** 1.54)
          return [
            x + Math.cos(angle) * along - across * Math.sin(angle),
            y + l * ((1.31 - t * 0.42) * v - curl * t * v * v * v) + Math.abs(across) * 0.82,
            z + Math.sin(angle) * along + across * Math.cos(angle),
            u,
            v,
            (0.49 + 1.15 * Math.sin(v * 2.1)) *
              (1 + 0.32 * Math.abs(u - 0.5) + 0.17 * Math.cos(u * 7))
          ]
        }),
        'leaf',
        ['#6e7b46', '#a2a967', '#698153', '#a8ae76', '#66784b', '#b3b88b'][j % 6]
      )
    }
  }
  tuft(-1.53 * k, 1.14 * k, -1.012, 0.587 * k, 47)
  tuft(-1.994 * k, 1.03 * k, -0.98, 0.413 * k, 32)
  tuft(-2.46 * k, 0.802 * k, -0.773, 0.373 * k, 18)
  tuft(2.31 * k, 0.673 * k, -0.748, 0.559 * k, 34)
  if (!small) tuft(-0.16 * k, 0.075, 0.014, 0.415 * k, 28)
  if (!small) tuft(0.174 * k, 0.064, 0.028, 0.262 * k, 16)
  tuft(1.714 * k, 1.41 * k, -0.982, 0.48 * k, 28)
  tuft(0.045, 0.14, -0.775, 0.44 * k, 32)
  tuft(-w + 0.22, 0.35, -0.77, 0.46 * k, 24)
  if (!small) tuft(w - 0.21, 0.4, -0.64, 0.38, 24)
  // 石粒聚在岩腳與玻璃邊，主通道不堆高。
  for (let i = 0; i < 136; i++) {
    const side = rand() < 0.5 ? -1 : 1
    const x = side * (w - 0.14 - rand() ** 2 * (w - 0.19)),
      z = rand() < 0.61 ? 1.366 + rand() * 0.023 : -1.11 + rand() * 1.47
    const radius = 0.012 + rand() ** 4 * 0.045
    if (z < 1.29 && Math.abs(x) < w - 0.23) continue
    stone(
      x,
      ground(x, z) + 0.15 * radius,
      z,
      radius,
      radius * 0.62,
      radius * 0.75,
      pick(),
      'substrate',
      0
    )
  }
  // 每組材質與可選設備合成一個繪製批次。
  for (const [key, batch] of batches) {
    const geo = mergeGeometries(batch)
    const m = new Mesh(geo, mats.get(key)!)
    m.castShadow = !key.endsWith('earth')
    m.receiveShadow = true
    m.userData.partId = key.split('/')[0]
    root.add(m)
    batch.forEach((g) => g.dispose())
  }
  return {
    support: woodHeight,
    root,
    dispose() {
      for (const child of root.children) if (child instanceof Mesh) child.geometry.dispose()
      mats.forEach((m) => m.dispose())
      root.removeFromParent()
    }
  }
}
