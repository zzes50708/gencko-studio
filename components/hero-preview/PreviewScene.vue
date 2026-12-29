<script setup lang="ts">
import type { Runtime, Control } from './controls'
import { sampleBed } from './eclipse'
import * as T from 'three'
import { useLoop, useTresContext } from '@tresjs/core'
import { last } from './exhibits'
import { createAtmosphere } from './atmosphere'
import { createWorlds } from './worlds'
import { createOpening } from './opening'
import { disposeScene } from './gallery'
import { studio, createDust } from './studio'

const props = defineProps<{
  runtime: Runtime
  control: Control
  progress: number
  compact: boolean
  pointer: { x: number; y: number }
}>()
const emit = defineEmits<{
  chapter: [index: number]
  playhead: [value: number]
  ready: []
  unavailable: []
}>()
const { scene, camera, renderer } = useTresContext()
const { onBeforeRender, start, stop } = useLoop()
const abort = new AbortController()
const animal = createOpening()
// 每一幕只在可見範圍內累積時間，避免兩次繪製加速演示。
const elapsed = new Float64Array(last + 1)
const { particles, time, transit } = createDust()
particles.geometry.setDrawRange(0, 1400)
const world = new T.Group()
const atmosphere = createAtmosphere(props.compact)
const bed = sampleBed()
world.add(bed.root)
world.add(animal.group, particles, atmosphere.root)
const worlds = createWorlds(props.compact, world, bed.shadow)
let mapKey = ''
let mirrorReady = false
function show(index: number) {
  const item = worlds.show(index)
  if (index === 2) {
    const rows = props.runtime.hospitals
    if (rows !== lastRows || !mapKey) {
      lastRows = rows
      const sites = rows?.filter((row) => row.geocode_source) ?? []
      const key = JSON.stringify(sites.map((row) => [row.city, row.latitude, row.longitude]))
      if (mapKey !== key) worlds.get[2]().populate(sites)
      mapKey = key
    }
  }
  if (index === 5 && !mirrorReady) {
    animal.group.traverse((node) => node.layers.enable(1))
    key.layers.enable(1)
    rim.layers.enable(1)
    mirrorReady = true
  }
  return item
}
let lastRows: Runtime['hospitals']
const rim = new T.DirectionalLight('#ffad73', 3.6)
rim.position.set(2, 4, -4)
world.add(rim)
const key = new T.DirectionalLight(0xfff4e6, 2.85)
key.position.set(-5, 1, 3)
world.add(key)
let pipeline: ReturnType<typeof studio> | undefined
let lastDraw = 0,
  frames = 0,
  sample = 0,
  slow = 0,
  fast = 0
let warmIndex = 0
const warm = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType })
function monitor(now: number) {
  if (lastDraw) {
    sample += now - lastDraw
    frames++
  }
  lastDraw = now
  if (sample < 1100) return
  const state = props.runtime
  state.fps = Math.round((frames * 1000) / sample)
  frames = sample = 0
  slow = state.fps < 48 ? slow + 1 : 0
  fast = state.fps >= 57 ? fast + 1 : 0
  // 連續慢幀才降級，回升需更久，避免反覆重建後製緩衝區。
  if (slow >= 2 || fast >= 7) {
    const step = slow ? -1 : 1
    state.quality = T.MathUtils.clamp(Math.round(state.quality * 10) + step, 7, 10) / 10
    slow = fast = 0
  }
}
watch(
  () => props.runtime.active,
  (active) => {
    lastDraw = frames = sample = slow = fast = 0
    if (active) start()
    else stop()
  }
)
let loaded = false,
  presented = false
