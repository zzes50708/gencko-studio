<script setup lang="ts">
import { TresCanvasContext, type TresContext } from '@tresjs/core'
import {
  BufferGeometry,
  Camera,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer
} from 'three'
import { MercatorCoordinate, type Map as VectorMap } from 'maplibre-gl'
import { nextTick, onBeforeUnmount, shallowRef, watch } from 'vue'
import { HOSPITAL_GESTURE, visible3D } from '~/utils/hospitalArchitecture'
import { streetGeometry } from '~/utils/hospitalStreets'
import { drawShopAtlas } from '~/utils/hospitalShopAtlas'
import { maxCars, vehiclePose } from '~/utils/hospitalTraffic'
import { advanceFlow, aspect, initializeFlow, cycle } from '~/utils/hospitalSignals'
import { maxWalkers, walkerPose, type Walker } from '~/utils/hospitalWalkers'
import { maxBuses, passengerPoses, type BusStop } from '~/utils/hospitalTransit'
import { maxVisits, visitPose, type Visit } from '~/utils/hospitalShopping'
import { landmarkGeometry, replacedParts, type Model } from '~/utils/hospitalLandmarkModels'

const props = defineProps<{
  map: VectorMap
  mobile: boolean
  night: boolean
  active: boolean
  simulate: boolean
  model?: Model
}>()
const map = props.map
const layer = 'gencko-street-life'
const camera = new Camera()
const transform = new Matrix4()
const geometry = shallowRef(
  new BufferGeometry().setAttribute('position', new Float32BufferAttribute([], 3))
)
const signs = shallowRef<BufferGeometry>()
const landmark = shallowRef<BufferGeometry>()
let originalFilter: ReturnType<VectorMap['getFilter']>
function drawLandmark(center: [number, number]) {
  if (!props.model) return
  const data = landmarkGeometry(props.model, center, props.night)
  const old = landmark.value
  landmark.value = new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(data.positions, 3))
    .setAttribute('color', new Float32BufferAttribute(data.colors, 3))
  void nextTick(() => {
    old?.dispose()
    if (!disposed) map.triggerRepaint()
  })
}

const atlas = shallowRef<CanvasTexture>()
let atlasKey = ''

// 同一主題平移或縮放只換店面的位置。整個街區共用一張圖集、一次繪製。
function updateSigns(shops: ReturnType<typeof streetGeometry>['shops']) {
  const previous = signs.value
  const oldTexture = atlas.value
  const key = JSON.stringify([props.night, shops.signs])
  if (shops.positions.length && atlasKey !== key) {
    const sheet = drawShopAtlas(props.night, shops.signs)
    if (sheet) {
      const texture = new CanvasTexture(sheet)
      texture.colorSpace = SRGBColorSpace
      texture.anisotropy = 2
      atlas.value = texture
      atlasKey = key
    }
  }
  signs.value =
    shops.positions.length && atlas.value
      ? new BufferGeometry()
          .setAttribute('position', new Float32BufferAttribute(shops.positions, 3))
          .setAttribute('uv', new Float32BufferAttribute(shops.uvs, 2))
      : undefined
  void nextTick(() => {
    previous?.dispose()
    if (oldTexture !== atlas.value) oldTexture?.dispose()
  })
}
// Tres 的事件管理器使用離線節點，不接管地圖上的滑動、縮放與點選。
const events = document.createElement('canvas')
const canvas = map.getCanvas()
const gl = canvas.getContext('webgl2')
let renderer: WebGLRenderer
let disposed = false
let dirty = true
let job: ReturnType<typeof setTimeout> | undefined
let origin: MercatorCoordinate | undefined
let lastZoom = 0
let lastBearing = 0
let lastPitch = 0
let flow: ReturnType<typeof initializeFlow> = []
let walkers: Walker[] = []
let visits: Visit[] = []
let busStops: BusStop[] = []
let lastSecond = -1
let hasMotion = false
let touching = false
let previousTime = 0
let frame: ReturnType<typeof setTimeout> | undefined
const uniforms = {
  seconds: { value: 0 },
  aspects: { value: new Float32Array(cycle) },
  walkerPose: { value: new Float32Array(maxWalkers * 4) },
  boarding: { value: new Float32Array(maxBuses * 4) },
  passengers: { value: 0 },
  shoppers: { value: 0 },
  actions: { value: new Float32Array(maxVisits * 4) },
  doors: { value: new Float32Array(maxVisits * 2) },
  carPose: { value: new Float32Array(maxCars * 4) },
  carAlpha: { value: new Float32Array(maxCars) }
}

