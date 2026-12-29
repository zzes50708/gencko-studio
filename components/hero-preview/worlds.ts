import { DISPLAY_SCALE } from './opening'
import { specimenFrame, mirror } from './showroom'
import { socket } from './socket'
import { negatives } from './negatives'
import { monitor } from './monitor'
import { genome, scanner } from './instruments'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  MAP_COUNTIES,
  projectTaiwanCoordinate,
  preciseMapHospitals,
  normalizeMapCity,
  type MapHospital
} from '~/utils/hospitalMap'
import { disposeScene, createSurfaceTexture } from './gallery'

import { relief } from './relief'
const tau = Math.PI * 2
const metal = (color: string, roughness = 0.28) =>
  new T.MeshStandardMaterial({ color, roughness, metalness: 0.78 })
const light = (color: string, power = 1) =>
  new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) })

function mesh(parent: T.Group, shape: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
  const item = new T.Mesh(shape, material)
  item.position.set(x, y, z)
  parent.add(item)
  return item
}

function ring(parent: T.Group, r: number, tube: number, mat: T.Material, z = 0, arc = tau) {
  return mesh(parent, new T.TorusGeometry(r, tube, 12, 192, arc), mat, 0, 0, z)
}

function ticks(parent: T.Group, count: number, r: number, mat: T.Material) {
  const marks = new T.InstancedMesh(new T.BoxGeometry(0.013, 0.1, 0.018), mat, count)
  const marker = new T.Object3D()
  for (let i = 0; i < count; i++) {
    const angle = (tau * i) / count
    marker.rotation.z = angle
    marker.scale.y = i % 5 === 0 ? 1.8 : 0.55
    marker.position.set(-r * Math.sin(angle), r * Math.cos(angle), 0)
    marker.updateMatrix()
    marks.setMatrixAt(i, marker.matrix)
  }
  parent.add(marks)
  return marks
}

function inscription(
  parent: T.Group,
  text: string,
  w: number,
  x: number,
  y: number,
  z: number,
  color = '#fff4de'
) {
  const map = createSurfaceTexture(512, 128, (ctx) => {
    ctx.font = 'bold 88px Arial'
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.fillText(text, 256, 96, 500)
  })
  return mesh(
    parent,
    new T.PlaneGeometry(w, w / 4),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    x,
    y,
    z
  )
}