onMounted(async () => {
  const root = scene.value
  root.add(world)
  if (!props.runtime.active) stop()
  root.background = new T.Color('#090a0d')
  root.fog = new T.FogExp2('#090a0d', 0.025)
  root.environmentIntensity = 0.27
  renderer.replaceRenderFunction((done) => {
    const view = camera.activeCamera.value,
      gl = renderer.instance
    if (
      !props.runtime.active ||
      !loaded ||
      !(view instanceof T.PerspectiveCamera) ||
      !(gl instanceof T.WebGLRenderer)
    ) {
      done()
      return
    }
    const now = performance.now()
    try {
      pipeline ??= studio(gl, root, view)
      if (presented) monitor(now)
      pipeline.draw(view, props.runtime.quality, range + 0.48 * rack, rack, shutter, p, prepare)
      if (!presented) {
        presented = true
        emit('ready')
      } else if (
        warmIndex <= last &&
        Math.abs(p - props.progress * last) < 0.001 &&
        !props.control.held
      ) {
        // 每幀最多預熱一幕，操作時優先繪製使用者正在看的畫面。
        const old = gl.getRenderTarget()
        try {
          if (warmIndex === 0) {
            pipeline.warmTransition(warm)
          } else {
            show(warmIndex)
            animal.animal.visible = false
            gl.setRenderTarget(warm)
            gl.render(root, view)
          }
          warmIndex++
          lastDraw = 0
        } finally {
          gl.setRenderTarget(old)
          if (warmIndex > last) warm.dispose()
        }
      } else if (
        warmIndex > last &&
        !props.control.held &&
        Math.abs(p - props.progress * last) < 0.001
      ) {
        // 預熱展幕時圖片可能還在下載。鏡頭停穩後每幀只上傳一張，避免轉場集中上傳。
        const photo = worlds.get[4]().decoded.pop()
        if (photo) gl.initTexture(photo)
      }
    } catch (error) {
      console.error(error)
      loaded = false
      emit('unavailable')
    }
    done()
  })
  try {
    await animal.load(abort.signal)
    if (!abort.signal.aborted) {
      p = props.progress * last
      bed.ground(animal.animal)
    }
    loaded = !abort.signal.aborted
  } catch {
    if (!abort.signal.aborted) emit('unavailable')
  }
})
onBeforeUnmount(() => {
  stop()
  abort.abort()
  warm.dispose()
  loaded = false
  renderer.replaceRenderFunction(() => {})
  scene.value.remove(world)
  scene.value.environment = null
  scene.value.fog = null
  pipeline?.dispose()
  atmosphere.dispose()
  animal.dispose()
  disposeScene(world)
  if (mirrorReady) worlds.get[5]().dispose()
})
const focus = new T.Vector3(),
  offset = new T.Vector2()
const eye = new T.Vector3(-1.456, 1.078, -1.824)
const center = new T.Vector3(0, 0.25, 0)
const { damp, smoothstep } = T.MathUtils
let p = props.progress * last,
  chapter = -1,
  shutter = 0,
  range = 11,
  rack = 0,
  yaw = 0,
  tilt = 0,
  speed = 1
onBeforeRender(({ delta }) => {
  const view = camera.activeCamera.value
  if (!(view instanceof T.PerspectiveCamera)) return
  if (!loaded || !props.runtime.active) return
  const dt = Math.min(delta, 0.1)
  const control = props.control
  const manual = control.held || control.yaw !== 0 || control.pitch !== 0
  speed = manual ? 0 : damp(speed, 1, 3, dt)
  yaw = damp(yaw, control.yaw, manual ? 32 : 3.8, dt)
  tilt = damp(tilt, control.pitch, manual ? 32 : 3.8, dt)
  props.runtime.mode = control.held ? 'drag' : manual ? 'hold' : speed < 0.98 ? 'return' : 'auto'
  time.value += dt * speed

  particles.rotation.y = time.value * 0.018
  const target = control.held ? p : props.progress * last
  const gap = target - p
  const phase = Math.abs(p - Math.round(p))
  const rate = Math.abs(gap) > 1.1 ? 3 : 1.25 - 0.62 * smoothstep(phase, 0.12, 0.4)
  const step = Math.min(dt, 0.095) * rate
  const prev = p
  p =
    Math.abs(gap) < 0.0005
      ? target
      : p + T.MathUtils.clamp(damp(p, target, control.damping, dt) - p, -step, step)
  if (prev !== p || chapter < 0) emit('playhead', p / last)
  if (!manual) {
    offset.x = damp(offset.x, props.pointer.x, 5, dt)
    offset.y = damp(offset.y, props.pointer.y, 5, dt)
  }
  const next = Math.round(p)
  if (chapter !== next) {
    chapter = next
    emit('chapter', chapter)
  }
  shutter = smoothstep(p % 1, 0.225, 0.775)
  if (shutter === 1) shutter = 0
  if (presented)
    for (let i = 0; i <= last; i++) {
      elapsed[i] = Math.abs(p - i) < 0.775 ? elapsed[i]! + dt * speed : 0
    }
  animal.animate(time.value, offset, dt)
  try {
    prepare(false)
  } catch (error) {
    console.error(error)
    loaded = false
    emit('unavailable')
  }
})

