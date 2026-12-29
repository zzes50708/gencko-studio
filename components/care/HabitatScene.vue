<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLoop, useTres } from '@tresjs/core'
import { OrbitControls } from '@tresjs/cientos'
import { DirectionalLight, Vector3 } from 'three'
import type { Object3D, PerspectiveCamera } from 'three'
import type { OrbitControls as ThreeOrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { createHabitatModel } from '~/utils/habitat-model'
import { habitatLayout, HABITAT_SIZES } from '~/utils/habitat-parts'
import type { HabitatConfig, HabitatCommand, HabitatPartId } from '~/utils/habitat-parts'

const props = defineProps<{
  playing: boolean
  zone: number
  config: HabitatConfig
  selected: HabitatPartId
  roof: boolean
  command: HabitatCommand
  reducedMotion: boolean
  touchMode: boolean
}>()
const emit = defineEmits<{
  temperature: [zone: number]
  select: [id: HabitatPartId]
  ready: []
  change: []
  pins: [{ x: number; y: number }[]]
}>()
const { camera, sizes, invalidate } = useTres()
const model = createHabitatModel(invalidate, props.touchMode)
const small = () => props.config.size === 'compact'
// 寬畫布降低俯角以增加正面可視面積，手機保留足夠俯角看見缸內配置。
const home = (): [number, number, number] => {
  const mobile = props.touchMode
  if (props.config.mode === 'eco')
    return small() ? [1.86, 2.16, 7.36] : [2.58, mobile ? 4.28 : 3.38, 10.3]
  return small()
    ? [2.86, mobile ? 3.45 : 2.8, mobile ? 7.65 : 9.6]
    : [3.75, mobile ? 4.85 : 4.1, mobile ? 10.25 : 12.5]
}
const center = (): [number, number, number] => (small() ? [0.27, 0.94, 0] : [0.3, 1.37, 0])
const initialPosition = home(),
  initialTarget = center()
let following = false
let followScale = 1
function setFollowing(active: boolean) {
  following = active
  // 跟拍時略過前景玻璃和橫框，避免下坡時擋住守宮。
  model.shell.visible = !active
  if (!active) followScale = 1
}
const sun = new DirectionalLight('#fff8eb', 3.2)
sun.position.set(-2.5, 8, 2)
sun.castShadow = true
sun.shadow.mapSize.set(props.touchMode ? 512 : 1024, props.touchMode ? 512 : 1024)
Object.assign(sun.shadow.camera, {
  left: -4.7,
  right: 4.7,
  top: 4.7,
  bottom: -4.7,
  near: 0.5,
  far: 30
})
sun.shadow.normalBias = 0.012
sun.shadow.bias = -0.00016
sun.shadow.camera.updateProjectionMatrix()
const controls = ref<{ instance: ThreeOrbitControls } | null>(null)
const { onBeforeRender } = useLoop()
const target = new Vector3(...center())
const destination = new Vector3(...home())
const next = new Vector3()
const offset = new Vector3()
let overviewDistance = destination.distanceTo(target)
let lift = 0
let moving = false
const anchors = computed(() =>
  habitatLayout(props.config).parts.map((part) => model.anchors[part.id])
)
const projected = new Vector3()
const lastCamera = new Vector3()
const lastDirection = new Vector3()
let lastAspect = 0
watch(
  () => props.config,
  (config) => {
    sun.intensity = config.mode === 'eco' ? 3.55 : 3.2
    model.configure(config)
    lastAspect = 0
    invalidate()
  },
  { immediate: true }
)
watch(
  () => props.zone,
  () => {
    lastAspect = 0
    invalidate()
  }
)
watch(
  () => props.playing,
  () => invalidate()
)
model.ground.onAfterRender = () => {
  if (!camera.value || props.selected !== 'tank') return
  const cam = camera.value as PerspectiveCamera
  const direction = cam.getWorldDirection(projected)
  if (
    lastCamera.equals(cam.position) &&
    lastDirection.equals(direction) &&
    lastAspect === cam.aspect
  )
    return
  lastCamera.copy(cam.position)
  lastDirection.copy(direction)
  lastAspect = cam.aspect
  emit(
    'pins',
    [...anchors.value, ...model.screenAnchors].map((anchor) => {
      projected.copy(anchor).project(camera.value!)
      return { x: (1 + projected.x) * 50, y: (1 - projected.y) * 50 }
    })
  )
}

let dragDistance = 0
let isDragging = false
const startDrag = () => {
  dragDistance = 0
  isDragging = true
  moving = false
}
const changed = () => {
  if (isDragging) {
    dragDistance++
    if (following) {
      setFollowing(false)
      emit('change')
      invalidate()
    }
  }
}
const stopDrag = () => {
  isDragging = false
}

watch(
  () => props.selected,
  (value) => {
    model.setSelected(value)
    invalidate()
  },
  { immediate: true }
)
watch(
  () => props.roof,
  (value) => {
    model.lid.visible = value
    invalidate()
  },
  { immediate: true }
)

const setView = () => {
  const cam = camera.value as PerspectiveCamera | undefined
  const control = controls.value?.instance
  if (!cam || !control) return
  const { type, value } = props.command
  if (following && type === 'zoom') {
    followScale = Math.min(2.2, Math.max(0.82, followScale * Number(value)))
    moving = true
    invalidate()
    return
  }
  if (following && type === 'rotate') emit('change')
  setFollowing(value === 'follow')
  if (type === 'view' || type === 'focus') {
    lift = value === 'heat' ? 1.85 : 0
    target.fromArray(center())
    if (type === 'focus' && value !== 'tank') {
      target.copy(model.anchors[value as HabitatPartId])
      if (value === 'heat') {
        target.y = 0.68
        destination.copy(target).add(new Vector3(1.35, 1.28, 3.75))
      } else if (value === 'thermometer')
        destination.copy(target).add(new Vector3(-0.45, 0.82, 2.75))
      else if (value === 'hide') {
        if (props.config.mode === 'starter') target.y -= 0.55
        destination.copy(target).add(new Vector3(-0.66, 1.22, 3.25))
      } else destination.copy(target).add(new Vector3(-0.36, 2.28, 2.25))
    } else if (value === 'top' || value === 'front') {
      // 窄螢幕也要容納後緣兩側溫區，並保留箱外溫度計的位置。
      const fit = (small() ? 2.96 : 4.02) / (Math.tan((cam.fov * Math.PI) / 360) * cam.aspect)
      if (value === 'top') {
        destination.set(target.x, Math.max(small() ? 7.65 : 10.05, fit + (small() ? 2 : 3)), 0.84)
      } else {
        destination.set(target.x, small() ? 2.17 : 3.18, Math.max(small() ? 6.55 : 8.42, fit + 1.5))
      }
    } else destination.fromArray(home())
    if (!following && props.selected === 'tank') overviewDistance = destination.distanceTo(target)
  } else if (type === 'zoom') {
    offset.copy(cam.position).sub(target)
    offset.setLength(Math.min(20, Math.max(1.8, offset.length() * Number(value))))
    destination.copy(target).add(offset)
  } else {
    offset
      .copy(cam.position)
      .sub(target)
      .applyAxisAngle(new Vector3(0, 1, 0), Number(value))
    destination.copy(target).add(offset)
  }
  if (props.reducedMotion) {
    cam.position.copy(destination)
    control.target.copy(target)
    control.update()
  } else moving = true
  invalidate()
}
watch(() => props.command.serial, setView)

const followOffset = new Vector3(0.12, 1.16, 2.35)
// 以鏡頭空間的透視邊界決定等比放大倍率與偏移。投影、標號和射線選取共用同一台相機。
const point = new Vector3()
function frameOverview(cam: PerspectiveCamera, control: ThreeOrbitControls) {
  const w = sizes.width.value
  const h = sizes.height.value
  if (!w || !h) return
  const distance = cam.position.distanceTo(control.target)
  if (following || props.selected !== 'tank') {
    if (cam.view?.enabled) cam.clearViewOffset()
    return
  }
  // 以正常觀看距離作為取景基準。手動縮放只改變實際鏡距，避免自動取景抵銷手勢。
  const zoomOffset = distance - overviewDistance
  cam.updateMatrixWorld()
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const corner of model.framePoints) {
    point.copy(corner).applyMatrix4(cam.matrixWorldInverse)
    point.z += zoomOffset
    if (point.z >= -cam.near) return
    const x = -point.x / point.z
    const y = point.y / point.z
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  // 保留浮空螢幕和底部安全邊距，旋轉時以寬、高較先觸邊的一側為準。
  const gutter = Math.max(9, w * 0.036)
  const head = props.zone < 0 ? 12 : w < 420 ? 75 : 85
  const foot = 10
  const scale = Math.min((w - 2 * gutter) / (right - left), (h - head - foot) / (bottom - top))
  if (!(scale > 0)) return
  const ratio = h / (2 * Math.tan((cam.fov * Math.PI) / 360) * scale)
  const dx = (w * (1 - ratio) + (left + right) * scale * ratio) / 2
  const dy = (h * (1 - ratio) + ((top + bottom) * scale - head + foot) * ratio) / 2
  const view = cam.view
  if (
    view?.enabled &&
    view.fullWidth === w &&
    view.fullHeight === h &&
    view.offsetX === dx &&
    view.offsetY === dy &&
    view.width === w * ratio
  )
    return
  cam.setViewOffset(w, h, dx, dy, w * ratio, h * ratio)
  lastAspect = 0
}

function advanceScene(delta: number) {
  if (props.playing) {
    model.walker.advance(Math.min(delta, 0.075))
    invalidate()
  }
  if (following) {
    target.copy(model.walker.focus).add(model.walker.root.position)
    // 跟進洞口時壓低視線，避免鏡頭只看到洞頂。
    const { y, z } = model.walker.focus
    const enter =
      Math.min(1, Math.max(0, (0.61 - z) * 1.7)) * Math.min(1, Math.max(0, (0.8 - y) * 2.7))
    followOffset.set(model.walker.gaze.x * 0.97 * (1 - enter), 1.2 - 0.923 * enter, 2.24)
    destination.copy(target).addScaledVector(followOffset, followScale)
    if (props.playing) moving = true
  }
  if (controls.value?.instance)
    controls.value.instance.dampingFactor = 1 - Math.exp(-9 * Math.min(delta, 0.05))
  const remaining = lift - model.enclosure.position.y
  if (Math.abs(remaining) > 0.001) {
    model.enclosure.position.y += remaining * (1 - Math.exp(-9 * Math.min(delta, 0.05)))
    invalidate()
  } else model.enclosure.position.y = lift
  if (!moving || !camera.value || !controls.value?.instance) return
  const control = controls.value.instance
  // 指數阻尼依時間計算，避免不同刷新率改變操作速度。
  const k = 1 - Math.exp(-9 * Math.min(delta, 0.05))
  // 從背面切換視角時沿球面過渡，避免穿越箱體。
  offset.copy(camera.value.position).sub(control.target)
  const radius = offset.length()
  next.copy(destination).sub(target)
  const angle = Math.atan2(offset.x, offset.z)
  const turn = Math.atan2(next.x, next.z) - angle
  offset.setFromSphericalCoords(
    radius + (next.length() - radius) * k,
    Math.acos(offset.y / radius) * (1 - k) + Math.acos(next.y / next.length()) * k,
    angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * k
  )
  control.target.lerp(target, k)
  camera.value.position.copy(control.target).add(offset)
  control.update()
  // 切換缸型及預設視角時，沿途也保持整個箱體入鏡。
  if (props.command.type === 'view' && !following && props.selected === 'tank') {
    // 從近拍拉回時，先讓相機退出箱體，再以外框計算完整取景。
    overviewDistance = Math.max(
      destination.distanceTo(target) * 0.8,
      camera.value.position.distanceTo(control.target)
    )
  }
  if (
    camera.value.position.distanceToSquared(destination) < 0.00005 &&
    control.target.distanceToSquared(target) < 0.00005
  )
    moving = false
  else invalidate()
}
onBeforeRender(({ delta }) => {
  advanceScene(delta)
  const cam = camera.value as PerspectiveCamera | undefined
  const control = controls.value?.instance
  if (cam && control) frameOverview(cam, control)
})

const selectObject = (event: {
  point?: Vector3
  object?: Object3D
  stopPropagation?: () => void
}) => {
  // 拖曳旋轉不誤觸設備選取。
  if (dragDistance > 3) return
  if (props.zone >= 0 && event.point) {
    event.stopPropagation?.()
    const length = HABITAT_SIZES[props.config.size][0] / 10
    emit('temperature', Math.max(0, Math.min(2, Math.floor((event.point.x / length + 0.5) * 3))))
    return
  }
  let object = event.object
  while (object && !object.userData.partId) object = object.parent || undefined
  if (!object?.userData.partId) return
  event.stopPropagation?.()
  emit('select', object.userData.partId as HabitatPartId)
}
onMounted(async () => {
  await model.walker.ready
  invalidate()
  emit('ready')
})
onBeforeUnmount(() => {
  model.dispose()
  sun.dispose()
})
</script>

<template>
  <TresPerspectiveCamera
    :position="initialPosition"
    :fov="touchMode ? 42 : 36"
    :near="0.1"
    :far="100"
  />
  <OrbitControls
    ref="controls"
    :target="initialTarget"
    :enable-pan="false"
    :enable-zoom="touchMode"
    :enable-damping="!reducedMotion"
    :damping-factor="0.1"
    :rotate-speed="0.55"
    :min-polar-angle="0.08"
    :max-polar-angle="1.48"
    :min-distance="1.8"
    :max-distance="20"
    @start="startDrag"
    @end="stopDrag"
    @change="changed"
  />
  <TresPointLight
    v-if="config.mode === 'eco'"
    :position="[-0.67, small() ? 1.91 : 2.82, 0.48]"
    :intensity="small() ? 1.23 : 2.72"
    :distance="4.2"
    color="#ffe5bb"
  />
  <TresAmbientLight :intensity="config.mode === 'eco' ? 0.73 : 1.25" color="#f6f4ed" />
  <primitive :object="sun" :dispose="null" />
  <TresDirectionalLight :position="[5, 4, -5]" :intensity="0.9" color="#dae9ee" />
  <primitive :object="model.root" :dispose="null" @click="selectObject" />
</template>