function pairing(compact: boolean) {
  const root = new T.Group(),
    board = new T.Group()
  const lift = socket(board)
  const helix = new T.Group()
  const updateGenome = genome(helix, compact)
  root.add(board, helix)
  const bronze = metal('#ffbb7c', 0.24),
    graphite = metal('#34231c', 0.32)
  const cyan = light('#ff6b23', 1.42)
  const slab = (w: number, h: number, d: number, z: number, m: T.Material) =>
    mesh(board, new RoundedBoxGeometry(w, h, d, 3, 0.105), m, 0, 0, z)
  slab(5.46, 6.22, 0.31, -0.38, graphite)
  slab(5.32, 6.08, 0.09, -0.14, bronze)
  slab(5.24, 6, 0.23, 0.04, graphite)
  slab(5.06, 5.82, 0.035, 0.19, cyan)
  slab(5.02, 5.78, 0.09, 0.24, metal('#1c0c07', 0.48))
  // 封裝兩側的金屬接腳、差分走線和移動訊號。
  const paths: T.Vector3[][] = []
  const n = 24
  const pins = new T.InstancedMesh(new T.BoxGeometry(0.49, 0.085, 0.095), bronze, n * 2)
  const pulse = new T.InstancedMesh(
    new T.BoxGeometry(0.105, 0.032, 0.034),
    light('#ffeed0', 2.15),
    n * 2
  )
  board.add(pins, pulse)
  const unit = new T.Object3D()
  for (const side of [-1, 1]) {
    const lines: T.Vector3[] = []
    for (let i = 0; i < n; i++) {
      const y = (i / (n - 1) - 0.5) * 5.42
      unit.position.set(side * 2.88, y, -0.21)
      unit.updateMatrix()
      pins.setMatrixAt(paths.length, unit.matrix)
      const bend = 3.26 + 0.18 * (i % 4)
      const dy = y * 0.76
      const points = [
        [3.04, y],
        [bend, y],
        [bend + Math.abs(dy), y + dy],
        [7.7, y + dy],
        [9.6, y + dy * 1.65]
      ].map(([x, v]) => new T.Vector3(side * x!, v!, -0.24))
      const path = new T.CurvePath<T.Vector3>()
      for (let k = 1; k < points.length; k++) {
        path.add(new T.LineCurve3(points[k - 1]!, points[k]!))
        lines.push(points[k - 1]!, points[k]!)
      }
      paths.push(Array.from({ length: 81 }, (_, j) => path.getPoint(j / 80)))
    }
    board.add(
      new T.LineSegments(
        new T.BufferGeometry().setFromPoints(lines).setAttribute(
          'color',
          new T.Float32BufferAttribute(
            lines.flatMap((p) => {
              const fade = 1 - T.MathUtils.smoothstep(Math.abs(p.x), 3.9, 9.6)
              return [fade, fade, fade]
            }),
            3
          )
        ),
        new T.LineBasicMaterial({
          vertexColors: true,
          color: side < 0 ? '#ff5a12' : '#efaa6b',
          transparent: true,
          opacity: 0.19,
          depthWrite: false
        })
      )
    )
  }
  const genotypes = ['Aa', 'aa', 'AA']
  const parents = [0, 0]
  const panel = createSurfaceTexture(1024, 1152, () => {})
  const scan = { value: -1 }
  const screen = mesh(
    board,
    new T.PlaneGeometry(4.96, 5.69),
    new T.MeshBasicMaterial({ map: panel }),
    0,
    0,
    0.295
  )
  screen.material.onBeforeCompile = (shader) => {
    shader.uniforms.scan = scan
    shader.fragmentShader =
      'uniform float scan;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb+=vec3(.72,.19,.035)*exp(-58.*abs(1.-vMapUv.y-scan));'
      )
  }
  const ctx = (panel.image as HTMLCanvasElement).getContext('2d')!
  const tiles = Array.from({ length: 4 }, (_, i) => {
    const tile = new T.Group()
    board.add(tile)
    tile.position.set(i % 2 ? 1.045 : -1.045, i < 2 ? 0.9 : -0.42, 0.38)
    mesh(tile, new RoundedBoxGeometry(2, 1.22, 0.18, 3, 0.085), graphite)
    const face = createSurfaceTexture(384, 240, () => {})
    mesh(tile, new T.PlaneGeometry(1.94, 1.16), new T.MeshBasicMaterial({ map: face }), 0, 0, 0.098)
    return { tile, face }
  })
  const amber = '#ffcd87',
    ice = '#ff742b',
    ivory = '#ffeacc'
  function calculate() {
    const [a, b] = parents.map((i) => genotypes[i]!) as [string, string]
    const outcomes = ['AA', 'Aa', 'aa']
    const counts = [0, 0, 0]
    ctx.fillStyle = '#12141b'
    ctx.fillRect(0, 0, 1024, 1152)
    ctx.textAlign = 'center'
    const label = (value: string, x: number, y: number, size: number, color: string) => {
      ctx.font = 'bold ' + size + 'px Consolas, monospace'
      ctx.fillStyle = color
      ctx.fillText(value, x, y)
    }
    label(a + '  ×  ' + b, 512, 148, 94, ivory)
    ctx.fillStyle = '#a64215'
    ctx.fillRect(100, 197, 824, 2)
    tiles.forEach(({ face }, i) => {
      const code = [a[i % 2]!, b[Math.floor(i / 2)]!].sort().join('')
      const id = outcomes.indexOf(code)
      counts[id] = counts[id]! + 1
      const cell = (face.image as HTMLCanvasElement).getContext('2d')!
      const hue = [amber, ice, ivory][id]!
      const grad = cell.createLinearGradient(0, 0, 384, 240)
      grad.addColorStop(0, hue + '55')
      grad.addColorStop(1, hue + '06')
      cell.fillStyle = '#190e0a'
      cell.fillRect(0, 0, 384, 240)
      cell.fillStyle = grad
      cell.fillRect(0, 0, 384, 240)
      cell.strokeStyle = hue + '99'
      cell.lineWidth = 4
      cell.strokeRect(1, 1, 382, 238)
      cell.fillStyle = hue
      cell.textAlign = 'center'
      cell.font = 'bold 126px Consolas, monospace'
      cell.fillText(code, 192, 159)
      cell.font = '30px Consolas, monospace'
      cell.fillText(i.toString(2).padStart(2, '0'), 44, 44)
      face.needsUpdate = true
    })
    outcomes.forEach((code, i) => {
      const y = 876 + i * 96
      const hue = [amber, ice, ivory][i]!
      label(code, 143, y, 62, hue)
      label(counts[i]! * 25 + '%', 846, y, 64, hue)
      for (let j = 0; j < 24; j++) {
        ctx.fillStyle = j < counts[i]! * 6 ? hue : '#422218'
        ctx.fillRect(230 + j * 20, y - 42, 15, 40)
      }
    })
    panel.needsUpdate = true
  }
  calculate()
  // 六個不重複的交配組合，兩個親本依次切換。
  const sequence = [
    [0, 0],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 2],
    [1, 1]
  ] as const
  let previous = 0
  return {
    root,
    animate(t: number) {
      lift(t)
      updateGenome(t)
      const step = Math.floor(t / 3.45) % sequence.length
      const started = Math.floor(t / 3.45) * 3.45
      if (previous !== step) {
        previous = step
        const [a, b] = sequence[step]!
        parents[0] = a
        parents[1] = b
        calculate()
      }
      scan.value = Math.min(2, (t - started) * 1.38)
      board.rotation.set(
        -0.24 + 0.18 * Math.sin(t * 0.46),
        0.21 + 0.34 * Math.sin(t * 0.56),
        -0.135 + 0.068 * Math.sin(t * 0.61)
      )
      board.position.y = 0.065 * Math.sin(t * 0.68)
      tiles.forEach(({ tile }, i) => {
        const dt = t - started - 0.105 - i * 0.073
        tile.position.z =
          0.425 +
          0.025 * Math.sin(t * 1.2 - i * 0.72) +
          (dt > 0 ? 0.72 * Math.sin(dt * 7) * Math.exp(-dt * 3) : 0)
      })
      paths.forEach((path, i) => {
        const u = (i * 0.618 + t * 0.38) % 1
        const at = (i < n ? 1 - u : u) * (path.length - 1)
        const k = Math.min(path.length - 2, Math.floor(at))
        unit.position.lerpVectors(path[k]!, path[k + 1]!, at - k)
        unit.scale.setScalar(0.06 + 0.94 * Math.sin(Math.PI * u))
        unit.updateMatrix()
        pulse.setMatrixAt(i, unit.matrix)
      })
      pulse.instanceMatrix.needsUpdate = true
    }
  }
}

