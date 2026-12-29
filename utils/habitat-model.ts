import { buildLandscape } from './habitat-landscape'
import { denX, earth } from './habitat-route'
import {
  TextureLoader,
  RepeatWrapping,
  type Texture,
  Box3,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  ShadowMaterial,
  Shape,
  SRGBColorSpace,
  TubeGeometry,
  Vector2,
  Vector3
} from 'three'
import { createWalker } from './habitat-gecko'
import {
  HABITAT_SIZES,
  habitatLayout,
  type HabitatConfig,
  type HabitatPartId
} from './habitat-parts'

/** 依使用者示意圖手工重建；模型單位為相對比例，不宣稱實測尺寸。 */
export function createHabitatModel(invalidate: () => void, mobile: boolean) {
  const root = new Group()
  root.name = 'GenckoHabitat'
  const selectable: { mesh: Mesh; id: HabitatPartId }[] = []
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<MeshStandardMaterial | LineBasicMaterial | ShadowMaterial>()
  const textures: Texture[] = []
  let disposed = false
  const loader = new TextureLoader()
  // Poly Haven CC0 掃描材質，以本機 WebP 提供。來源見 surfaces/SOURCES.md。
  function surface(asset: string, kind = 'Diffuse') {
    const texture = loader.load('/images/care/surfaces/' + asset + '-' + kind + '.webp', () => {
      if (!disposed) invalidate()
    })
    if (kind === 'Diffuse') texture.colorSpace = SRGBColorSpace
    texture.wrapS = texture.wrapT = RepeatWrapping
    textures.push(texture)
    return texture
  }
  const material = (color: string, extra: Record<string, unknown> = {}) => {
    const mat = new MeshStandardMaterial({ color, roughness: 0.55, ...extra })
    materials.add(mat)
    return mat
  }
  const mesh = (
    geometry: BufferGeometry,
    mat: MeshStandardMaterial,
    position: number[],
    id?: HabitatPartId,
    parent = root
  ) => {
    geometries.add(geometry)
    const obj = new Mesh(geometry, mat)
    obj.position.set(position[0], position[1], position[2])
    obj.castShadow = !mat.transparent
    obj.receiveShadow = true
    if (id) {
      obj.userData.partId = id
      obj.name = id
      selectable.push({ mesh: obj, id })
    }
    parent.add(obj)
    return obj
  }
  const box = (
    size: number[],
    position: number[],
    mat: MeshStandardMaterial,
    id?: HabitatPartId,
    parent = root
  ) => mesh(new BoxGeometry(size[0], size[1], size[2]), mat, position, id, parent)
  const tube = (
    points: number[][],
    radius: number,
    mat: MeshStandardMaterial,
    id?: HabitatPartId,
    parent = root
  ) =>
    mesh(
      new TubeGeometry(
        new CatmullRomCurve3(points.map((p) => new Vector3(...(p as [number, number, number])))),
        36,
        radius,
        8,
        false
      ),
      mat,
      [0, 0, 0],
      id,
      parent
    )

  const frame = material('#69706b', { metalness: 0.3, roughness: 0.3 })
  const glass = material('#b9d9e4', {
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    side: DoubleSide,
    roughness: 0.12
  })
  // 固定紋理種子，切換底材或重新進入時保留同一片地表。
  let seed = 137
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function floorMaterial(soil: boolean) {
    const tile = document.createElement('canvas')
    tile.width = 512
    tile.height = 256
    const c = tile.getContext('2d')!
    c.fillStyle = soil ? '#4b2616' : '#fffef7'
    c.fillRect(0, 0, 512, 256)
    if (soil) {
      for (let i = 0; i < 44000; i++) {
        const x = random() * 512,
          y = random() * 256,
          angle = random() * Math.PI * 2
        const len = random() ** 5 * 16 + 1
        c.strokeStyle = ['#2d170fc9', '#c27d4375', '#5b301e', '#a7582f90', '#e7ad6970'][i % 5]!
        c.lineWidth = 0.35 + random() * 1.05
        c.beginPath()
        c.moveTo(x, y)
        c.quadraticCurveTo(
          x + Math.cos(angle + 0.46) * len * 0.5,
          y + Math.sin(angle + 0.46) * len * 0.5,
          x + Math.cos(angle) * len,
          y + Math.sin(angle) * len
        )
        c.stroke()
      }
    } else {
      c.fillStyle = '#b1ada2'
      for (let x = 0; x < 512; x += 8)
        for (let y = 0; y < 256; y += 8) {
          c.beginPath()
          c.arc(x + (y % 16) / 2, y, 1.2, 0, Math.PI * 2)
          c.fill()
        }
      c.fillStyle = '#cac5ba'
      c.fillRect(254, 0, 2, 256)
    }
    const map = new CanvasTexture(tile)
    if (soil) map.wrapS = map.wrapT = RepeatWrapping
    map.colorSpace = SRGBColorSpace
    textures.push(map)
    return material('#ffffff', {
      map,
      bumpMap: map,
      bumpScale: soil ? 0.035 : 0.006,
      roughness: 0.98
    })
  }
  const paper = floorMaterial(false)
  const soil = floorMaterial(true)
  const bowlMat = material('#ddd4c0', { roughness: 0.3 })
  const waterMat = material('#9ab9b9', { roughness: 0.14, metalness: 0.1 })
  const rubber = material('#3d4141', { roughness: 0.88 })
  const wireMat = material('#555855', { roughness: 0.8 })

  // 透明箱體；玻璃不攔截點擊，讓箱內設備可直接選取。
  box([6.4, 0.14, 4.05], [0, 0, 0], frame, 'tank')
  const floor = box([1, 1, 1], [0, 0, 0], paper, 'substrate')
  const panels = [
    box([6.4, 2.6, 0.035], [0, 1.37, -2], glass),
    box([0.035, 2.6, 4.0], [-3.18, 1.37, 0], glass),
    box([0.035, 2.6, 4.0], [3.18, 1.37, 0], glass),
    box(
      [6.4, 2.6, 0.025],
      [0, 1.37, 2],
      material('#d2e8eb', { transparent: true, opacity: 0.035, depthWrite: false }),
      undefined
    )
  ]
  for (const panel of panels) {
    panel.raycast = () => {}
    const edgeGeometry = new EdgesGeometry(panel.geometry)
    geometries.add(edgeGeometry)
    const edgeMaterial = new LineBasicMaterial({
      color: '#9bbac5',
      transparent: true,
      opacity: 0.5
    })
    materials.add(edgeMaterial)
    const edges = new LineSegments(edgeGeometry, edgeMaterial)
    edges.raycast = () => {}
    panel.add(edges)
  }
  for (const x of [-3.18, 3.18])
    for (const z of [-2, 2]) box([0.038, 2.62, 0.038], [x, 1.37, z], frame, 'tank')
  for (const z of [-2, 2]) box([6.42, 0.055, 0.05], [0, 2.69, z], frame, 'tank')
  for (const x of [-3.18, 3.18]) box([0.05, 0.055, 4], [x, 2.69, 0], frame, 'tank')

  // 頂蓋為真正開孔的幾何，不是貼在表面的白色圖案。
  const lid = new Group()
  root.add(lid)
  const lidShape = new Shape()
  lidShape.moveTo(-3.25, -2.08)
  lidShape.lineTo(3.25, -2.08)
  lidShape.lineTo(3.25, 2.08)
  lidShape.lineTo(-3.25, 2.08)
  lidShape.closePath()
  for (let x = -2.8; x <= 2.81; x += 0.56)
    for (let y = -1.65; y <= 1.66; y += 0.54) {
      const hole = new Path()
      hole.absellipse(x, y, 0.068, 0.15, 0, Math.PI * 2, true)
      lidShape.holes.push(hole)
    }
  const lidMesh = mesh(
    new ExtrudeGeometry(lidShape, { depth: 0.065, bevelEnabled: false, curveSegments: 8 }),
    material('#aeb3b1', { metalness: 0.38, roughness: 0.5 }),
    [0, 2.75, 0],
    'tank',
    lid
  )
  lidMesh.rotation.x = -Math.PI / 2

  const shell = new Group()
  for (const obj of [...root.children]) if (obj !== floor) shell.add(obj)
  root.add(shell)
  // 保留器皿尺寸，位置隨箱體長寬和地表高度更新。
  const drinking = new Group()
  root.add(drinking)
  const bowlProfile = [
    new Vector2(0, 0),
    new Vector2(0.49, 0),
    new Vector2(0.61, 0.06),
    new Vector2(0.66, 0.25),
    new Vector2(0.63, 0.29),
    new Vector2(0.57, 0.27),
    new Vector2(0.51, 0.12),
    new Vector2(0, 0.12)
  ]
  mesh(new LatheGeometry(bowlProfile, 48), bowlMat, [-2, 0.13, 1.05], 'water')
  mesh(new CylinderGeometry(0.555, 0.555, 0.018, 48), waterMat, [-2, 0.32, 1.05], 'water')
  for (const obj of [...root.children]) if (obj.userData.partId === 'water') drinking.add(obj)
  const pad = new Group()
  // 加熱墊在箱外下方。
  box([2.65, 0.1, 2.65], [2.12, -0.18, 0.62], rubber, 'heat')
  const matLine = material('#666863', { roughness: 0.85 })
  for (let i = 0; i < 13; i++)
    box([2.37, 0.012, 0.022], [2.12, -0.123, -0.49 + i * 0.18], matLine, 'heat')
  tube(
    [
      [2.6, -0.16, 1.98],
      [3.1, -0.15, 2.2],
      [4.1, -0.13, 2.25],
      [4.65, 0.05, 1.6]
    ],
    0.036,
    wireMat.clone(),
    'heat'
  )
  for (const obj of [...root.children]) if (obj.userData.partId === 'heat') pad.add(obj)
  const thermometer = new Group()
  thermometer.position.set(4.03, 0.35, 0.65)
  thermometer.rotation.y = -0.2
  root.add(thermometer)
  box(
    [1.2, 0.66, 0.2],
    [0, 0, 0],
    material('#272c2b', { roughness: 0.45 }),
    'thermometer',
    thermometer
  )
  const display = document.createElement('canvas')
  display.width = 512
  display.height = 256
  const ctx = display.getContext('2d')!
  ctx.fillStyle = '#b7c1b5'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#23302c'
  ctx.font = 'bold 142px monospace'
  ctx.fillText('32.0', 22, 179)
  ctx.font = '48px sans-serif'
  ctx.fillText('°C', 397, 177)
  const screenTexture = new CanvasTexture(display)
  screenTexture.colorSpace = SRGBColorSpace
  textures.push(screenTexture)
  box(
    [1.04, 0.49, 0.012],
    [0, 0, 0.108],
    material('#ffffff', { map: screenTexture, roughness: 0.8 }),
    'thermometer',
    thermometer
  )
  const probe = mesh(
    new CylinderGeometry(0.053, 0.053, 0.42, 12),
    material('#afb7b5', { metalness: 0.65 }),
    [0, 0, 0],
    'thermometer'
  )
  probe.rotation.z = Math.PI / 2
  const cable = tube(
    [
      [0, 0, 0],
      [0, 1, 0]
    ],
    0.021,
    wireMat,
    'thermometer'
  )
  const trim = material('#4b4541')
  box([6.45, 0.11, 4.1], [0, -0.07, 0], trim, 'tank')
  for (const z of [-2, 2]) box([6.45, 0.08, 0.075], [0, 2.71, z], trim, 'tank')
  for (const obj of [...root.children]) if (obj.userData.partId === 'tank') shell.add(obj)
  const walker = createWalker(() => {
    if (!disposed) invalidate()
  }, mobile)
  const rock = material('#d7c6ac', {
    map: surface('rock_face_03'),
    normalMap: surface('rock_face_03', 'nor_gl'),
    side: DoubleSide,
    roughness: 0.97
  })
  const bark = material('#b59673', {
    map: surface('bark_brown_01'),
    normalMap: surface('bark_brown_01', 'nor_gl'),
    side: DoubleSide
  })
  const wall = material('#dbe0e8', {
    map: surface('cliff_side'),
    normalMap: surface('cliff_side', 'nor_gl'),
    displacementMap: surface('cliff_side', 'Displacement'),
    displacementScale: 0.15,
    roughness: 1
  })
  // 將岩層的漫反射轉成中性灰，保留法線和凹凸細節。
  function shale(mat: MeshStandardMaterial) {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        float rockLight = dot(diffuseColor.rgb, vec3(.299,.587,.114));
        diffuseColor.rgb = vec3(.89,.945,1.0) * (rockLight * 1.08 + .017);
      `
      )
    }
    return mat
  }
  shale(wall)
  const plain = material('#93989f', { roughness: 1 })
  const backing = box([1, 1, 0.062], [0, 0, 0], plain, 'back')
  const cliff = mesh(new PlaneGeometry(1, 1, 96, 52), wall, [0, 0, 0], 'back')
  cliff.castShadow = false
  // 用帶有門洞的連續曲面做濕躲，內部為中空，頂部為可拆式淺水盤。
  const den = new Group()
  const cork = new Group()
  let landscape: ReturnType<typeof buildLandscape> | undefined
  root.add(den, cork)
  function grid(
    nx: number,
    ny: number,
    point: (u: number, v: number) => number[],
    skip?: (u: number, v: number) => boolean
  ) {
    const geo = new PlaneGeometry(1, 1, nx, ny)
    const pos = geo.getAttribute('position')
    const idx: number[] = []
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const k = j * (nx + 1) + i
        const [x, y, z] = point(i / nx, j / ny)
        pos.setXYZ(k, x, y, z)
        if (i < nx && j < ny && !skip?.((i + 0.5) / nx, (j + 0.5) / ny))
          idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2)
      }
    geo.setIndex(idx)
    geo.computeVertexNormals()
    return geo
  }
  const ceramic = material('#9d6546', { side: DoubleSide, roughness: 0.84 })
  const interior = material('#39231a', { side: DoubleSide, roughness: 0.98 })
  // 洞口沿橢圓兩側逐層收合。
  function shellPoint(u: number, v: number, inside = false) {
    const gap = 0.849 * Math.sqrt(Math.max(0, 1 - (Math.max(0, 0.6 - v) / 0.25) ** 2))
    const a = gap + u * (2 * Math.PI - gap * 2)
    const r = (inside ? 0.922 : 1) * (0.67 + 0.33 * Math.sin(Math.pow(v, 0.64) * 1.94))
    const noise = 1 + 0.026 * Math.sin(9 * a + 3 * v) + 0.018 * Math.sin(17 * a - v * 3)
    return [0.81 * r * Math.sin(a) * noise, 0.77 * (1 - v), 0.605 * r * Math.cos(a) * noise]
  }
  mesh(grid(84, 32, shellPoint), ceramic, [0, 0, 0], 'hide', den)
  mesh(
    grid(64, 28, (u, v) => shellPoint(u, v, true)),
    interior,
    [0, 0, 0],
    'hide',
    den
  )
  for (const side of [0, 1])
    mesh(
      grid(1, 32, (u, v) => {
        const [x, y, z] = shellPoint(side, v)
        return [x * (1 - u * 0.079), y, z * (1 - u * 0.079)]
      }),
      ceramic,
      [0, 0, 0],
      'hide',
      den
    )
  const rim = mesh(
    new LatheGeometry(
      [
        [0, 0],
        [0.54, 0],
        [0.566, 0.025],
        [0.56, 0.105],
        [0.51, 0.1],
        [0.473, 0.046],
        [0, 0.046]
      ].map(([x, y]) => new Vector2(x, y)),
      60
    ),
    ceramic,
    [0, 0.76, 0],
    'hide',
    den
  )
  rim.scale.z = 0.76
  const pool = mesh(
    new CylinderGeometry(0.46, 0.46, 0.01, 48),
    material('#807767', { roughness: 0.17 }),
    [0, 0.82, 0],
    'hide',
    den
  )
  pool.scale.z = 0.76
  const dark = material('#39271f')
  mesh(new CylinderGeometry(0.774, 0.767, 0.012, 60), dark, [0, -0.005, 0], 'hide', den).scale.z =
    0.76
  // 第二個躲避處使用中空的半截軟木，前後貫通。
  const arch = (u: number, v: number, inner = false) => {
    const a = u * Math.PI,
      r = (inner ? 0.425 : 0.518) + 0.019 * Math.sin(a * 14 + v) + 0.014 * Math.sin(a * 39 + v * 7)
    return [r * Math.cos(a), r * Math.sin(a), 1.1 * (0.5 - v) + 0.023 * Math.cos(a * 8)]
  }
  mesh(grid(56, 15, arch), bark, [0, 0, 0], 'hide', cork)
  mesh(
    grid(56, 12, (u, v) => arch(u, v, true)),
    interior,
    [0, 0, 0],
    'hide',
    cork
  )
  for (const z of [0, 1])
    mesh(
      grid(56, 1, (u, v) => arch(u, z, v > 0)),
      bark,
      [0, 0, 0],
      'hide',
      cork
    )
  // 接觸陰影平面，不增加場景裝飾。
  const groundGeometry = new PlaneGeometry(200, 200)
  const groundMaterial = new ShadowMaterial({ opacity: 0.18, color: '#514e47' })
  geometries.add(groundGeometry)
  materials.add(groundMaterial)
  const ground = new Mesh(groundGeometry, groundMaterial)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.28
  ground.receiveShadow = true
  root.add(ground)
  ground.castShadow = false
  ground.raycast = () => {}

  // clone 的材質亦納入釋放清單。
  root.traverse((obj) => {
    if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial)
      materials.add(obj.material)
  })
  const setSelected = (id: HabitatPartId) => {
    // 同一設備可能共用材質；先清空，再標出被選中的設備。
    for (const mat of materials)
      if (mat instanceof MeshStandardMaterial && !mat.emissiveMap) {
        mat.emissive.set('#000000')
        mat.emissiveIntensity = 0
      }
    for (const entry of selectable)
      if (entry.id === id) {
        const mat = entry.mesh.material as MeshStandardMaterial
        mat.emissive.set('#ff5315')
        mat.emissiveIntensity =
          id === 'tank' || (mat.map && mat !== floor.material) || mat === waterMat ? 0 : 0.48
      }
  }
  // 箱體與設備一起上移，露出底部的加熱墊。
  const enclosure = new Group()
  for (const child of [...root.children]) {
    if (child !== ground && child.userData.partId !== 'heat') enclosure.add(child)
  }
  root.add(enclosure, pad)
  enclosure.add(walker.root)
  // 缸體四角決定螢幕的懸浮高度，後緣中點決定左右透視比例。
  const screenAnchors = Array.from({ length: 5 }, () => new Vector3())
  // 分別保留箱體和外接設備的邊界，避免把缸外的空角、陰影平面也算進取景。
  const framePoints: Vector3[] = []
  function updateFramePoints() {
    root.updateMatrixWorld(true)
    framePoints.length = 0
    const bounds = new Box3()
    for (const part of [shell, pad, thermometer, cable]) {
      bounds.setFromObject(part)
      if (part !== pad) bounds.translate(enclosure.position.clone().negate())
      for (const x of [bounds.min.x, bounds.max.x])
        for (const y of [bounds.min.y, bounds.max.y])
          for (const z of [bounds.min.z, bounds.max.z]) framePoints.push(new Vector3(x, y, z))
    }
  }
  const anchors: Record<HabitatPartId, Vector3> = {
    tank: new Vector3(),
    substrate: new Vector3(),
    water: new Vector3(),
    back: new Vector3(),
    hide: new Vector3(),
    heat: new Vector3(),
    thermometer: new Vector3()
  }
  function configure(config: HabitatConfig) {
    const [length, width, height] = HABITAT_SIZES[config.size]
    // 每單位 10 cm。僅縮放玻璃外殼，器皿和守宮按原尺寸移位。
    const l = length / 10,
      w = width / 10,
      h = height / 10
    const { natural, small, soil: deep, waterX: wx, waterZ: z } = habitatLayout(config)
    const base = deep ? 0.46 : 0.12
    shell.scale.set(l / 6.4, h / 2.69, w / 4)
    floor.scale.set(l - 0.1, base - 0.08, w - 0.09)
    floor.position.y = (base + 0.08) / 2
    floor.material = deep ? soil : paper
    const bowl = natural && small ? 0.395 : 0.63
    drinking.scale.setScalar(bowl)
    drinking.position.set(
      wx + 2 * bowl,
      base - 0.12 * bowl + (deep && natural ? earth(wx, z, small) : 0),
      z - 1.05 * bowl
    )
    pad.scale.set(small ? 0.53 : 0.76, 1, 0.89)
    pad.position.set(l / 2 - (small ? 0.53 : 0.76) * 3.45, 0, -0.28)
    const tx = l / 2 + 0.78,
      tz = natural ? 1.272 : 0.88,
      px = l / 2 - 0.54
    thermometer.position.set(tx, 0.35, tz)
    const probeY = base + 0.053 + (deep && natural ? earth(px + 0.15, tz, small) : 0)
    probe.position.set(px + 0.15, probeY, tz)
    // 線材繞過缸緣，探頭沿熱側貼近底材，保留前方行走空間。
    const route = new CatmullRomCurve3([
      new Vector3(tx, 0.65, tz),
      new Vector3(tx - 0.16, h * 0.71, tz + 0.035),
      new Vector3(l / 2 + 0.17, h + 0.11, tz),
      new Vector3(l / 2 - 0.14, h + 0.11, tz),
      new Vector3(l / 2 - 0.195, h * 0.5, tz),
      new Vector3(l / 2 - 0.23, probeY + 0.13, tz),
      new Vector3(px + 0.36, probeY, tz)
    ])
    geometries.delete(cable.geometry)
    cable.geometry.dispose()
    cable.geometry = new TubeGeometry(route, 54, 0.021, 8, false)
    geometries.add(cable.geometry)

    backing.position.set(0, h / 2, -w / 2 + 0.065)
    backing.scale.set(l - 0.07, h - 0.05, 1)
    cliff.position.set(0, h / 2, -w / 2 + 0.101)
    cliff.scale.set(l - 0.08, h - 0.06, 1)
    // 不在這個配置的設備直接離開場景，避免透明玻璃後面仍有隱藏的點擊目標。
    enclosure.remove(backing, cliff, den, cork)
    if (natural) enclosure.add(backing, cliff)
    else {
      enclosure.add(den)
      if (!small) enclosure.add(cork)
    }
    landscape?.dispose()
    landscape = undefined
    if (natural) {
      landscape = buildLandscape(small, deep, { wood: bark, stone: rock, earth: soil })
      landscape.root.position.y = base
      enclosure.add(landscape.root)
    }
    den.position.set(small ? 0.92 : 1.76, base, -0.572)
    den.scale.z = 1.19
    cork.position.set(-1.94, base, -0.686)
    cork.rotation.y = 0.48
    updateFramePoints()
    screenAnchors[0].set(-l / 2, h, -w / 2)
    screenAnchors[1].set(l / 2, h, -w / 2)
    screenAnchors[2].set(0, h, -w / 2)
    screenAnchors[3].set(-l / 2, h, w / 2)
    screenAnchors[4].set(l / 2, h, w / 2)
    walker.root.position.y = base
    walker.reset(small, natural, deep && natural, landscape?.support)
    anchors.tank.set(-l / 2, h, w / 2)
    anchors.substrate.set(-l * 0.11, base, w * 0.38)
    anchors.water.set(wx, base + 0.26, z)
    anchors.back.set(0, h * 0.76, -w / 2 + 0.15)
    anchors.hide.set(
      natural ? denX(small) : den.position.x,
      base + (natural ? 0.32 : 0.85),
      natural ? -0.055 : den.position.z
    )
    anchors.heat.set(l * 0.33, -0.12, w / 2)
    anchors.thermometer.set(tx, 0.75, tz)
  }
  return {
    root,
    shell,
    walker,
    screenAnchors,
    framePoints,
    configure,
    anchors,
    ground,
    enclosure,
    lid,
    setSelected,
    dispose() {
      disposed = true
      walker.dispose()
      landscape?.dispose()
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
    }
  }
}