// 號誌共用每秒更新的燈色表，車輛透明度的正負號標記煞車狀態。
const vertexShader = `
  attribute vec2 motion;
  uniform float seconds;
  uniform float aspects[${cycle}];
  uniform vec4 walkerPose[${maxWalkers}];
  uniform vec4 boarding[${maxBuses}];
  uniform int passengers;
  uniform int shoppers;
  uniform vec4 actions[${maxVisits}];
  uniform vec2 doors[${maxVisits}];
  uniform vec4 carPose[${maxCars}];
  uniform float carAlpha[${maxCars}];
  varying vec4 tint;
  void main(){
    vec3 p = position;
    tint = color;
    if(motion.x > ${maxCars}.0){
      int person = int(motion.x) - ${maxCars + 1};
      vec4 walk = walkerPose[person];
      if(person < passengers) tint.a *= boarding[person / 3][1 + person % 3];
      float limb = abs(motion.y);
      int customer = person-passengers;
      if(customer>=0 && customer<shoppers){
        vec4 action=actions[customer];
        tint.a*=action.x;
        float seat=action.y;
        if(limb==4.0){
          tint.a*=action.z;
          p.x-=walk.w*0.23;
        }else if(limb==1.0){
          p.x+=seat*max(0.0,0.92-p.z)*0.39;
          p.y+=seat*sign(motion.y)*0.17;
          p.z+=seat*(0.13+max(0.0,0.9-p.z)*0.29);
        }else if(limb==2.0){
          float reach=max(0.0,1.44-p.z);
          p.x+=seat*reach*0.8;
          p.z+=seat*(0.11+reach*0.46);
        }else if(limb<1.0) p.z+=0.11*seat;
      }
      if(limb == 1.0 || limb == 2.0){
        bool leg = limb == 1.0;
        float swing = walk.w * sign(motion.y) * (leg ? 0.41 : -0.38);
        float reach = max(0.0,(leg ? 0.91 : 1.44) - p.z);
        p.x += swing * reach;
        p.z += swing * swing * reach * 0.43;
      }
      if(limb < 1.0) p.z += 0.042 * (1.0 - walk.w * walk.w);
      float c = cos(walk.z), s = sin(walk.z);
      p.xy = walk.xy + mat2(c,s,-s,c) * p.xy;
    } else if(motion.x > 0.0){
      int id = int(motion.x) - 1;
      vec4 pose = carPose[id];
      if(motion.y >= 2.0){
        int door = int(motion.y) - 2;
        p.x += (door % 2 == 0 ? -0.65 : 0.65) * boarding[door / 2].x;
      }
      p.xy = pose.xy + mat2(pose.z, pose.w, -pose.w, pose.z) * p.xy;
      float alpha = carAlpha[id];
      if(motion.y<0.0 && alpha<0.0)tint.a=0.0;
      if(motion.y == 1.0 && alpha < 0.0) {
        tint.rgb = vec3(1.0,0.045,0.012);
        tint.a = min(1.0,tint.a * 2.6);
      }
      tint.a *= abs(alpha);
    } else if(motion.x < 0.0){
      float gust = sin(seconds * 1.45 + dot(position.xy,vec2(0.046,0.021)));
      float ripple = sin(seconds * 2.53 + motion.x);
      p.xy += motion.y * vec2(0.24 * gust + 0.084 * ripple, 0.10 * gust - 0.048 * ripple);
    } else if(motion.y > 0.0){
      int panel=int(motion.y)-1;
      p.xy+=(panel%2==0?-1.0:1.0)*doors[panel/2];
    } else if(motion.y < 0.0){
      int code = int(-motion.y) - 1;
      if(int(aspects[code / 3]) != code % 3) tint.a = 0.0;
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
  }
`
const fragmentShader = `
  varying vec4 tint;
  void main(){
    if(tint.a < 0.01) discard;
    gl_FragColor = tint;
    #include <colorspace_fragment>
  }
`
function stopMotion() {
  clearTimeout(frame)
  frame = undefined
  previousTime = 0
}
function playing() {
  return !disposed && !touching && props.active && !document.hidden && hasMotion
}
// 在 MapLibre 判定為拖曳前就讓出畫面，第二根手指仍在螢幕上時不恢復。
function touchStart() {
  touching = true
  stopMotion()
}
function touchEnd(event: TouchEvent) {
  touching = event.touches.length > 0
  if (!touching) animate()
}
function updateMotion() {
  const now = performance.now()
  let dt = 0
  if (playing() && !dirty && !map.isMoving()) {
    if (previousTime) {
      dt = Math.min((now - previousTime) / 1000, 0.15)
      uniforms.seconds.value += dt
      advanceFlow(flow, uniforms.seconds.value, dt, walkers)
    }
    previousTime = now
  }
  const second = Math.floor(uniforms.seconds.value)
  for (const stop of busStops)
    passengerPoses(stop, uniforms.walkerPose.value, stop.index * 3, uniforms.boarding.value)
  for (let i = 0; i < walkers.length; i++)
    walkerPose(
      walkers[i],
      uniforms.walkerPose.value,
      (i + uniforms.passengers.value + visits.length) * 4,
      dt
    )
  if (second !== lastSecond) {
    for (let i = 0; i < cycle; i++) uniforms.aspects.value[i] = aspect(second, i)
    lastSecond = second
  }
  for (let i = 0; i < flow.length; i++) {
    const { car, distance, velocity } = flow[i]
    const opacity = vehiclePose(car, distance, uniforms.carPose.value, i * 4)
    uniforms.carAlpha.value[i] = (
      car.ride
        ? car.ride.elapsed >= 0 && car.ride.elapsed < car.ride.returnAt
        : velocity < car.speed * 0.85
    )
      ? -opacity
      : opacity
  }
  for (let i = 0; i < visits.length; i++)
    visitPose(
      visits[i],
      uniforms.seconds.value,
      dt,
      uniforms.carPose.value,
      uniforms.carAlpha.value,
      uniforms.walkerPose.value,
      (uniforms.passengers.value + i) * 4,
      uniforms.actions.value,
      uniforms.doors.value,
      i
    )
}
// 只在地圖完成上一幀後約下一幀。操作中交給 MapLibre 排程，隱藏或暫停時完全停止。
function animate() {
  if (!playing() || frame !== undefined || dirty || map.isMoving()) return
  const interval = 1000 / (props.mobile ? 20 : 30)
  frame = setTimeout(
    () => {
      frame = undefined
      if (playing() && !dirty && !map.isMoving()) map.triggerRepaint()
    },
    Math.max(0, interval - (performance.now() - previousTime) - 8)
  )
}
function visibilityChanged() {
  stopMotion()
  if (document.hidden) touching = false
  if (!disposed && props.active && !document.hidden) map.triggerRepaint()
}
watch(() => props.active, visibilityChanged)