// 從島嶼下方伸出的定位儀，扇形掃描與外側天線共用時間。
function locator(terrain: T.Group) {
  const axis = new T.Group()
  terrain.add(axis)
  axis.position.z = -1.28
  const copper = metal('#d19561', 0.27)
  const amber = light('#ff691d', 1.74)
  const scale = ticks(axis, 240, 6.57, copper)
  scale.scale.setScalar(1.03)
  for (let i = 0; i < 8; i++) {
    ring(axis, 6.43, 0.061, copper, -0.1, tau / 8 - 0.058).rotation.z = (i * tau) / 8
    ring(axis, 6.33, 0.012, amber, -0.1, tau / 8 - 0.21).rotation.z = (i * tau) / 8
  }
  const face = mesh(
    axis,
    new T.RingGeometry(0.018, 6.29, 144),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;void main(){
   float r=length(v),a=atan(v.y,v.x);
   float ray=fract(a/3.14159265);
   float trail=exp(-ray*8.);
   float circle=abs(fract(r*.8)-.5);
   float line=1.-smoothstep(.008,.024,circle);
   float sector=pow(abs(cos(a*12.)),80.);
   vec3 light=vec3(1.,.206,.032)*(.025+.21*trail+.9*exp(-ray*230.)+.13*line+.038*sector);
   gl_FragColor=vec4(light,smoothstep(1.,4.,r));
 }`
    })
  )
  return (t: number) => {
    face.rotation.z = -t * 0.54
    axis.rotation.z = t * 0.06
  }
}

function hospitals(compact: boolean) {
  const root = new T.Group(),
    terrain = new T.Group()
  const radar = locator(terrain)
  const sweepDial = scanner(terrain)
  const ecg = monitor(compact)
  root.add(terrain, ecg.root)
  terrain.rotation.set(-0.77, -0.24, -0.09)
  terrain.scale.setScalar(0.67)
  terrain.position.x = compact ? 0.02 : -0.27
  const edges: T.Vector3[] = [],
    shapes: T.Shape[] = []
  for (const county of MAP_COUNTIES) {
    for (const [outline, ...holes] of county.polygons) {
      if (!outline?.length) continue
      const pts = outline.map(([x, y]) => new T.Vector2(x, -y))
      const shape = new T.Shape(pts)
      for (const hole of holes)
        shape.holes.push(new T.Path(hole.map(([x, y]) => new T.Vector2(x, -y))))
      shapes.push(shape)
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length]!
        edges.push(new T.Vector3(a.x, a.y, 0.32), new T.Vector3(b.x, b.y, 0.32))
      })
    }
  }
  const block = new T.ExtrudeGeometry(shapes, { depth: 0.3, bevelEnabled: false })
  const surface = metal('#5b3123', 0.39)
  const { points, sweep } = relief(shapes, compact)
  terrain.add(points)
  mesh(terrain, block, surface)
  const borders = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(edges),
    new T.LineBasicMaterial({ color: '#ff924c' })
  )
  terrain.add(borders)
  const echo = borders.clone()
  echo.position.z = -0.62
  echo.material = new T.LineBasicMaterial({ color: '#773314' })
  terrain.add(echo)
  const amber = light('#ff7626', 2),
    white = light('#fff4cd', 1.5)
  const network = new T.Group()
  terrain.add(network)
  const signals: T.QuadraticBezierCurve3[] = []
  const beacons: T.Group[] = []
  let packets: T.InstancedMesh | undefined
  const unit = new T.Object3D()
  // 取自院所目錄的實際院址。離線時保留四區各一個核對點。
  const fallback = [
    { id: 1, city: '台北市', longitude: 121.5121234, latitude: 25.0631701 },
    { id: 33, city: '台中市', longitude: 120.6993232, latitude: 24.1464159 },
    { id: 58, city: '高雄市', longitude: 120.326095, latitude: 22.630432 },
    { id: 78, city: '台東縣', longitude: 121.1647317, latitude: 23.0493686 }
  ]
  function populate(rows: MapHospital[]) {
    disposeScene(network)
    network.clear()
    packets = undefined
    signals.length = beacons.length = 0
    const verified = preciseMapHospitals(rows)
    const sites = verified.length ? verified : fallback
    const pins = new T.InstancedMesh(
      new T.SphereGeometry(0.068, 10, 8),
      light('#ff7514', 2.4),
      sites.length
    )
    const cities = new Map<string, T.Vector3>()
    sites.forEach(({ city, latitude, longitude }, i) => {
      const [x, y] = projectTaiwanCoordinate(longitude!, latitude!)
      unit.position.set(x, -y, 1.02)
      unit.updateMatrix()
      pins.setMatrixAt(i, unit.matrix)
      const name = normalizeMapCity(city)
      if (!cities.has(name)) cities.set(name, unit.position.clone())
    })
    network.add(pins)
    const hubs = [...cities.entries()].sort((a, b) => b[1].y - a[1].y)
    const halos = new T.InstancedMesh(
      new T.TorusGeometry(0.22, 0.035, 6, 32),
      light('#ff630e', 3),
      hubs.length
    )
    network.add(halos)
    const links: T.Vector3[] = []
    function connect(a: T.Vector3, b: T.Vector3, bend: number) {
      const mid = a.clone().lerp(b, 0.5)
      mid.z += Math.min(3.2, 0.46 + a.distanceTo(b) * 0.52)
      mid.x += bend
      const path = new T.QuadraticBezierCurve3(a, mid, b)
      signals.push(path)
      const samples = path.getPoints(40)
      for (let k = 1; k < samples.length; k++) links.push(samples[k - 1]!, samples[k]!)
    }
    hubs.forEach(([name, point], i) => {
      unit.position.copy(point)
      unit.updateMatrix()
      halos.setMatrixAt(i, unit.matrix)
      if (i) connect(hubs[i - 1]![1], point, i % 2 ? 0.28 : -0.28)
      if (!['台北市', '台中市', '高雄市', '台東縣', '嘉義市'].includes(name)) return
      const pin = new T.Group()
      network.add(pin)
      pin.position.copy(point)
      const h = name === '台北市' ? 0.67 : 1.23
      mesh(pin, new T.CylinderGeometry(0.014, 0.014, h, 6), amber, 0, 0, h / 2).rotation.x =
        Math.PI / 2
      const cross = new T.Group()
      pin.add(cross)
      cross.position.z = h
      cross.rotation.x = 0.48
      mesh(cross, new T.BoxGeometry(0.38, 0.115, 0.065), white)
      mesh(cross, new T.BoxGeometry(0.115, 0.38, 0.065), white)
      ring(cross, 0.304, 0.034, amber)
      beacons.push(cross)
      const side = name === '台東縣' || name === '台北市' ? 1 : -1
      const label = inscription(cross, name.slice(0, 2), 1.96, side * 0.94, 0, 0.055)
      label.material.depthTest = false
      label.renderOrder = 2
    })
    for (const [a, b, bend] of [
      ['台北市', '台中市', -1.45],
      ['台中市', '高雄市', -1.18],
      ['台東縣', '台北市', 1.6],
      ['台中市', '台東縣', 0.82],
      ['高雄市', '台東縣', 0.36]
    ] as const) {
      const start = cities.get(a),
        end = cities.get(b)
      if (start && end) connect(start, end, bend)
    }
    if (links.length) {
      network.add(
        new T.LineSegments(
          new T.BufferGeometry().setFromPoints(links),
          new T.LineBasicMaterial({
            color: '#ff873c',
            transparent: true,
            opacity: 0.78,
            depthWrite: false
          })
        )
      )
      packets = new T.InstancedMesh(
        new T.SphereGeometry(0.054, 10, 8),
        light('#ffb449', 5),
        signals.length
      )
      packets.frustumCulled = false
      network.add(packets)
    }
  }
  const grid = new T.Group()
  grid.position.z = -0.95
  terrain.add(grid)
  const steel = light('#87401c')
  ticks(grid, 180, 5.85, steel)
  for (const r of [3, 4.5, 5.65]) ring(grid, r, 0.009, steel)
  return {
    root,
    populate,
    animate(t: number) {
      radar(t)
      sweepDial(t)
      ecg.update(t)
      terrain.rotation.y = -0.24 + 0.155 * Math.sin(0.54 * t)
      sweep.value = ((t * 1.6) % 14) - 7
      grid.rotation.z = t * 0.032
      if (packets) {
        for (let i = 0; i < signals.length; i++) {
          signals[i]!.getPoint((t * 0.32 + i * 0.37) % 1, unit.position)
          unit.updateMatrix()
          packets.setMatrixAt(i, unit.matrix)
        }
        packets.instanceMatrix.needsUpdate = true
      }
      beacons.forEach((cross, i) => {
        const phase = (t * 1.1 + beacons.length - i) % beacons.length
        cross.scale.setScalar(1 + 0.34 * Math.exp(-5 * (phase - 0.55) ** 2))
      })
    }
  }
}

// 在解碼時完成翻面，避免 WebGL 上傳展圖時同步轉換整張圖片。
function archivePhoto(url: string, decoded: T.Texture[]) {
  const map = new T.Texture()
  let disposed = false
  const fallback = () => {
    if (disposed) return
    new T.ImageLoader().load(url, (image) => {
      if (disposed) return
      map.image = image
      map.needsUpdate = true
      image
        .decode?.()
        .then(() => {
          if (!disposed) decoded.push(map)
        })
        .catch(() => {})
    })
  }
  const loader =
    typeof createImageBitmap === 'function' && !T.Cache.enabled
      ? new T.ImageBitmapLoader().setOptions({
          imageOrientation: 'flipY',
          premultiplyAlpha: 'none'
        })
      : null
  let bitmap: ImageBitmap | undefined
  map.addEventListener('dispose', () => {
    disposed = true
    loader?.abort()
    bitmap?.close()
  })
  if (loader) {
    loader.load(
      url,
      (image) => {
        if (disposed) return image.close()
        bitmap = image
        map.image = image
        map.needsUpdate = true
        decoded.push(map)
      },
      undefined,
      fallback
    )
  } else {
    fallback()
  }
  return map
}

function archive() {
  const root = new T.Group()
  const frame = metal('#cb976e')
  const photos: T.Texture[] = []
  const decoded: T.Texture[] = []
  const cards: T.Group[] = []
  const rails = new T.Group()
  rails.rotation.set(-1.19, 0.07, 0.26)
  rails.position.set(0, -1.67, -4.94)
  root.add(rails)
  const trim = light('#d47738', 1.1)
  ring(rails, 4.82, 0.012, trim)
  ring(rails, 5.04, 0.009, frame)
  ticks(rails, 120, 4.92, frame)
  const images = ['guide/fat-tailed-gecko', 'guide/leopard-gecko', 'home-gecko']

  images.forEach((path, i) => {
    const card = new T.Group()
    cards.push(card)
    root.add(card)
    const side = i - 1
    card.position.set(side * 4.72, Math.abs(side) * 0.26, side === 0 ? 1.16 : -0.85)
    card.rotation.set(-0.056, -side * 0.48, side * 0.112)
    const map = archivePhoto('/images/' + path + '.webp', decoded)
    map.colorSpace = T.SRGBColorSpace
    photos.push(map)
    map.anisotropy = 8
    map.generateMipmaps = true
    map.minFilter = T.LinearMipmapLinearFilter
    map.magFilter = T.LinearFilter
    specimenFrame(card, map, i)
  })
  const film = negatives(photos)
  root.add(film.root)
  const slots = cards.map((card) => card.position.clone())
  const rotations = cards.map((card) => card.quaternion.clone())
  return {
    root,
    decoded,
    animate(t: number, portrait = 0) {
      film.update(t)
      const period = 5.6
      const step = Math.floor(t / period) % 3
      const mix = T.MathUtils.smootherstep(t % period, period - 1.48, period)
      rails.rotation.z = t * 0.03
      cards.forEach((card, i) => {
        const from = (i + 3 - step) % 3,
          to = (from + 2) % 3
        card.position.lerpVectors(slots[from]!, slots[to]!, mix)
        card.position.x *= 1 - 0.21 * portrait
        const arc = Math.sin(Math.PI * mix)
        card.scale.setScalar(0.94 + 0.31 * T.MathUtils.smoothstep(card.position.z, -1.8, 1.36))

        card.position.y += 0.075 * Math.sin(t * 0.76 + i) + (from === 0 ? 0.65 : 0) * arc
        card.position.z += arc * (from === 0 ? -2.5 : from === 2 ? 1.06 : 0.38)
        card.quaternion.slerpQuaternions(rotations[from]!, rotations[to]!, mix)
        card.rotateY(-card.position.x * 0.063 * portrait)
      })
    }
  }
}

function podium(compact: boolean, shadow: T.Texture) {
  const root = new T.Group()
  const deck = new T.Group()
  root.add(deck)
  deck.rotation.x = -Math.PI / 2
  deck.position.y = -1.32
  const bronze = metal('#ae6a43'),
    obsidian = metal('#30333a', 0.36),
    strip = light('#ff6818', 3.4)
  for (const [r, z, h] of [
    [4.32, -0.48, 0.32],
    [4.16, -0.21, 0.24],
    [4.26, -0.055, 0.11]
  ] as const) {
    mesh(deck, new T.CylinderGeometry(r, r - 0.08, h, 128), obsidian, 0, 0, z).rotation.x =
      Math.PI / 2
    ring(deck, r, 0.034, bronze, z + h / 2)
  }
  ring(deck, 4.17, 0.037, strip, -0.1)
  ring(deck, 3.73, 0.012, strip, 0.012)
  const band = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.13, 0.29), bronze, 192)
  const tooth = new T.Object3D()
  for (let i = 0; i < band.count; i++) {
    const a = (i * tau) / band.count
    tooth.rotation.z = a
    tooth.position.set(-4.24 * Math.sin(a), 4.24 * Math.cos(a), -0.285)
    tooth.updateMatrix()
    band.setMatrixAt(i, tooth.matrix)
  }
  deck.add(band)
  const rimLight = light('#ff782b', 2.6)
  ring(deck, 4.33, 0.03, rimLight, -0.53)
  const base = new T.Group()
  base.scale.setScalar(0.69)
  base.position.z = 0.39
  deck.add(base)
  const scan = scanner(base, false)
  const glass = mirror(deck, compact)
  const gauge = new T.Group()
  gauge.position.z = 0.043
  deck.add(gauge)
  for (let i = 0; i < 4; i++) {
    const arc = ring(gauge, 4.55, 0.017, rimLight, 0, 1.04)
    arc.rotation.z = (i * Math.PI) / 2
  }
  const ruler = ticks(gauge, 200, 4.76, light('#ffddab', 1.6))
  ruler.position.z = -0.1
  // 將角度與分度線印在同一透明環面，跟隨外圈慢速旋轉。
  const dialMap = createSurfaceTexture(2048, 64, (c) => {
    c.textAlign = 'center'
    c.font = 'bold 25px Consolas'
    for (let i = 0; i < 12; i++) {
      const x = ((i + 0.5) * 2048) / 12
      c.fillStyle = i % 3 ? '#ffe0b5' : '#ff822f'
      c.fillRect(x - 1.5, 37, 3, 21)
      c.fillText(String(i * 30).padStart(3, '0') + '°', x, 29)
    }
  })
  const segments = 168
  const scaleRing = new T.RingGeometry(4.77, 5.38, segments, 1, Math.PI / 2 + Math.PI / 12)
  const uv = scaleRing.attributes.uv
  for (let k = 0; k < uv.count; k++)
    uv.setXY(k, 1 - (k % (segments + 1)) / segments, k > segments ? 1 : 0)
  mesh(
    gauge,
    scaleRing,
    new T.MeshBasicMaterial({ map: dialMap, transparent: true, depthWrite: false }),
    0,
    0,
    -0.1
  )
  const marks = ticks(deck, 160, 3.98, bronze)
  marks.position.z = 0.018
  mesh(
    deck,
    new T.PlaneGeometry(7.5 * DISPLAY_SCALE, 7.5 * DISPLAY_SCALE),
    new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }),
    0,
    0,
    0.026
  )
  obsidian.emissive.set('#1f1c21')
  return {
    root,
    dispose: () => glass.getRenderTarget().dispose(),
    turn(t: number) {
      return 0.2 + 0.67 * Math.sin(0.34 * t - 0.34) + 0.08 * Math.sin(0.67 * t)
    },
    animate(t: number) {
      scan(t)
      gauge.rotation.z = -t * 0.26
      deck.rotation.z = this.turn(t)
    }
  }
}

function iris() {
  const root = new T.Group()
  const gold = light('#ffac64', 1.6)
  ticks(root, 120, 4.9, gold).scale.setScalar(0.1)
  ring(root, 0.455, 0.0016, gold)
  for (let i = 0; i < 4; i++) ring(root, 0.54, 0.004, gold, 0, 0.43).rotation.z = (i * Math.PI) / 2
  // 以真實眼球所在位置當鏡頭軸心，兩層刻度有不同景深。
  const scale = new T.Group()
  root.add(scale)
  const copper = light('#ff772c', 1.75)
  const ivory = light('#ffe6b0', 1.25)
  const index = ticks(scale, 192, 4.94, ivory)
  index.scale.set(0.154, 0.154, 0.154)
  index.position.z = 0.026
  ring(scale, 0.718, 0.0018, copper)
  ring(scale, 0.794, 0.0012, ivory)
  for (let i = 0; i < 8; i++) {
    const sector = ring(scale, 0.739, 0.006, i % 2 ? copper : ivory, 0.006, i % 2 ? 0.17 : 0.47)
    sector.rotation.z = (i * tau) / 8
  }
  return {
    root,
    animate(t: number) {
      scale.rotation.z = -t * 0.146
      scale.scale.setScalar(1 + 0.04 * Math.cos(t * 1.35))
    }
  }
}
// 第一次看見或預熱時才建立該幕，避免首屏同步建立地圖、展卡與展台。
export function createWorlds(compact: boolean, parent: T.Group, shadow: T.Texture) {
  const roots: T.Group[] = []
  function lazy<W extends { root: T.Group }>(build: () => W) {
    let value: W | undefined
    return () => {
      if (!value) {
        value = build()
        value.root.visible = false
        roots.push(value.root)
        parent.add(value.root)
      }
      return value
    }
  }
  const get = [
    null,
    lazy(() => pairing(compact)),
    lazy(() => hospitals(compact)),
    lazy(iris),
    lazy(archive),
    lazy(() => podium(compact, shadow))
  ] as const
  function show(index: number) {
    const current = get[index]?.()
    for (const root of roots) root.visible = root === current?.root
    return current
  }
  return { get, show }
}
