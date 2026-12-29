import {
  AdditiveBlending,
  BoxGeometry,
  Box3,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  Float32BufferAttribute,
  ExtrudeGeometry,
  Shape,
  Path,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  RGBADepthPacking,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  RectAreaLight,
  ShaderChunk,
  Vector2,
  Quaternion,
  RepeatWrapping,
  Sprite,
  ShadowMaterial,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3
} from 'three'
import type { Material, Texture } from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CABINET_FINISH, CABINET_COLUMN_CAPACITY } from './config'
import type { CabinetLayout } from './config'
import { createAcrylicMaterial, createBoardFaceMaterial, createPpMaterial } from './materials'
import type { CabinetWoodTextures } from './materials'
import { CABINET_BOX_CONSTRUCTION } from './physicalProfiles'

type CabinetPose = { layoutKey: string; drawers: boolean[]; storage: boolean[] }

export interface CabinetModel {
  pose: () => CabinetPose
  restorePose: (pose: CabinetPose) => void
  root: Group
  measurements: Group
  floorBounce: Color
  rearSpill: Color[]
  fitSwitchTargets: (worldPerPixel: number) => void
  bounds: (assembled?: boolean) => Box3
  poseForPhoto: (assembled: boolean) => () => void
  target: [number, number, number]
  updateLed: (
    enabled: boolean,
    rows: boolean[],
    color: keyof typeof LED_COLORS,
    installedLayers: number
  ) => void
  locate: (kind: string) => void
  inspect: (mode: 'normal' | 'inside' | 'exploded') => void
  toggleDrawer: (id: number) => void
  toggleStorage: (id: number) => void
  animateDrawers: (delta: number) => boolean
  dispose: () => void
}
type Part = { position: [number, number, number]; size: [number, number, number]; parent?: Group }
const LED_COLORS = { warm: '#ffcb83', neutral: '#fff0d6', cool: '#d7eaff' }
let areaLightTexturesInitialized = false
// 原型只留在 CPU，每份模型持有可自行釋放的複本，最多保留四種尺寸。
const acrylicGeometryCache = new Map<string, BufferGeometry>()

// 依外框與底框建構中空盒壁，保留底面獨立材質區域。
function tubGeometry(
  width: number,
  height: number,
  length: number,
  bottomWidth: number,
  bottomLength: number,
  wall = 0.16
) {
  const positions: number[] = [],
    indices: number[] = []
  const segments = 6,
    perimeter = segments * 4
  const ring = (w: number, d: number, y: number) => {
    const radius = Math.min(0.65, w / 12, d / 12)
    for (let corner = 0; corner < 4; corner++) {
      const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius)
      const cz = (corner < 2 ? 1 : -1) * (d / 2 - radius)
      for (let segment = 0; segment < segments; segment++) {
        const angle = (corner * Math.PI) / 2 + ((segment / (segments - 1)) * Math.PI) / 2
        positions.push(cx + Math.cos(angle) * radius, y, cz + Math.sin(angle) * radius)
      }
    }
  }
  ring(bottomWidth, bottomLength, 0)
  ring(width, length, height)
  ring(width - wall * 2, length - wall * 2, height)
  ring(bottomWidth - wall * 2, bottomLength - wall * 2, wall)
  for (let level = 0; level < 3; level++)
    for (let i = 0; i < perimeter; i++) {
      const next = (i + 1) % perimeter,
        a = level * perimeter + i,
        b = level * perimeter + next,
        c = (level + 1) * perimeter + next,
        d = (level + 1) * perimeter + i
      if (i === segments - 1 && level !== 1) continue
      indices.push(a, b, d, b, c, d)
    }
  // 以錐形外壁和內壁各自的插值定位通風口，四面孔壁連接兩層塑膠。
  const frontPoint = (inner: boolean, t: number, y: number) => {
    const start = ((inner ? 3 : 0) * perimeter + segments - 1) * 3
    const end = ((inner ? 2 : 1) * perimeter + segments - 1) * 3
    const u = (y - positions[start + 1]!) / (height - positions[start + 1]!)
    const half = positions[start]! * (1 - u) + positions[end]! * u
    const z = positions[start + 2]! * (1 - u) + positions[end + 2]! * u
    const id = positions.length / 3
    positions.push(half * t, y, z)
    return id
  }
  const quad = (a: number, b: number, c: number, d: number) => indices.push(a, c, b, a, d, c)
  const panel = (inner: boolean, l: number, r: number, lo: number, hi: number) => {
    const a = frontPoint(inner, l, lo),
      b = frontPoint(inner, r, lo),
      c = frontPoint(inner, r, hi),
      d = frontPoint(inner, l, hi)
    if (inner) quad(d, c, b, a)
    else quad(a, b, c, d)
  }
  const slots = Math.floor((width - 3) / 0.55),
    lo = height - 1.98,
    hi = height - 0.78
  for (const inner of [false, true]) {
    panel(inner, -1, 1, inner ? wall : 0, lo)
    panel(inner, -1, 1, hi, height)
  }
  let last = -1
  for (let i = 0; i < slots; i++) {
    const mid = (i - (slots - 1) / 2) * 0.55
    const l = ((mid - 0.075) * 2) / (width - 1.3),
      r = ((mid + 0.075) * 2) / (width - 1.3)
    for (const inner of [false, true]) panel(inner, last, l, lo, hi)
    const corners = [
      [l, lo],
      [r, lo],
      [r, hi],
      [l, hi]
    ] as const
    const outer = corners.map(([t, y]) => frontPoint(false, t, y))
    const inside = corners.map(([t, y]) => frontPoint(true, t, y))
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      quad(outer[j]!, outer[k]!, inside[k]!, inside[j]!)
    }
    last = r
  }
  for (const inner of [false, true]) panel(inner, last, 1, lo, hi)
  const sideCount = indices.length
  const center = positions.length / 3
  positions.push(0, wall, 0)
  for (let i = 0; i < perimeter; i++)
    indices.push(center, perimeter * 3 + i, perimeter * 3 + ((i + 1) % perimeter))
  // 補上外側底面，盒底與內壁之間保留真實厚度。
  const outerCenter = positions.length / 3
  positions.push(0, 0, 0)
  for (let i = 0; i < perimeter; i++) indices.push(outerCenter, (i + 1) % perimeter, i)
  // 外壁朝外、內壁朝內；避免反向面在透光時形成交錯三角形。
  for (let i = 0; i < indices.length; i += 3) {
    const next = indices[i + 1]!
    indices[i + 1] = indices[i + 2]!
    indices[i + 2] = next
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  // 底面與側面不能共用平滑法線，否則平底會產生三角形凹凸陰影。
  const flat = geometry.toNonIndexed()
  geometry.dispose()
  const uv: number[] = [],
    tint: number[] = []
  const points = flat.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i)
    uv.push((x + z) / 11, y / 11)
    // 壁面轉折與底部的光程較長，以頂點著色保留邊緣陰影。
    const end = Math.abs(x) > width * 0.5 - 1.55
    const shade = (y < 0.25 ? 0.83 : y > height - 0.15 ? 0.86 : 1) * (end ? 0.91 : 1)
    tint.push(shade * 0.985, shade * 0.998, shade)
  }
  flat.setAttribute('color', new Float32BufferAttribute(tint, 3))
  flat.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  flat.addGroup(0, sideCount, 0)
  flat.addGroup(sideCount, perimeter * 6, 1)
  flat.computeVertexNormals()
  return flat
}