function sharedRenderer() {
  renderer = new WebGLRenderer({ canvas, context: gl!, alpha: true })
  renderer.autoClear = false
  // 畫布大小與 WebGL 生命週期由 MapLibre 管理，Tres 卸載時只能釋放自己的資源。
  renderer.setSize = () => {}
  renderer.setPixelRatio = () => {}
  renderer.forceContextLoss = () => {}
  return renderer
}

const streetGroup = shallowRef<import('three').Group>()
function rebuild() {
  job = undefined
  if (
    disposed ||
    map.isMoving() ||
    map.getZoom() < (props.model ? 14 : 16) ||
    map.getPitch() < 1 ||
    map.getGlobalState()[HOSPITAL_GESTURE]
  )
    return
  // 固定地標共用投影矩陣，平移、旋轉及縮放時不重建網格。
  if (origin && landmark.value && !props.simulate) {
    dirty = false
    return
  }
  const center = map.getCenter()
  const anchor = MercatorCoordinate.fromLngLat(center)
  const scale = anchor.meterInMercatorCoordinateUnits()
  const zoom = map.getZoom()
  const radius = Math.max(85, Math.min(650, (props.mobile ? 480 : 600) * 2 ** (16.5 - zoom)))
  if (
    origin &&
    Math.abs(lastBearing - map.getBearing()) < 10 &&
    Math.abs(lastPitch - map.getPitch()) < 8 &&
    Math.abs(lastZoom - zoom) < 0.45 &&
    Math.hypot(origin.x - anchor.x, origin.y - anchor.y) / scale < radius * 0.13
  ) {
    dirty = false
    animate()
    return
  }
  drawLandmark([center.lng, center.lat])
  transform.makeTranslation(anchor.x, anchor.y, 0).scale(new Vector3(scale, scale, scale))
  origin = anchor
  if (!props.simulate) {
    dirty = false
    return
  }
  const layers = [
    'building-3d',
    'road_minor',
    'road_secondary_tertiary',
    'road_trunk_primary'
  ].filter((id) => map.getLayer(id))
  const features = map.queryRenderedFeatures(undefined, { layers })
  const batch = streetGeometry(
    features,
    [center.lng, center.lat],
    radius,
    props.mobile,
    props.night,
    map.querySourceFeatures('openmaptiles', {
      sourceLayer: 'poi',
      filter: [
        'match',
        ['coalesce', ['get', 'subclass'], ['get', 'class']],
        [
          'convenience',
          'restaurant',
          'beverages',
          'fast_food',
          'cafe',
          'bakery',
          'motorcycle',
          'hairdresser'
        ],
        true,
        false
      ]
    })
  )
  const next = new BufferGeometry()
  next.setAttribute('position', new Float32BufferAttribute(batch.positions, 3))
  next.setAttribute('color', new Float32BufferAttribute(batch.colors, 4))
  next.setAttribute('motion', new Float32BufferAttribute(batch.motion, 2))
  updateSigns(batch.shops)
  walkers = batch.walkers
  flow = initializeFlow(batch.vehicles, uniforms.seconds.value, walkers, visits, batch.visits)
  visits = batch.visits
  uniforms.shoppers.value = visits.length
  busStops = batch.busStops
  uniforms.passengers.value = batch.counts.passengers
  hasMotion = !!(
    visits.length ||
    walkers.length ||
    flow.length ||
    batch.counts.trees ||
    batch.counts.junctions
  )
  const old = geometry.value
  geometry.value = next
  lastZoom = zoom
  lastBearing = map.getBearing()
  lastPitch = map.getPitch()
  dirty = false
  void nextTick(() => {
    old.dispose()
    if (!disposed) map.triggerRepaint()
  })
}
function invalidate() {
  stopMotion()
  dirty = true
  clearTimeout(job)
  job = undefined
}
function schedule() {
  if (!dirty) {
    animate()
    return
  }
  if (dirty && !job && !map.isMoving() && !map.getGlobalState()[HOSPITAL_GESTURE])
    job = setTimeout(rebuild, 0)
}
function mount(context: TresContext) {
  context.renderer.loop.stop()
  if (disposed || !map.getLayer('building-3d')) return
  const order = map.getLayersOrder()
  map.addLayer(
    {
      id: layer,
      type: 'custom',
      renderingMode: '3d',
      render(gl, args) {
        if (
          !origin ||
          map.getZoom() < (props.model ? 14 : 16) ||
          map.getPitch() < 1 ||
          (!props.model && props.mobile && map.getGlobalState()[HOSPITAL_GESTURE])
        )
          return
        camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(transform)
        if (props.simulate) {
          const moving = props.mobile && map.getGlobalState()[HOSPITAL_GESTURE]
          if (streetGroup.value) streetGroup.value.visible = !moving
          if (!moving) updateMotion()
        }
        renderer.resetState()
        renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
        renderer.render(context.scene.value, camera)
      }
    },
    order[order.indexOf('building-3d') + 1]
  )
  if (props.model) {
    originalFilter = map.getFilter('building-3d')
    if (originalFilter)
      map.setFilter('building-3d', [
        'all',
        visible3D,
        ['!', ['in', ['id'], ['literal', replacedParts(props.model)]]]
      ])
    rebuild()
  }
  map.on('movestart', invalidate)
  map.on('idle', schedule)
  canvas.addEventListener('touchstart', touchStart, { passive: true })
  canvas.addEventListener('touchend', touchEnd, { passive: true })
  canvas.addEventListener('touchcancel', touchEnd, { passive: true })
  document.addEventListener('visibilitychange', visibilityChanged)
}
watch(
  () => [props.night, props.mobile],
  () => {
    origin = undefined
    invalidate()
    map.triggerRepaint()
  }
)
onBeforeUnmount(() => {
  disposed = true
  stopMotion()
  canvas.removeEventListener('touchstart', touchStart)
  canvas.removeEventListener('touchend', touchEnd)
  canvas.removeEventListener('touchcancel', touchEnd)
  document.removeEventListener('visibilitychange', visibilityChanged)
  clearTimeout(job)
  map.off('movestart', invalidate)
  map.off('idle', schedule)
  if (map.getLayer(layer)) map.removeLayer(layer)
  if (originalFilter && map.getLayer('building-3d')) map.setFilter('building-3d', originalFilter)
  landmark.value?.dispose()
  geometry.value.dispose()
  signs.value?.dispose()
  atlas.value?.dispose()
})
</script>

<template>
  <TresCanvasContext
    v-if="gl"
    :canvas="events"
    window-size
    :renderer="sharedRenderer"
    render-mode="manual"
    @ready="mount"
  >
    <TresMesh v-if="landmark" :geometry="landmark" :frustum-culled="false">
      <TresMeshBasicMaterial vertex-colors :tone-mapped="false" :side="DoubleSide" />
    </TresMesh>
    <TresGroup v-if="simulate" ref="streetGroup">
      <TresMesh :geometry="geometry" :frustum-culled="false">
        <TresShaderMaterial
          :vertex-shader="vertexShader"
          :fragment-shader="fragmentShader"
          :uniforms="uniforms"
          vertex-colors
          transparent
          :side="DoubleSide"
          :force-single-pass="true"
        />
      </TresMesh>
      <TresMesh v-if="signs && atlas" :geometry="signs" :frustum-culled="false">
        <TresMeshBasicMaterial :map="atlas" :tone-mapped="false" :side="DoubleSide" />
      </TresMesh>
    </TresGroup>
  </TresCanvasContext>
</template>