// 交界處用相同的時間取樣兩個鏡位，避免回捲時依靠上一幀的影像。
function prepare(adjacent: boolean) {
  const view = camera.activeCamera.value
  if (!(view instanceof T.PerspectiveCamera)) return
  const frame = Math.floor(p) + (adjacent ? 1 : 0)
  const chapter = shutter === 0 ? Math.round(p) : frame
  const current = show(chapter)
  animal.display(chapter === 5)
  animal.animal.visible = chapter === 0 || chapter === 3 || chapter === 5
  const portrait = smoothstep(1.25 - view.aspect, 0, 0.75)
  const phase = p - chapter
  const cut = smoothstep(Math.abs(phase), 0.1, 0.72)
  const swing = Math.sign(phase) * cut
  const t = time.value
  key.intensity = chapter === 0 ? 1.25 : chapter === 3 ? 1.6 : chapter === 5 ? 3.4 : 2.85
  key.position.set(-5 + 0.85 * Math.sin(t * 0.42), 1.2 + 0.54 * Math.sin(t * 0.62), 3 + swing)
  atmosphere.update(chapter, t, portrait, offset.x, swing)

  const macro = chapter === 3
  const shop = chapter === 5

  animal.sideLight.intensity = macro ? 17 : animal.animal.visible ? 16 : 14
  rim.intensity = chapter === 0 ? 4.6 : shop ? 1.65 : macro ? 0.32 : 4.2
  rim.position.set(-3 + Math.sin(t * 0.34) * 2, chapter === 0 ? -4 : 4, -4)
  scene.value.environmentIntensity = animal.animal.visible ? 0.68 : 0.84
  const local = elapsed[chapter]!
  const zoom = 0.5 - 0.5 * Math.cos(Math.max(0, local - 1.1) * 0.82)
  animal.animal.rotation.y = shop ? worlds.get[5]().turn(local) : 0
  if (shop) key.position.set(-4.5, 5.8, -3.8)
  if (current) current.animate(local, portrait)
  const idle = 0.036 * Math.sin(t * 0.52)
  let bearing = -1.25,
    pitch = 1.03 + 0.091 * Math.sin(t * 0.35),
    roll = -0.07 + 0.09 * Math.sin(t * 0.38)
  range = 15.6 + portrait * 20.6 + Math.max(0, 1.68 - view.aspect) * 5 * (1 - portrait)
  focus.copy(center)
  if (macro) {
    focus.copy(eye)
    bearing = -2.09
    pitch = 0.22
    roll = 0
    range = (1.16 + portrait * 1.06) * (1 - 0.31 * zoom)
  } else if (shop) {
    bearing = -3.5
    pitch = 0.53
    roll = 0.065
    range = 17.15 + portrait * 17.5
    focus.set(0, 0.49 - 0.38 * portrait, 0)
  } else if (current) {
    bearing = chapter === 4 ? -0.08 * (1 - portrait) : 0.07
    pitch = chapter === 2 ? 0.04 : 0.02
    roll = 0
    focus.set(0, 0, 0)
    const wide = chapter === 4
    range =
      (wide ? 15.35 : chapter === 1 ? 15.1 : 14.6) +
      portrait * (wide ? 25.5 : chapter === 1 ? 13 : 14) +
      Math.max(0, 1.55 - view.aspect) * 5 * (1 - portrait)
  }
  bearing += yaw * (macro ? 0.18 : chapter === 4 ? 0.33 : 1)
  pitch += tilt * (macro ? 0.3 : 1)
  bearing += idle + offset.x * 0.13 + swing * (macro ? 0.13 : chapter === 4 ? 0.34 : 0.48)
  pitch += offset.y * 0.09 + 0.16 * swing
  // 鏡頭沿雙股螺旋退開，穿過虹膜，再沿展台弧線落下。
  const push = chapter === 3 ? -0.22 : chapter === 1 ? 0.18 : chapter === 4 ? 0.12 : 0.25
  range *= 1 + push * cut
  rack = cut * 0.79

  transit.set(p / last, range, 0.34 * cut, portrait)
  view.position.setFromSphericalCoords(range, Math.PI / 2 - pitch, bearing).add(focus)
  view.lookAt(focus)
  view.rotateZ(roll + swing * (chapter === 1 ? 0.42 : chapter === 2 ? -0.18 : 0.12))
  if (macro) {
    const reticle = worlds.get[3]().root
    reticle.quaternion.copy(view.quaternion)
    reticle.rotateZ(t * 0.06)
    reticle.position.copy(eye).lerp(view.position, 0.32)
    reticle.scale.setScalar(0.36 - zoom * 0.058)
  }
  bed.root.visible = chapter === 0
  if (bed.root.visible) bed.update(t)
  // 取景偏移會在下方直接寫入矩陣，視角固定時沿用 Tres 的尺寸更新。
  if (view.fov !== 39) {
    view.fov = 39
    view.updateProjectionMatrix()
  }
  view.projectionMatrix.elements[8] =
    -T.MathUtils.lerp(
      macro ? 0.57 : 0.4,
      macro ? 0.25 : chapter === 0 ? 0.245 : 0.19,
      smoothstep(view.aspect, 1.15, 1.6)
    ) *
      (1 - portrait) +
    (chapter === 4 ? 0 : 0.085) * portrait
  view.projectionMatrix.elements[9] =
    -(macro ? 0.04 : 0.08) -
    0.065 * smoothstep(view.aspect, 1.2, 1.6) -
    (macro ? 0.34 : 0.22) * portrait -
    (macro ? 0 : 0.22 - 0.1 * portrait) * swing
  view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
}
</script>
<template><TresPerspectiveCamera :near="0.06" :far="60" /></template>