// 圓角平面外緣：只連接四條環帶，中央完全開放，不建立封口面。
function rimGeometry(width: number, length: number, lip: number, thickness: number) {
  const positions: number[] = []
  const indices: number[] = []
  const perimeter = 24
  for (const [w, d, y] of [
    [width, length, thickness],
    [width - lip * 2, length - lip * 2, thickness],
    [width - lip * 2, length - lip * 2, 0],
    [width, length, 0]
  ]) {
    const radius = Math.min(0.65, w / 12, d / 12)
    for (let corner = 0; corner < 4; corner++) {
      const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius)
      const cz = (corner < 2 ? 1 : -1) * (d / 2 - radius)
      for (let segment = 0; segment < 6; segment++) {
        const angle = (corner * Math.PI) / 2 + (segment * Math.PI) / 10
        positions.push(cx + Math.cos(angle) * radius, y, cz + Math.sin(angle) * radius)
      }
    }
  }
  for (let level = 0; level < 4; level++) {
    for (let i = 0; i < perimeter; i++) {
      const next = (i + 1) % perimeter
      const nextLevel = (level + 1) % 4
      const a = level * perimeter + i,
        b = level * perimeter + next
      const c = nextLevel * perimeter + next,
        d = nextLevel * perimeter + i
      indices.push(a, d, b, b, d, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const flat = geometry.toNonIndexed()
  geometry.dispose()
  flat.computeVertexNormals()
  flat.computeBoundingBox()
  return flat
}

// 壓克力是四片直立厚板與白色底板的接合，不使用圓角塑膠盒殼。
function acrylicTrayGeometry(
  width: number,
  height: number,
  length: number,
  wall: number = CABINET_BOX_CONSTRUCTION.acrylic.wallThickness
) {
  const cacheKey = [width, height, length, wall].join(':')
  const cached = acrylicGeometryCache.get(cacheKey)
  if (cached) return cached.clone()
  const plate = (span: number) => {
    const shape = new Shape()
    shape.moveTo(-span / 2, 0)
    shape.lineTo(span / 2, 0)
    shape.lineTo(span / 2, height)
    shape.lineTo(-span / 2, height)
    shape.closePath()
    // 通風孔穿過完整板厚；沒有加上帶孔上蓋。
    const profile = CABINET_BOX_CONSTRUCTION.acrylic
    const count = Math.floor((span - 2) / profile.ventPitch)
    for (const offset of profile.ventRowOffsets) {
      const y = height - offset
      for (let i = 0; i < count; i++) {
        const hole = new Path()
        hole.absarc(
          (i - (count - 1) / 2) * profile.ventPitch,
          y,
          profile.ventRadius,
          0,
          Math.PI * 2,
          true
        )
        shape.holes.push(hole)
      }
    }
    return new ExtrudeGeometry(shape, {
      depth: wall,
      bevelEnabled: false,
      curveSegments: 3,
      steps: 1
    }).translate(0, 0, -wall / 2)
  }
  const pieces: BufferGeometry[] = [
    plate(width).translate(0, 0, (length - wall) / 2),
    plate(width).translate(0, 0, -(length - wall) / 2),
    plate(length - wall * 2)
      .rotateY(Math.PI / 2)
      .translate((width - wall) / 2, 0, 0),
    plate(length - wall * 2)
      .rotateY(Math.PI / 2)
      .translate(-(width - wall) / 2, 0, 0)
  ]
  const base = new BoxGeometry(width - wall * 2, wall, length - wall * 2)
  const bottom = base.toNonIndexed().translate(0, wall / 2, 0)
  base.dispose()
  pieces.push(bottom)
  const geometry = mergeGeometries(pieces)!
  const sideCount = pieces
    .slice(0, 4)
    .reduce((count, piece) => count + piece.attributes.position.count, 0)
  geometry.clearGroups()
  geometry.addGroup(0, sideCount, 0)
  geometry.addGroup(sideCount, bottom.attributes.position.count, 1)
  pieces.forEach((piece) => piece.dispose())
  if (acrylicGeometryCache.size >= 4) {
    const oldest = acrylicGeometryCache.keys().next().value!
    acrylicGeometryCache.get(oldest)!.dispose()
    acrylicGeometryCache.delete(oldest)
  }
  acrylicGeometryCache.set(cacheKey, geometry)
  return geometry.clone()
}

export function createCabinetModel(
  layout: CabinetLayout,
  woodTextures: CabinetWoodTextures | null = null
): CabinetModel {
  const cfg = layout.configuration,
    box = cfg.boxDimensions,
    b = cfg.boardThickness
  const { width, height, depth } = cfg.dimensions
  const displayScale = 4.8 / Math.max(width + 12, height + 5, depth + 6)
  const ledRows: {
    row: number
    material: MeshPhysicalMaterial
    glow: MeshBasicMaterial
    indicator: MeshStandardMaterial
    lights: RectAreaLight[]
    parts: Group
    switches: Group
    hit: Mesh
  }[] = []
  const panels: { mesh: Mesh; origin: Vector3; shift: Vector3 }[] = []
  const panelTarget = new Vector3()
  let separation = 0
  const drawers: { group: Group; open: boolean }[] = []
  const storageParts: { group: Group; open: boolean; rotation: number }[] = []
  const layoutKey = [
    cfg.boxVariant,
    cfg.rows,
    cfg.columns,
    cfg.storageStyle,
    cfg.storageHeight,
    cfg.wheelHeight,
    width,
    height,
    depth
  ].join('/')
  const drawerGeometryCache = new Map<string, BoxGeometry>()
  const root = new Group(),
    measurements = new Group()
  const geometries: BufferGeometry[] = [],
    materials: Material[] = [],
    textures: Texture[] = []
  const batches: Record<string, Part[]> = {}
  const left = -width / 2,
    right = width / 2,
    front = depth / 2
  const add = (kind: string, position: Part['position'], size: Part['size'], parent?: Group) =>
    (batches[kind] ||= []).push({ position, size, parent })
  const ownGeometry = <T extends BufferGeometry>(geometry: T): T => {
    geometries.push(geometry)
    return geometry
  }
  // 面光查表是全域共用資料；重建時重新 init 會替換貼圖並遺留舊 GPU 資源。
  if (!areaLightTexturesInitialized) {
    RectAreaLightUniformsLib.init()
    areaLightTexturesInitialized = true
  }
  // 面光源依實際層高限制貢獻，避免無陰影面光穿透下一層。
  // 固定光源槽位，調整層數只更新資料，不重新編譯整櫃材質。
  const ledCapacity = 8
  // 由檢視器選取模式時才啟用，AR 的公尺座標不套用棚內遮蔽範圍。
  // 背板和透射遮蔽共用每層的實際淨高，開口不包含層板厚度。
  const openingHeight = (layout.rowPitch - b) / 2
  const rearSlots = new Vector3(layout.rackBase, layout.rowPitch, openingHeight).multiplyScalar(
    displayScale
  )
  const rearPanel = { value: new Vector3(cfg.wheelHeight * displayScale, height * displayScale, 0) }
  const bounce = Array.from({ length: ledCapacity }, () => new Color(0))
  const reveal = new Float32Array(ledCapacity)
  const ledBounds = Array.from(
    { length: ledCapacity },
    (_, row) =>
      new Vector2(
        (layout.rackBase + row * layout.rowPitch - 0.05) * displayScale,
        (layout.rackBase + (row + 1) * layout.rowPitch - b + 0.05) * displayScale
      )
  )
  const ownMaterial = <T extends Material>(material: T): T => {
    if (material instanceof MeshStandardMaterial) {
      const previousCompile = material.onBeforeCompile
      const previousKey = material.customProgramCacheKey()
      material.onBeforeCompile = (shader, renderer) => {
        previousCompile.call(material, shader, renderer)
        shader.uniforms.cabinetBounce = { value: bounce }
        shader.uniforms.cabinetReveal = { value: reveal }
        shader.uniforms.rearPanel = rearPanel
        shader.uniforms.rearSlots = { value: rearSlots }
        shader.uniforms.cabinetLedBounds = { value: ledBounds }
        shader.uniforms.cabinetLedCount = { value: cfg.rows }
        shader.uniforms.cabinetInterior = {
          value: [
            (-width / 2 + b - 0.03) * displayScale,
            (width / 2 - b + 0.03) * displayScale,
            (-front + b - 0.03) * displayScale,
            (front + 0.3) * displayScale
          ]
        }
        shader.vertexShader =
          'varying float cabinetWorldY;\nvarying vec2 cabinetWorldXZ;\n' + shader.vertexShader
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvec4 cabinetPosition = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncabinetPosition = instanceMatrix * cabinetPosition;\n#endif\nvec3 cabinetWorld = (modelMatrix * cabinetPosition).xyz;\ncabinetWorldY = cabinetWorld.y;\ncabinetWorldXZ = cabinetWorld.xz;'
        )
        shader.fragmentShader =
          `varying float cabinetWorldY;\nvarying vec2 cabinetWorldXZ;\nuniform vec4 cabinetInterior;uniform vec3 rearPanel;uniform vec3 rearSlots;uniform float cabinetReveal[${ledCapacity}];uniform vec3 cabinetBounce[${ledCapacity}];\nuniform int cabinetLedCount;\nuniform vec2 cabinetLedBounds[${ledCapacity}];\n
          bool inRearOpening(float y) {
            float offset = y - rearSlots.x;
            return offset >= 0. && offset < float(cabinetLedCount) * rearSlots.y &&
              mod(offset, rearSlots.y) < rearSlots.z;
          }
          ` + shader.fragmentShader
        // 層板遮蔽室內環境反射，依靠近背板、側壁和層板的距離柔化接觸陰影。
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          #if defined(USE_TRANSMISSION) || !defined(OPAQUE)
            // 透射取樣靠近盒壁切線時可能從背板穿出。以視線和背板的交點確認遮蔽。
            if(rearPanel.z > .5 && cameraPosition.z < cabinetInterior.z && cabinetWorldXZ.y > cabinetInterior.z) {
              float t = (cabinetInterior.z - cameraPosition.z) / (cabinetWorldXZ.y - cameraPosition.z);
              vec2 hit = mix(cameraPosition.xy, vec2(cabinetWorldXZ.x,cabinetWorldY),t);
              if(hit.x > cabinetInterior.x && hit.x < cabinetInterior.y &&
                 hit.y > rearPanel.x && hit.y < rearPanel.y && !inRearOpening(hit.y)) discard;
            }
          #endif
          if(cabinetWorldXZ.x>cabinetInterior.x && cabinetWorldXZ.x<cabinetInterior.y &&
            cabinetWorldXZ.y>cabinetInterior.z && cabinetWorldXZ.y<cabinetInterior.w) {
            float depthRatio=clamp((cabinetInterior.w-cabinetWorldXZ.y)/(cabinetInterior.w-cabinetInterior.z),0.,1.);
            float sideGap=min(cabinetWorldXZ.x-cabinetInterior.x,cabinetInterior.y-cabinetWorldXZ.x);
            float shade=1.-0.32*sqrt(depthRatio);
            float backGap = cabinetWorldXZ.y - cabinetInterior.z;
            if (inRearOpening(cabinetWorldY)) {
              float localY = mod(cabinetWorldY - rearSlots.x, rearSlots.y);
              backGap = length(vec2(backGap, min(localY, rearSlots.z - localY)));
            }
            shade *= .82 + .18 * smoothstep(0., .10, min(sideGap, backGap));
            for(int i=0;i<cabinetLedCount;i++){
              float gap=min(cabinetWorldY-cabinetLedBounds[i].x,cabinetLedBounds[i].y-cabinetWorldY);
              if(gap>=0.){
                float rowY=(cabinetWorldY-cabinetLedBounds[i].x)/(cabinetLedBounds[i].y-cabinetLedBounds[i].x);
                #ifdef USE_TRANSMISSION
                  // 盒底與上緣的厚度和接觸遮蔽，隨盒身移出層板範圍而消退。
                  float contact = min(rowY, 1. - rowY);
                  float sheltered = smoothstep(0., .06, cabinetInterior.w - cabinetWorldXZ.y);
                  shade *= 1. - .38 * sheltered * (1. - smoothstep(0., .18, contact));
                #endif
                float fade = smoothstep(0.,.08,cabinetInterior.w - cabinetWorldXZ.y);
                outgoingLight+=cabinetBounce[i]*(.083+.19*pow(1.-clamp(rowY,0.,1.),2.)+.11*depthRatio)*fade;
                shade*=.68+.32*smoothstep(0.,.135,min(gap,sideGap));
                break;
              }
            }
            outgoingLight*=shade;
          }
          // 只對開口周圍的實體板邊補漫反射，避免在上半片背板畫出整條燈帶。
          #ifndef USE_TRANSMISSION
            float rearDepth = cabinetInterior.z - cabinetWorldXZ.y;
            float side = max(cabinetInterior.x - cabinetWorldXZ.x, cabinetWorldXZ.x - cabinetInterior.y);
            float pitch = (cabinetWorldY - rearSlots.x) / rearSlots.y;
            if(rearPanel.z > .5 && rearDepth >= 0. && rearDepth < .16 && side < .08 &&
               pitch >= -.10 && pitch < float(cabinetLedCount)) {
              int row = int(floor(pitch + .10));
              if (row < cabinetLedCount) {
                float y = (pitch - float(row)) * rearSlots.y;
                float gap = max(max(-y, y - rearSlots.z), side);
                float edge = 1. - smoothstep(0., min(.055, rearSlots.z * .24), gap);
                outgoingLight += cabinetBounce[row] * cabinetReveal[row] * edge * (.065 - .28 * rearDepth);
              }
            }
          #endif
          #include <opaque_fragment>
        `
        )
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_begin>',
          // 只讓面光使用動態迴圈，避免每層展開整段 LTC 計算、增加首次編譯成本。
          // 關閉或被板材隔開的光源直接略過計算，保留原本的逐層遮光效果。
          ShaderChunk.lights_fragment_begin.replace(
            /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_RECT_AREA_LIGHTS; i \+\+ \) \{([\s\S]*?)\}\s+#pragma unroll_loop_end/,
            (_block, body: string) =>
              `for (int i = 0; i < cabinetLedCount; i++) {${body.replace(
                'RE_Direct_RectArea(',
                'if (any(greaterThan(rectAreaLight.color, vec3(0.0))) && cabinetWorldY >= cabinetLedBounds[i].x && cabinetWorldY <= cabinetLedBounds[i].y && cabinetWorldXZ.x >= cabinetInterior.x && cabinetWorldXZ.x <= cabinetInterior.y && cabinetWorldXZ.y >= cabinetInterior.z && cabinetWorldXZ.y <= cabinetInterior.w) RE_Direct_RectArea('
              )}}`
          )
        )
      }
      material.customProgramCacheKey = () => `cabinet-slot-led-${ledCapacity}:${previousKey}`
    }
    materials.push(material)
    return material
  }

  // 貼圖未載入時用中性細紋備援，也供磨砂盒表面使用。
  const texture = (roughness = false) => {
    const w = 256,
      h = 256,
      data = new Uint8Array(w * h * 4)
    let seed = 619
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        seed = (seed * 1664525 + 1013904223) >>> 0
        const noise = seed / 4294967296 - 0.5
        const value = Math.round(
          (roughness ? 190 : 203) + noise * 16 + Math.sin(x * 0.018 + y * 0.012) * 8
        )
        const i = (y * w + x) * 4
        data[i] = value
        data[i + 1] = value
        data[i + 2] = value
        data[i + 3] = 255
      }
    const result = new DataTexture(data, w, h)
    result.wrapS = result.wrapT = RepeatWrapping
    if (!roughness) result.colorSpace = SRGBColorSpace
    result.needsUpdate = true
    textures.push(result)
    return result
  }
  const palette: Record<string, MeshStandardMaterial | MeshPhysicalMaterial> = {
    edge: ownMaterial(
      cfg.boxVariant.startsWith('acrylic-')
        ? createAcrylicMaterial(cfg.boxColor === 'smoke', displayScale, true)
        : new MeshPhysicalMaterial({
            color: cfg.boxColor === 'smoke' ? '#414b48' : '#92a29e',
            roughness: 0.29,
            clearcoat: 0.52,
            clearcoatRoughness: 0.23,
            transparent: true,
            opacity: 0.82
          })
    ),
    plastic: ownMaterial(
      cfg.boxVariant.startsWith('acrylic-')
        ? createAcrylicMaterial(cfg.boxColor === 'smoke', displayScale)
        : createPpMaterial(cfg.boxColor === 'smoke', displayScale)
    ),
    whiteBase: ownMaterial(
      new MeshPhysicalMaterial({ color: '#f2f1ed', roughness: 0.6, clearcoat: 0.15 })
    ),
    heat: ownMaterial(new MeshStandardMaterial({ color: '#33332e', roughness: 0.88 })),
    frame: ownMaterial(
      new MeshPhysicalMaterial({ color: '#171d1e', roughness: 0.37, clearcoat: 0.35 })
    ),
    metal: ownMaterial(
      new MeshStandardMaterial({
        color: '#afbab9',
        roughness: 0.31,
        metalness: 0.9,
        envMapIntensity: 1.35
      })
    ),
    rubber: ownMaterial(new MeshStandardMaterial({ color: '#242726', roughness: 0.84 })),
    led: ownMaterial(
      new MeshStandardMaterial({
        color: LED_COLORS[cfg.ledColor],
        emissive: LED_COLORS[cfg.ledColor],
        emissiveIntensity: 5.5,
        roughness: 0.3
      })
    ),
    switchGlow: ownMaterial(
      new MeshStandardMaterial({
        color: '#7deac6',
        emissive: '#41dfb0',
        emissiveIntensity: 3,
        metalness: 0.1,
        roughness: 0.25
      })
    ),
    marking: ownMaterial(new MeshStandardMaterial({ color: '#e2e9e5', roughness: 0.6 }))
  }
  if (!cfg.boxVariant.startsWith('acrylic-')) {
    palette.plastic.vertexColors = true
    palette.plastic.bumpMap = texture(true)
    palette.plastic.bumpScale = 0.002
    palette.plastic.envMapIntensity = 1.12
  }

  // 所有木板（包括背板、側板、層板、收納抽屜面板）厚度固定為 2 cm。
  const bodyHeight = height - cfg.wheelHeight
  for (const x of [left + b / 2, right - b / 2])
    add('wood', [x, cfg.wheelHeight + bodyHeight / 2, 0], [b, bodyHeight, depth])
  // 收納和溫控區封背，飼養區每片背板只覆蓋該層上半部。
  const rearBoard = (bottom: number, panelHeight: number) =>
    add('wood', [0, bottom + panelHeight / 2, -front + b / 2], [layout.innerWidth, panelHeight, b])
  rearBoard(layout.controlBottom, height - b - layout.controlBottom)
  if (cfg.storageHeight > 0) rearBoard(cfg.wheelHeight + b, cfg.storageHeight)
  add('wood', [0, cfg.wheelHeight + b / 2, -b / 2], [layout.innerWidth, b, depth - b])
  add('wood', [0, height - b / 2, 0], [layout.innerWidth, b, depth])
  add(
    'wood',
    [0, layout.controlBottom + cfg.clearances.controlHeight / 2, front - b / 2],
    [layout.innerWidth, cfg.clearances.controlHeight, b]
  )
  if (cfg.storageHeight > 0) {
    add('wood', [0, layout.rackBase - b / 2, -b / 2], [layout.innerWidth, b, depth - b])
    const storageY = cfg.wheelHeight + b + cfg.storageHeight / 2
    const storageH = cfg.storageHeight - 0.35
    const makeStorage = (name: string, rotation: number) => {
      const group = new Group()
      group.name = name
      group.userData.storagePart = storageParts.length
      storageParts.push({ group, open: false, rotation })
      root.add(group)
      return group
    }
    const handle = (group: Group, x: number, z: number, w: number) => {
      const mesh = new Mesh(ownGeometry(new BoxGeometry(w, 0.8, 1.2)), palette.metal)
      mesh.position.set(x, storageY, z)
      mesh.userData.storagePart = group.userData.storagePart
      group.add(mesh)
    }
    if (cfg.storageStyle === 'drawer') {
      const group = makeStorage('storage-drawer', 0)
      const w = layout.innerWidth - 0.4
      add('wood', [0, storageY, front - b / 2], [w, storageH, b], group)
      // 抽出後仍有完整木製抽屜內盒，不只是漂浮的面板。
      const bottom = cfg.wheelHeight + b + 0.2
      const innerDepth = depth - b * 2 - 0.6
      add('wood', [0, bottom + b / 2, -0.3], [w - b * 2, b, innerDepth], group)
      for (const sign of [-1, 1])
        add('wood', [(sign * (w - b)) / 2, storageY, -0.3], [b, storageH, innerDepth], group)
      add('wood', [0, storageY, -front + b + 0.3], [w - b * 2, storageH, b], group)
      for (const sign of [-1, 1]) {
        const rail = new Mesh(
          ownGeometry(new BoxGeometry(0.16, Math.min(storageH * 0.37, 1.8), innerDepth * 0.95)),
          palette.metal
        )
        rail.position.set(sign * (w / 2 + 0.08), storageY, 0)
        rail.userData.storagePart = group.userData.storagePart
        group.add(rail)
      }
      handle(group, 0, front + 0.55, Math.min(16, w * 0.4))
    } else if (cfg.storageStyle === 'doors') {
      const doorWidth = (layout.innerWidth - 0.4) / 2
      for (const sign of [-1, 1]) {
        const group = makeStorage(
          sign < 0 ? 'storage-door-left' : 'storage-door-right',
          sign * Math.PI * 0.55
        )
        group.position.set(sign * (layout.innerWidth / 2 - 0.1), 0, front - b / 2)
        add('wood', [(-sign * doorWidth) / 2, storageY, 0], [doorWidth - 0.1, storageH, b], group)
        for (const at of [-0.32, 0.32]) {
          const hinge = new Mesh(
            ownGeometry(new CylinderGeometry(0.29, 0.29, Math.min(storageH * 0.21, 3.2), 12)),
            palette.metal
          )
          hinge.position.set(-sign * 0.18, storageY + storageH * at, b / 2)
          hinge.userData.storagePart = group.userData.storagePart
          group.add(hinge)
        }
        handle(group, -sign * (doorWidth - 3), b / 2 + 0.55, 1.2)
      }
    }
  }
  const acrylicBox = cfg.boxVariant.startsWith('acrylic-')
  // 未提供底框尺寸的塑膠盒以小幅內縮示意；不改動規劃用的外框尺寸。
  const physical = CABINET_BOX_CONSTRUCTION
  const lip = acrylicBox ? 0 : physical.plastic.topRimWidth
  const bottomWidth =
    box.bottomWidth || (acrylicBox ? box.width : box.width - physical.plastic.bottomWidthReduction)
  const bottomLength =
    box.bottomLength ||
    (acrylicBox ? box.length : box.length - physical.plastic.bottomLengthReduction)
  const rim = acrylicBox
    ? null
    : ownGeometry(rimGeometry(box.width, box.length, lip, physical.plastic.topRimThickness))
  const tub = ownGeometry(
    acrylicBox
      ? acrylicTrayGeometry(box.width, box.height, box.length)
      : tubGeometry(
          box.width - lip * 2,
          box.height,
          box.length - lip * 2,
          bottomWidth,
          bottomLength,
          acrylicBox ? physical.acrylic.wallThickness : physical.plastic.wallThickness
        )
  )
  // 盒壁和透白底部只吸收部分光，壓克力的白底為實心。
  // 用陰影貼圖上的固定網點模擬透射，主燈的 PCF 濾波負責柔化，無須增加光源。
  const trayDepth = ownMaterial(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }))
  trayDepth.customProgramCacheKey = () => 'tray-depth-v1'
  trayDepth.onBeforeCompile = (shader) => {
    shader.uniforms.trayAbsorption = {
      value: new Vector2(
        acrylicBox ? 1 : cfg.boxColor === 'smoke' ? 0.46 : 0.28,
        acrylicBox ? 0.04 : cfg.boxColor === 'smoke' ? 0.14 : 0.08
      )
    }
    const varying = 'varying float trayHeight;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntrayHeight = position.y;'
      )
    shader.fragmentShader =
      varying +
      'uniform vec2 trayAbsorption;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
      vec2 parity = mod(floor(gl_FragCoord.xy), 2.);
      vec2 coarse = mod(floor(gl_FragCoord.xy * .5), 2.);
      float grain = (4. * (parity.x + 2. * mod(parity.y + parity.x, 2.)) +
        coarse.x + 2. * mod(coarse.x + coarse.y, 2.) + .5) / 16.;
      if (grain > mix(trayAbsorption.x, trayAbsorption.y, smoothstep(.12,.4,trayHeight))) discard;
    `
      )
  }
  const drawerDetailCache = new Map<Material, BufferGeometry>()
  const heatingCanvas = document.createElement('canvas')
  heatingCanvas.width = heatingCanvas.height = 256
  const hc = heatingCanvas.getContext('2d')!
  hc.fillStyle = cfg.heatingMat === 'korea' ? '#dfded4' : '#c8c5b0'
  hc.fillRect(0, 0, 256, 256)
  const pitch = cfg.heatingMat === 'korea' ? 12 : 24
  for (let x = 4; x < 256; x += pitch) {
    hc.fillStyle = '#292a27'
    hc.fillRect(x, 16, pitch - 4, 224)
    hc.fillStyle = '#858780'
    hc.fillRect(x, 16, 1, 224)
  }
  hc.fillStyle = '#b9b7ab'
  hc.fillRect(0, 6, 256, 5)
  hc.fillRect(0, 245, 256, 5)
  const heatingMap = new CanvasTexture(heatingCanvas)
  heatingMap.colorSpace = SRGBColorSpace
  heatingMap.wrapS = RepeatWrapping
  heatingMap.repeat.set((layout.innerWidth - 0.5) / 10, 1)
  textures.push(heatingMap)
  const heatingMaterial = ownMaterial(
    new MeshPhysicalMaterial({
      map: heatingMap,
      bumpMap: heatingMap,
      bumpScale: 0.009,
      roughness: 0.48,
      clearcoat: 0.25,
      metalness: 0.12
    })
  )
  const matrix = new Matrix4(),
    position = new Vector3(),
    scale = new Vector3(1, 1, 1),
    quaternion = new Quaternion()
  // 局部光暈共用一張貼圖，不增加全畫面後製；深度測試保留板材遮光。
  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = 128
  glowCanvas.height = 32
  const gc = glowCanvas.getContext('2d')!
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 128; x++) {
      const falloff = Math.exp(-Math.pow((y - 16) / 7, 2))
      const edge = Math.min(1, x / 8, (127 - x) / 8)
      gc.fillStyle = `rgba(255,255,255,${falloff * edge})`
      gc.fillRect(x, y, 1, 1)
    }
  }
  const glowMap = new CanvasTexture(glowCanvas)
  textures.push(glowMap)
  for (let row = 0; row < cfg.rows; row++) {
    const base = layout.rackBase + row * layout.rowPitch
    rearBoard(base + openingHeight, openingHeight)
    add('wood', [0, base + layout.rowPitch - b / 2, -b / 2], [layout.innerWidth, b, depth - b])
    const mat = new Mesh(
      ownGeometry(new PlaneGeometry(layout.innerWidth - 0.5, 10)),
      heatingMaterial
    )
    mat.name = `heating-mat-${row}`
    mat.rotation.x = -Math.PI / 2
    mat.position.set(0, base + 0.08, -front + b + 5)
    root.add(mat)
    for (let col = 0; col < cfg.columns; col++) {
      const drawer = new Group()
      const drawerId = drawers.length
      drawers.push({ group: drawer, open: false })
      root.add(drawer)
      const drawerParts = new Map<
        string,
        { geometry: BoxGeometry; material: Material; positions: [number, number, number][] }
      >()
      const addDrawerPart = (
        kind: keyof typeof palette,
        at: [number, number, number],
        size: [number, number, number]
      ) => {
        const geometryKey = size.join(':')
        if (!drawerGeometryCache.has(geometryKey))
          drawerGeometryCache.set(geometryKey, ownGeometry(new BoxGeometry(...size)))
        const key = `${kind}:${geometryKey}`
        if (!drawerParts.has(key))
          drawerParts.set(key, {
            geometry: drawerGeometryCache.get(geometryKey)!,
            material: palette[kind],
            positions: []
          })
        drawerParts.get(key)!.positions.push(at)
      }
      const x =
        -layout.innerWidth / 2 +
        cfg.clearances.horizontal +
        box.width / 2 +
        col * (box.width + cfg.clearances.horizontal)
      const z = front - box.length / 2
      // 透明盒各自排序，避免 InstancedMesh 無法依相機排序而互相穿透。
      const tray = new Mesh(
        tub,
        acrylicBox ? [palette.plastic, palette.whiteBase] : palette.plastic
      )
      tray.name = `drawer-body-${drawerId}`
      tray.position.set(x, base + 0.16, z)
      tray.castShadow = tray.receiveShadow = true
      tray.customDepthMaterial = trayDepth
      drawer.add(tray)
      if (rim) {
        const flange = new Mesh(rim, palette.edge)
        flange.name = `drawer-rim-${drawerId}`
        flange.position.set(x, base + box.height - 0.02, z)
        flange.receiveShadow = true
        drawer.add(flange)
      }
      // 塑膠底部由盒殼本身收合，沒有突出於盒壁的額外底框或前方橫條。
      if (acrylicBox) {
        const wall = physical.acrylic.wallThickness
        const half = wall / 2
        // 四邊獨立厚邊框，避免用整片透明平面代替實體盒壁。
        for (const y of [base + 0.16 + half, base + box.height + 0.16 - half]) {
          for (const sign of [-1, 1]) {
            addDrawerPart(
              'edge',
              [x + sign * (box.width / 2 - half), y, front - box.length / 2],
              [wall, wall, box.length]
            )
            addDrawerPart(
              'edge',
              [x, y, front - box.length / 2 + sign * (box.length / 2 - half)],
              [box.width - wall * 2, wall, wall]
            )
          }
        }
        // 接合邊位於板厚內，讓側面轉角與切割端面可辨識，不增加外尺寸。
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            addDrawerPart(
              'edge',
              [
                x + sx * (box.width / 2 - half),
                base + box.height / 2 + 0.16,
                z + sz * (box.length / 2 - half)
              ],
              [wall, box.height, wall]
            )
          }
      }
      // 同材質細節合併為一個網格，所有抽屜共用幾何，仍能各自抽拉與選取。
      const detailMaterials = new Set([...drawerParts.values()].map((part) => part.material))
      for (const material of detailMaterials) {
        if (!drawerDetailCache.has(material)) {
          const pieces: BufferGeometry[] = []
          for (const part of drawerParts.values()) {
            if (part.material !== material) continue
            for (const at of part.positions)
              pieces.push(part.geometry.clone().translate(at[0] - x, at[1] - base, at[2] - z))
          }
          const merged = mergeGeometries(pieces)!
          pieces.forEach((piece) => piece.dispose())
          drawerDetailCache.set(material, ownGeometry(merged))
        }
        const mesh = new Mesh(drawerDetailCache.get(material)!, material)
        mesh.position.set(x, base, z)
        drawer.add(mesh)
      }
      drawer.traverse((object) => {
        object.userData.drawerId = drawerId
        object.layers.enable(row + 1)
      })
    }
    {
      // 預先建立每層燈條；增減照明層數只切換顯示與光源，不重建整座櫃體。
      const ledParts = new Group()
      root.add(ledParts)
      const y = base + 0.2
      const rear = -front + b + 0.55
      const housing = new Mesh(
        ownGeometry(new BoxGeometry(layout.innerWidth, 0.35, 0.65)),
        palette.metal
      )
      housing.position.set(0, y, rear)
      ledParts.add(housing)
      const ledMaterial = ownMaterial(
        new MeshPhysicalMaterial({ color: '#f5f4ee', roughness: 0.45 })
      )
      const strip = new Mesh(ownGeometry(new BoxGeometry(layout.innerWidth, 0.2, 0.6)), ledMaterial)
      strip.position.set(0, y + 0.22, rear + 0.08)
      ledParts.add(strip)
      const glow = ownMaterial(
        new MeshBasicMaterial({
          map: glowMap,
          transparent: true,
          blending: AdditiveBlending,
          depthTest: true,
          depthWrite: false,
          toneMapped: false
        })
      )
      const halo = new Mesh(ownGeometry(new PlaneGeometry(layout.innerWidth, 1.6)), glow)
      halo.name = `led-glow-${row}`
      halo.position.set(0, base + 0.85, rear + 0.5)
      Object.assign(halo, { pointerEvents: 'none' })
      ledParts.add(halo)
      const switches = new Group()
      const indicator = ownMaterial(
        new MeshStandardMaterial({ color: '#555b56', roughness: 0.26, metalness: 0.32 })
      )
      const switchMesh = new Mesh(
        ownGeometry(new CylinderGeometry(0.68, 0.74, 0.34, 36)),
        indicator
      )
      switchMesh.rotation.x = Math.PI / 2
      switchMesh.position.set(width / 2 - b / 2, base + box.height * 0.5, front + 0.25)
      switchMesh.userData.ledRow = cfg.rows - 1 - row
      switchMesh.name = `led-switch-${row}`
      switches.add(switchMesh)
      // 透明度不參與點擊判定：使用較大的隱藏命中區方便操作。
      const ring = new Mesh(ownGeometry(new TorusGeometry(0.75, 0.108, 12, 40)), palette.metal)
      ring.position.copy(switchMesh.position)
      ring.position.z += 0.14
      ring.userData.ledRow = switchMesh.userData.ledRow
      switches.add(ring)
      const hit = new Mesh(
        ownGeometry(new BoxGeometry(5, Math.min(layout.rowPitch - 0.3, 7), 1.2)),
        ownMaterial(new MeshStandardMaterial({ visible: false }))
      )
      hit.position.copy(switchMesh.position)
      hit.userData.ledRow = cfg.rows - 1 - row
      switches.add(hit)
      // 整層面光取代中央聚光燈，僅用共用 LTC 貼圖，不建立每層陰影貼圖。
      const light = new RectAreaLight(
        LED_COLORS[cfg.ledColor],
        42,
        layout.innerWidth * displayScale,
        2.1 * displayScale
      )
      light.name = `led-area-${row}`
      light.position.set(0, y + 0.18, rear + 0.15)
      // RectAreaLight 沿局部 -Z 發光；向上並略朝前照亮同層盒體與層板。
      light.rotation.x = Math.PI * 0.63
      root.add(light)
      const rowLights = [light]
      ledRows.push({
        row: cfg.rows - 1 - row,
        material: ledMaterial,
        glow,
        indicator,
        lights: rowLights,
        switches,
        hit,
        parts: ledParts
      })
    }
  }

  // 空槽保持零強度；保留光源數量，讓既有 GPU 程式能跨層數重用。
  for (let row = cfg.rows; row < ledCapacity; row++) {
    const light = new RectAreaLight(0xffffff, 0, 1, 1)
    light.name = `led-unused-${row}`
    root.add(light)
  }

  const displayTexture = (thermometer: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const context = canvas.getContext('2d')!
    context.fillStyle = thermometer ? '#8e9d8a' : '#070709'
    context.fillRect(0, 0, 256, 128)
    context.fillStyle = thermometer ? '#1d2822' : '#ff542e'
    if (!thermometer) {
      context.shadowColor = '#ff481b'
      context.shadowBlur = 5
    }
    context.font = 'bold 76px monospace'
    context.textAlign = 'center'
    context.fillText('32.0', 113, 88)
    context.font = '21px sans-serif'
    context.fillText('°C', 230, 55)
    const image = new CanvasTexture(canvas)
    image.colorSpace = SRGBColorSpace
    textures.push(image)
    return image
  }
  const thermostatDisplay = ownMaterial(
      new MeshBasicMaterial({
        map: displayTexture(false),
        toneMapped: false
      })
    ),
    thermometerDisplay = ownMaterial(
      new MeshStandardMaterial({ map: displayTexture(true), roughness: 0.5 })
    )
  const buttonCanvas = document.createElement('canvas')
  buttonCanvas.width = 256
  buttonCanvas.height = 384
  const buttonContext = buttonCanvas.getContext('2d')!
  buttonContext.fillStyle = '#797a70'
  buttonContext.fillRect(0, 0, 256, 384)
  buttonContext.textAlign = 'center'
  buttonContext.textBaseline = 'middle'
  buttonContext.font = 'bold 68px sans-serif'
  for (const [index, label] of ['⏻', '▲', 'S', '▼'].entries()) {
    const x = 12 + (index % 2) * 122
    const y = 16 + Math.floor(index / 2) * 184
    const surface = buttonContext.createLinearGradient(0, y, 0, y + 164)
    surface.addColorStop(0, '#faf9ef')
    surface.addColorStop(0.16, '#deddd4')
    surface.addColorStop(0.92, '#b0afa6')
    surface.addColorStop(1, '#787871')
    buttonContext.fillStyle = surface
    buttonContext.beginPath()
    buttonContext.roundRect(x, y, 110, 164, 12)
    buttonContext.fill()
    buttonContext.strokeStyle = '#4a4b43'
    buttonContext.lineWidth = 4
    buttonContext.stroke()
    buttonContext.fillStyle = '#292a25'
    buttonContext.fillText(label, x + 55, y + 82)
  }
  const buttonTexture = new CanvasTexture(buttonCanvas)
  buttonTexture.colorSpace = SRGBColorSpace
  textures.push(buttonTexture)
  const thermostatButtons = ownMaterial(
    new MeshStandardMaterial({ map: buttonTexture, roughness: 0.49 })
  )
  const glass = ownMaterial(
    new MeshPhysicalMaterial({
      color: '#cedce2',
      transparent: true,
      opacity: 0.095,
      depthWrite: false,
      roughness: 0.07,
      clearcoat: 1,
      clearcoatRoughness: 0.08
    })
  )
  for (const item of layout.hardware) {
    const x = item.x,
      y = layout.controlBottom + cfg.clearances.controlHeight - item.y,
      z = front
    if (
      item.type === 'standardThermostat' ||
      item.type === 'extraThermostat' ||
      item.type === 'thermometer'
    ) {
      // 溫控本體埋入櫃板，只露出薄面框、顯示器與操作鍵。
      const thermometer = item.type === 'thermometer'
      const bezel = new Mesh(
        ownGeometry(
          new RoundedBoxGeometry(item.width, item.height, thermometer ? 0.34 : 0.18, 2, 0.075)
        ),
        palette.frame
      )
      bezel.position.set(x, y, z)
      root.add(bezel)
      const screen = new Mesh(
        ownGeometry(
          new PlaneGeometry(item.width * (thermometer ? 0.76 : 0.64), item.height * 0.67)
        ),
        item.type === 'thermometer' ? thermometerDisplay : thermostatDisplay
      )
      screen.name = thermometer ? 'thermometer-display' : 'thermostat-display'
      screen.position.set(
        x - item.width * (thermometer ? 0.06 : 0.13),
        y,
        z + (thermometer ? 0.31 : 0.1)
      )
      const deviceId = 'device-' + layout.hardware.indexOf(item)
      screen.userData.device = deviceId
      const lens = new Mesh(screen.geometry, glass)
      bezel.name = deviceId
      bezel.userData.device = deviceId
      lens.position.copy(screen.position)
      lens.position.z += 0.022
      lens.userData.device = deviceId
      root.add(lens)
      root.add(screen)
      if (!thermometer) {
        const buttons = new Mesh(
          ownGeometry(new PlaneGeometry(item.width * 0.22, item.height * 0.83)),
          thermostatButtons
        )
        buttons.name = 'thermostat-buttons'
        buttons.position.set(x + item.width * 0.35, y, z + 0.11)
        buttons.userData.device = deviceId
        const keycap = new Mesh(
          ownGeometry(
            new RoundedBoxGeometry(item.width * 0.23, item.height * 0.85, 0.12, 2, 0.042)
          ),
          palette.rubber
        )
        keycap.position.copy(buttons.position)
        keycap.position.z += 0.025
        keycap.userData.device = deviceId
        buttons.position.z += 0.09
        keycap.castShadow = true
        root.add(keycap)
        root.add(buttons)
      }
    } else if (item.type === 'switch') {
      add('frame', [x, y, z + 0.15], [item.width, item.height, 0.4])
      add('rubber', [x, y + 0.14, z + 0.42], [item.width * 0.72, item.height * 0.74, 0.36])
      add('marking', [x, y + 0.73, z + 0.62], [0.12, 0.39, 0.03])
    } else {
      const rim = new Mesh(ownGeometry(new CylinderGeometry(1.12, 1.12, 0.35, 24)), palette.metal)
      rim.rotation.x = Math.PI / 2
      rim.position.set(x, y, z + 0.14)
      root.add(rim)
      const glowingRing = new Mesh(
        ownGeometry(new TorusGeometry(0.79, 0.095, 8, 32)),
        palette.switchGlow
      )
      glowingRing.position.set(x, y, z + 0.36)
      root.add(glowingRing)
      const center = new Mesh(
        ownGeometry(new CylinderGeometry(0.65, 0.65, 0.19, 24)),
        palette.metal
      )
      center.rotation.x = Math.PI / 2
      center.position.set(x, y, z + 0.31)
      root.add(center)
      const light = new PointLight('#50e8b5', 0.22, 10 * displayScale, 1.3)
      light.position.set(x, y, z + 1.1)
      root.add(light)
    }
  }
  const tireLip = cfg.wheelHeight ? ownGeometry(new TorusGeometry(2.06, 0.19, 8, 36)) : null
  if (cfg.wheelHeight && tireLip)
    for (const x of [left + 3.3, right - 3.3])
      for (const z of [-front + 3.3, front - 3.3]) {
        add('metal', [x, 4.6, z], [1.2, 2.5, 1.2])
        const wheel = new Mesh(
          ownGeometry(new CylinderGeometry(2.2, 2.2, 1.32, 36)),
          palette.rubber
        )
        wheel.rotation.z = Math.PI / 2
        wheel.position.set(x, 2.25, z)
        wheel.castShadow = true
        for (const side of [-1, 1]) {
          const lipMesh = new Mesh(tireLip, palette.rubber)
          lipMesh.rotation.x = Math.PI / 2
          lipMesh.position.y = side * 0.61
          lipMesh.castShadow = true
          wheel.add(lipMesh)
        }
        root.add(wheel)
        const hub = new Mesh(ownGeometry(new CylinderGeometry(0.86, 0.86, 1.7, 28)), palette.metal)
        hub.rotation.z = Math.PI / 2
        hub.position.copy(wheel.position)
        root.add(hub)
        const axle = new Mesh(
          ownGeometry(new CylinderGeometry(0.42, 0.42, 2.66, 12)),
          palette.metal
        )
        axle.rotation.z = Math.PI / 2
        axle.position.copy(wheel.position)
        root.add(axle)
        if (z > 0) {
          add('rubber', [x, 4.25, z + 1.62], [1.78, 0.38, 1.45])
          for (let i = 0; i < 3; i++) add('frame', [x, 4.47, z + 1.2 + i * 0.42], [1.6, 0.09, 0.15])
        }
        add('metal', [x, 5.65, z], [4.6, 0.5, 4.6])
        for (const sign of [-1, 1]) add('metal', [x + sign * 1.05, 3.55, z], [0.3, 2.85, 1.5])
      }
  const cube = ownGeometry(new BoxGeometry(1, 1, 1))
  const boltBevel = ownGeometry(new TorusGeometry(0.283, 0.027, 8, 36))
  const boardGeometries = new Map<string, BufferGeometry>()
  const boardMaterials = new Map<string, MeshPhysicalMaterial>()
  const flatNormal = new DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)
  flatNormal.needsUpdate = true
  textures.push(flatNormal)
  const woodMaps = woodTextures ?? {
    color: texture(),
    normal: flatNormal,
    roughness: texture(true)
  }
  const boardTint = woodTextures ? '#ffffff' : CABINET_FINISH.color
  const faceMaterial = (w: number, h: number, trim = false) => {
    const key = `${w}:${h}:${trim}`
    if (!boardMaterials.has(key)) {
      boardMaterials.set(
        key,
        ownMaterial(
          createBoardFaceMaterial(
            woodMaps,
            w,
            h,
            boardTint,
            (map) => {
              textures.push(map)
              return map
            },
            trim
          )
        )
      )
    }
    return boardMaterials.get(key)!
  }
  for (const [kind, parts] of Object.entries(batches)) {
    if (kind === 'wood') {
      for (const part of parts) {
        const [w, h, d] = part.size
        const key = part.size.join(':')
        if (!boardGeometries.has(key)) {
          // 公分為建模單位：0.15 cm = 1.5 mm；不可縮放單位倒角盒。
          boardGeometries.set(
            key,
            ownGeometry(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.15, Math.min(w, h, d) / 4)))
          )
        }
        // RoundedBox 的六面依序為左右、上下、前後，各面使用實際長寬。
        // 沿用同尺寸的頂點資料，只改每片板的 UV 原點，三張材質貼圖一起移動。
        const source = boardGeometries.get(key)!
        const geometry = ownGeometry(new BufferGeometry())
        geometry.setIndex(source.index)
        for (const [name, attribute] of Object.entries(source.attributes))
          geometry.setAttribute(name, attribute)
        geometry.groups = source.groups.slice()
        const uv = source.getAttribute('uv').clone()
        const [x, y, z] = part.position
        const uOffset = Math.sin(x * 0.27 + y * 0.68 + z * 0.53)
        const vOffset = Math.cos(y * 0.36 - x * 0.62 + z * 0.17)
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + uOffset, uv.getY(i) + vOffset)
        geometry.setAttribute('uv', uv)
        const mesh = new Mesh(geometry, [
          faceMaterial(d, h),
          faceMaterial(d, h),
          faceMaterial(w, d),
          faceMaterial(w, d),
          faceMaterial(w, h),
          faceMaterial(w, h)
        ])
        // 封邊和五金附著在板件上，拆解、抽出時一起移動。
        if (d > b && (h === b || w === b)) {
          const trim = new Mesh(
            ownGeometry(new RoundedBoxGeometry(w - 0.065, h - 0.065, 0.09, 1, 0.043)),
            faceMaterial(w, h, true)
          )
          trim.position.z = d / 2
          mesh.add(trim)
        }
        if (w === b && h === bodyHeight) {
          for (const y of [-h / 2 + 1, h / 2 - 1])
            for (const z of [-d / 2 + 3, d / 2 - 3]) {
              const bolt = new Mesh(
                ownGeometry(new CylinderGeometry(0.286, 0.286, 0.048, 36)),
                palette.metal
              )
              bolt.rotation.z = Math.PI / 2
              bolt.position.set(Math.sign(part.position[0]) * (w / 2 + 0.015), y, z)
              if (part.position[0] > 0 && y > 0 && z > 0) bolt.name = 'detail-bolt'
              const slot = new Mesh(
                ownGeometry(new RoundedBoxGeometry(0.012, 0.35, 0.052, 1, 0.005)),
                palette.frame
              )
              slot.position.copy(bolt.position)
              slot.position.x += Math.sign(part.position[0]) * 0.03
              slot.rotation.x = 0.65
              const bevel = new Mesh(boltBevel, palette.metal)
              bevel.rotation.y = Math.PI / 2
              bevel.position.copy(bolt.position)
              mesh.add(slot, bolt, bevel)
            }
        }
        mesh.name = 'cabinet-board'
        mesh.position.fromArray(part.position)
        if (w === b && h === bodyHeight && mesh.position.x > 0) {
          // 右側板承載實體開關，內部檢視時一起隱藏，拆解時跟著移動。
          for (const row of ledRows) {
            row.switches.position.copy(mesh.position).multiplyScalar(-1)
            mesh.add(row.switches)
          }
        }
        if (!part.parent) {
          const { x, y, z } = mesh.position
          const offset = Math.max(width, height, depth) * 0.23
          const shift = new Vector3()
          if (w === b && h === bodyHeight) shift.x = Math.sign(x) * offset
          else if (d === b && z < 0) {
            mesh.name = 'cabinet-rear-board'
            shift.z = -offset
          } else if (y === height - b / 2) shift.y = offset
          else if (h === b) shift.z = -offset * 0.54
          if (shift.lengthSq()) panels.push({ mesh, origin: mesh.position.clone(), shift })
        }
        mesh.castShadow = mesh.receiveShadow = true
        for (let row = 0; row < cfg.rows; row++) {
          const base = layout.rackBase + row * layout.rowPitch
          if (
            part.position[1] + h / 2 >= base &&
            part.position[1] - h / 2 <= base + layout.rowPitch
          )
            mesh.layers.enable(row + 1)
        }
        if (part.parent) mesh.userData.storagePart = part.parent.userData.storagePart
        ;(part.parent || root).add(mesh)
      }
      continue
    }
    const mesh = new InstancedMesh(cube, palette[kind], parts.length)
    parts.forEach((part, index) =>
      mesh.setMatrixAt(
        index,
        matrix.compose(position.fromArray(part.position), quaternion, scale.fromArray(part.size))
      )
    )
    mesh.castShadow = kind === 'wood' || kind === 'metal'
    mesh.receiveShadow = true
    root.add(mesh)
  }
  // 配置單只輸出櫃體和投影。一般預覽由室內地面直接接收陰影。
  const floor = new Mesh(
    ownGeometry(new PlaneGeometry(Math.max(width, depth) * 3, Math.max(width, depth) * 3)),
    ownMaterial(new ShadowMaterial({ color: '#626262', opacity: 0.12, depthWrite: false }))
  )
  // 分享卡與 PDF 的圖片框比例不同，僅讓投影在方形取景邊緣漸隱。
  floor.material.onBeforeCompile = (shader) => {
    const varying = 'varying vec4 vShadowClip;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvShadowClip = gl_Position;'
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        vec2 edge = abs(vShadowClip.xy / vShadowClip.w);
        gl_FragColor.a *= 1. - smoothstep(.58, .99, max(edge.x, edge.y));
        #include <tonemapping_fragment>
      `
      )
  }
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.13
  floor.receiveShadow = true
  floor.name = 'studio-shadow-catcher'
  floor.visible = false
  root.add(floor)
  const contactCanvas = document.createElement('canvas')
  const padding = 12
  const pixels = 384 / (Math.max(width, depth) + 2 * padding)
  contactCanvas.width = Math.ceil((width + 2 * padding) * pixels)
  contactCanvas.height = Math.ceil((depth + 2 * padding) * pixels)
  const contactContext = contactCanvas.getContext('2d')!
  // 櫃底有輪時環境遮蔽較散，四個輪胎各自保留小而深的接觸陰影。
  contactContext.scale(pixels, pixels)
  contactContext.translate(padding, padding)
  contactContext.fillStyle = cfg.wheelHeight ? '#0006' : '#000b'
  contactContext.filter = `blur(${pixels * (cfg.wheelHeight ? 4 : 2)}px)`
  contactContext.fillRect(0, 0, width, depth)
  contactContext.filter = `blur(${pixels * 0.65}px)`
  contactContext.fillStyle = '#000c'
  if (cfg.wheelHeight) {
    for (const x of [3.3, width - 3.3])
      for (const z of [3.3, depth - 3.3]) contactContext.fillRect(x - 1.05, z - 1.65, 2.1, 3.3)
  } else contactContext.fillRect(0, 0, width, depth)
  const contactMap = new CanvasTexture(contactCanvas)
  textures.push(contactMap)
  const contact = new Mesh(
    ownGeometry(new PlaneGeometry(width + 2 * padding, depth + 2 * padding)),
    ownMaterial(
      new MeshBasicMaterial({
        map: contactMap,
        transparent: true,
        depthWrite: false,
        toneMapped: false
      })
    )
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = -0.04
  Object.assign(contact, { pointerEvents: 'none' })
  root.add(contact)
  // 背面最左側一條貼合櫃體的黑色封閉線槽，不繪製外露電線。
  const channelHeight = height - cfg.wheelHeight
  const channel = new Mesh(
    ownGeometry(new RoundedBoxGeometry(2.5, channelHeight, 1.2, 2, 0.08)),
    ownMaterial(new MeshStandardMaterial({ color: '#252628', roughness: 0.46, metalness: 0.18 }))
  )
  channel.name = 'cable-trunking'
  channel.position.set(left + 1.25, cfg.wheelHeight + channelHeight / 2, -front - 0.6)
  channel.castShadow = true
  root.add(channel)
  const label = (text: string) => {
    const canvas = document.createElement('canvas')
    canvas.height = 112
    const ctx = canvas.getContext('2d')!
    const labelFont = '700 43px "Microsoft JhengHei", sans-serif'
    ctx.font = labelFont
    // 依文字實際寬度加少量內距，縮窄標籤但維持字體大小。
    canvas.width = Math.ceil(ctx.measureText(text).width) + 24
    ctx.fillStyle = '#16191cf2'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#f5f2ec'
    ctx.font = labelFont
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, canvas.width / 2, 56)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    textures.push(map)
    const sprite = new Sprite(
      ownMaterial(
        new SpriteMaterial({
          map,
          transparent: true,
          // 尺寸位於畫面保留區，地面不應遮住文字。
          depthTest: false,
          depthWrite: false,
          toneMapped: false
        })
      )
    )
    sprite.scale.set(canvas.width / canvas.height, 1, 1)
    sprite.renderOrder = 60
    measurements.add(sprite)
  }
  label('寬 ' + width + ' cm')
  label('高 ' + height + ' cm')
  label('深 ' + depth + ' cm')
  root.add(measurements)
  // 尺寸標籤只供閱讀，不攔截背後的 LED 開關。
  measurements.traverse((object) => {
    Object.assign(object, { pointerEvents: 'none' })
  })
  root.scale.setScalar(displayScale)
  const locations = new Group()
  locations.visible = false
  root.add(locations)
  const markerMaterial = ownMaterial(
    new MeshBasicMaterial({
      color: '#ff7029',
      toneMapped: false,
      depthTest: false,
      depthWrite: false
    })
  )
  const markerGeometry = ownGeometry(new TorusGeometry(1, 0.063, 6, 40))
  function mark(kind: string, x: number, y: number, w: number, h: number) {
    const ring = new Mesh(markerGeometry, markerMaterial)
    ring.position.set(x, y, front + 1)
    ring.scale.set(w * 0.74 + 0.5, h * 0.74 + 0.5, 1)
    ring.renderOrder = 90
    ring.name = kind
    Object.assign(ring, { pointerEvents: 'none' })
    locations.add(ring)
  }
  for (const item of layout.hardware)
    mark(
      item.type,
      item.x,
      layout.controlBottom + cfg.clearances.controlHeight - item.y,
      item.width,
      item.height
    )
  for (const row of ledRows) {
    const button = row.switches.children.find((o) => o.name.startsWith('led-switch-'))
    if (button) mark('led-' + row.row, button.position.x, button.position.y, 2, 2)
  }
  const rowGeometry = ownGeometry(new PlaneGeometry(layout.innerWidth, layout.rowPitch - b))
  const rowMaterial = ownMaterial(
    new MeshBasicMaterial({
      color: '#ff8a47',
      opacity: 0.13,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    })
  )
  for (let i = 0; i < cfg.rows; i++) {
    const focus = new Mesh(rowGeometry, rowMaterial)
    focus.name = 'row-' + i
    focus.position.set(
      0,
      layout.rackBase + i * layout.rowPitch + (layout.rowPitch - b) / 2,
      front + 0.2
    )
    focus.renderOrder = 89
    Object.assign(focus, { pointerEvents: 'none' })
    locations.add(focus)
  }
  // 層板遮光後只留下靠近地面的一點漫反射，收納櫃愈高，反光愈弱。
  const floorBounce = new Color(0)
  const floorFlux = new Color(0)
  // 依每個開口離地高度和盒身遮擋估算後方地面的光量，重用顏色避免拖動時配置物件。
  const rearSpill = Array.from({ length: CABINET_COLUMN_CAPACITY }, () => new Color(0))
  const flux = new Color()
  const transmission = cfg.boxColor === 'smoke' ? 0.36 : acrylicBox ? 0.84 : 0.67
  const updateRearSpill = () => {
    for (const color of rearSpill) color.set(0)
    for (let row = 0; row < cfg.rows; row++) {
      const height = rearSlots.x + row * rearSlots.y + rearSlots.z / 2
      const energy = separation ? 0 : 0.074 / (1 + height * 2.1) ** 2
      let sum = 0
      for (let col = 0; col < cfg.columns; col++) {
        const travel = drawers[row * cfg.columns + col]!.group.position.z / (box.length * 0.9)
        const factor = transmission + (1 - transmission) * travel
        sum += factor
        rearSpill[col]!.add(flux.copy(bounce[row]!).multiplyScalar(energy * factor))
      }
      reveal[row] = sum / cfg.columns
    }
  }
  const updateLed = (
    enabled: boolean,
    rows: boolean[],
    color: keyof typeof LED_COLORS,
    installedLayers: number
  ) => {
    floorFlux.set(0)
    for (const item of ledRows) {
      item.parts.visible = item.switches.visible = item.row < installedLayers
      const on = item.parts.visible && enabled && rows[item.row] !== false
      item.material.emissive.set(on ? LED_COLORS[color] : '#000000')
      item.material.emissiveIntensity = on ? 3.8 : 0
      const index = cfg.rows - 1 - item.row
      bounce[index]!.set(on ? LED_COLORS[color] : 0)
      if (on) {
        const height = (layout.rackBase + index * layout.rowPitch) * displayScale
        floorFlux.add(
          bounce[index]!.clone().multiplyScalar(
            (cfg.boxColor === 'smoke' ? 0.032 : acrylicBox ? 0.048 : 0.065) / (1 + height * 2) ** 2
          )
        )
      }
      item.glow.color.set(LED_COLORS[color])
      item.glow.opacity = on ? 0.3 : 0
      item.indicator.emissive.set(on ? '#7ccfa0' : '#000000')
      item.indicator.emissiveIntensity = on ? 0.65 : 0
      item.lights.forEach((light) => {
        light.intensity = on ? (acrylicBox ? 23 : 28) : 0
        light.color.set(LED_COLORS[color])
      })
    }
    floorBounce.copy(floorFlux)
    updateRearSpill()
  }
  updateLed(cfg.ledEnabled, cfg.ledRowEnabled, cfg.ledColor, cfg.ledLayers)
  // 局部座標縮放只影響位置；光源功率依顯示尺度設定，保持不同櫃型亮度接近。
  return {
    root,
    measurements,
    floorBounce,
    rearSpill,
    fitSwitchTargets: (worldPerPixel) => {
      const span = (worldPerPixel * 44) / displayScale
      const wide = Math.max(5, Math.min(span, box.width * 0.75))
      const high = Math.max(5, Math.min(span, layout.rowPitch * 0.86))
      for (const { hit } of ledRows) {
        // 命中區向外延伸，保留抽盒的點擊區，且不可跨過相鄰層中心。
        hit.scale.set(wide / 5, high / Math.min(layout.rowPitch - 0.3, 7), 1)
        hit.position.x = width / 2 - b / 2 + (wide - 5) * 0.34
      }
    },
    pose: () => ({
      layoutKey,
      drawers: drawers.map((o) => o.open),
      storage: storageParts.map((o) => o.open)
    }),
    restorePose: (pose) => {
      if (layoutKey !== pose.layoutKey) return
      drawers.forEach((drawer, i) => {
        drawer.open = !!pose.drawers[i]
        drawer.group.position.z = drawer.open ? box.length * 0.9 : 0
      })
      storageParts.forEach((part, i) => {
        part.open = !!pose.storage[i]
        if (part.rotation) part.group.rotation.y = part.open ? part.rotation : 0
        else part.group.position.z = part.open ? (depth - b * 2 - 0.6) * 0.9 : 0
      })
      updateRearSpill()
      root.updateMatrixWorld(true)
    },
    bounds: (assembled = false) => {
      const shift = assembled ? 0 : separation * Math.max(width, height, depth) * 0.23
      const travel = assembled
        ? 0
        : Math.max(
            drawers.some((d) => d.open) ? box.length * 0.9 : 0,
            ...storageParts.map((p) =>
              p.open ? (p.rotation ? layout.innerWidth / 2 : (depth - b * 2 - 0.6) * 0.9) : 0
            )
          )
      const swing =
        !assembled && storageParts.some((p) => p.open && p.rotation) ? layout.innerWidth * 0.085 : 0
      return new Box3(
        new Vector3(left - shift - swing, 0, -front - shift).multiplyScalar(displayScale),
        new Vector3(right + shift + swing, height + shift, front + travel + 1.3).multiplyScalar(
          displayScale
        )
      )
    },
    poseForPhoto: (assembled) => {
      const parts = [
        ...panels.map((p) => p.mesh),
        ...drawers.map((d) => d.group),
        ...storageParts.map((p) => p.group),
        locations,
        channel,
        measurements,
        floor
      ]
      const restore = parts.map((p) => {
        const { visible } = p,
          position = p.position.clone(),
          rotation = p.rotation.clone()
        return () => {
          p.visible = visible
          p.position.copy(position)
          p.rotation.copy(rotation)
        }
      })
      floor.visible = true
      locations.visible = measurements.visible = false
      if (assembled) {
        channel.visible = true
        for (const p of panels) {
          p.mesh.visible = true
          p.mesh.position.copy(p.origin)
        }
        for (const p of drawers) p.group.position.z = 0
        updateRearSpill()
        for (const p of storageParts)
          if (p.rotation) p.group.rotation.y = 0
          else p.group.position.z = 0
      }
      return () => {
        restore.forEach((fn) => fn())
        updateRearSpill()
        root.updateMatrixWorld(true)
      }
    },
    updateLed,
    locate: (kind) => {
      locations.visible = !!kind
      for (const ring of locations.children) ring.visible = ring.name === kind
    },
    inspect: (mode) => {
      rearPanel.value.z = mode === 'normal' ? 1 : 0
      separation = mode === 'exploded' ? 1 : 0
      updateRearSpill()
      for (const { mesh, shift } of panels)
        mesh.visible = mode !== 'inside' || (!shift.x && !shift.y)
      channel.visible = mode === 'normal'
      if (mode === 'normal') for (const part of storageParts) part.open = false
      for (const drawer of drawers) drawer.open = mode === 'exploded'
    },
    toggleDrawer: (id) => {
      if (drawers[id]) drawers[id].open = !drawers[id].open
    },
    toggleStorage: (id) => {
      if (storageParts[id]) storageParts[id].open = !storageParts[id].open
    },
    animateDrawers: (delta) => {
      let moving = false
      for (const { mesh, origin, shift } of panels) {
        const end = panelTarget.copy(origin).addScaledVector(shift, separation)
        if (mesh.position.distanceToSquared(end) < 0.0001) mesh.position.copy(end)
        else {
          mesh.position.lerp(end, 1 - Math.exp(-10 * Math.min(delta, 0.05)))
          moving = true
        }
      }
      for (const part of storageParts) {
        const axis = part.rotation ? part.group.rotation : part.group.position
        const key = part.rotation ? 'y' : 'z'
        const target = part.open ? part.rotation || (depth - b * 2 - 0.6) * 0.9 : 0
        if (axis[key] === target) continue
        axis[key] += (target - axis[key]) * (1 - Math.exp(-10 * Math.min(delta, 0.05)))
        if (Math.abs(axis[key] - target) < 0.001) axis[key] = target
        else moving = true
      }
      let drawersChanged = false
      for (const drawer of drawers) {
        const target = drawer.open ? box.length * 0.9 : 0
        if (drawer.group.position.z === target) continue
        drawersChanged = true
        drawer.group.position.z +=
          (target - drawer.group.position.z) * (1 - Math.exp(-10 * Math.min(delta, 0.05)))
        if (Math.abs(drawer.group.position.z - target) < 0.01) drawer.group.position.z = target
        else moving = true
      }
      if (drawersChanged) updateRearSpill()
      const open = drawers.reduce((sum, d) => sum + d.group.position.z / box.length, 0)
      const doors = storageParts.some((part) => part.open)
      floorBounce
        .copy(floorFlux)
        .multiplyScalar((1 - (0.68 * open) / Math.max(1, drawers.length)) * (doors ? 0.66 : 1))
      return moving
    },
    target: [0, (height * displayScale) / 2, 0],
    dispose: () => {
      root.traverse((object) => {
        if (object instanceof InstancedMesh) object.dispose()
      })
      geometries.forEach((item) => item.dispose())
      materials.forEach((item) => item.dispose())
      textures.forEach((item) => item.dispose())
    }
  }
}
