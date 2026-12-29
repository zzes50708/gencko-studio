<script setup lang="ts">
import { useCopyFeedback } from '~/composables/useCopyFeedback'
const beginCopy = useCopyFeedback()
import {
  computed,
  defineComponent,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onErrorCaptured,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch
} from 'vue'
import { useElementSize, useEventListener, useMediaQuery } from '@vueuse/core'
import { TresCanvas, useLoop, useTres } from '@tresjs/core'
import { OrbitControls } from '@tresjs/cientos'
import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  SRGBColorSpace,
  Vector3,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget
} from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { PerspectiveCamera } from 'three'
import type { OrbitControls as ThreeOrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  BOARD_THICKNESS,
  BOXES,
  CABINET_FINISH,
  SPECIAL_FINISH_NOTE,
  HARDWARE,
  calculateCabinet,
  maxCabinetColumns,
  normalizeCabinet
} from '~/utils/cabinet/config'
import type {
  BoxVariant,
  CabinetConfiguration,
  CabinetInput,
  CabinetTemplate,
  CountKey,
  LedColor,
  Lighting
} from '~/utils/cabinet/config'
import { cabinetTextExport } from '~/utils/cabinet/export'
import {
  draftKey,
  preset,
  dimensions,
  estimate,
  initialPlan,
  money
} from '~/utils/cabinet/planning'
import { cabinetShareLink } from '~/utils/cabinet/share'
import { arrangeDimensions, frameCabinet } from '~/utils/cabinet/framing'
import { createCabinetStudio } from '~/utils/cabinet/studio'
import { createCabinetModel } from '~/utils/cabinet/model'
import type { CabinetModel } from '~/utils/cabinet/model'
import CabinetSelect from './CabinetSelect.vue'
import {
  CABINET_MATERIAL_ASSETS,
  loadCabinetWoodTextures,
  disposeCabinetWoodTextures
} from '~/utils/cabinet/materials'
import type { CabinetWoodTextures } from '~/utils/cabinet/materials'
import { cabinetQualityProfile, createCabinetQualitySampler } from '~/utils/cabinet/renderQuality'

// 桌面場景內的滾輪只交給模型控制，選項欄自行處理原生捲動。
function isolateStageWheel(event: WheelEvent) {
  if (touchMode.value) return
  event.preventDefault()
  event.stopPropagation()
}

const props = withDefaults(
  defineProps<{
    modelValue?: string
    active?: boolean
    restore?: { input: import('~/utils/cabinet/config').CabinetInput }
  }>(),
  {
    modelValue: 'a4',
    active: true
  }
)
const emit = defineEmits<{
  'update:modelValue': [value: CabinetTemplate]
  change: [value: CabinetConfiguration]
  finish: []
}>()
const defaultBox = (value: string): BoxVariant =>
  value === 'a6'
    ? 'a6'
    : value === 'tub'
      ? 'a4'
      : value === 'acrylic'
        ? 'acrylic-m'
        : value === 'custom'
          ? 'a3'
          : 'a4'
const customerBoxes = Object.fromEntries(
  Object.entries(BOXES).filter(([key]) => !key.startsWith('tub-'))
)
const input = reactive<CabinetInput>(
  normalizeCabinet(props.restore?.input || initialPlan(location.hash).input)
)
const draftMessage = ref('')
const history = ref<CabinetInput[]>([])
const future = ref<CabinetInput[]>([])
let snapshot = normalizeCabinet(input)
let replay = false
function applyPlan(plan: CabinetInput) {
  adjustment.value = ''
  Object.assign(input, normalizeCabinet(plan))
}
function undo(redo = false) {
  const from = redo ? future : history
  const to = redo ? history : future
  const previous = from.value.pop()
  if (!previous) return
  to.value.push(snapshot)
  replay = true
  applyPlan(previous)
}
const quote = computed(() => estimate(configuration.value))
const category = ref(0)
const sections = ['盒款', '材質', '收納', '設備', '照明', '工具']
const optionsPanel = ref<HTMLElement | null>(null)
function selectCategory(index: number) {
  category.value = index
  const panel = optionsPanel.value
  if (!panel) return
  // 只捲設定欄，避免連同模型和外層網頁一起移動。
  const section = panel.getElementsByTagName('fieldset')[index]
  panel.scrollTop =
    touchMode.value || !section
      ? 0
      : section.offsetTop - (panel.firstElementChild?.clientHeight || 0)
}
function trackSection() {
  const panel = optionsPanel.value
  if (!panel || touchMode.value) return
  const top = panel.scrollTop + (panel.firstElementChild?.clientHeight || 0) + 2
  const fields = Array.from(panel.getElementsByTagName('fieldset'))
  const active = fields.findLastIndex((field) => field.offsetTop <= top)
  category.value =
    panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1
      ? sections.length - 1
      : Math.max(0, active)
}
let draftTimer: ReturnType<typeof setTimeout> | null = null
function saveDraft() {
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = null
  try {
    sessionStorage.setItem(draftKey, JSON.stringify(normalizeCabinet(input)))
    draftMessage.value = '已暫存於本分頁'
  } catch {
    draftMessage.value = '無法暫存，請匯出清單'
  }
}
onMounted(() => {
  const plan = initialPlan(location.hash)
  const chosen = props.restore?.input || plan.input
  applyPlan(chosen)
  snapshot = normalizeCabinet(input)
  draftMessage.value = plan.status
  if (props.restore || plan.status === '已載入分享配置') saveDraft()
})
watch(
  () => props.restore,
  (value) => {
    if (value) applyPlan(value.input)
  }
)
watch(
  input,
  () => {
    const next = normalizeCabinet(input)
    if (JSON.stringify(snapshot) === JSON.stringify(next)) {
      replay = false
      return
    }
    if (!replay) {
      history.value.push(snapshot)
      if (history.value.length > 40) history.value.shift()
      future.value = []
    }
    replay = false
    snapshot = next
    if (draftTimer) clearTimeout(draftTimer)
    draftTimer = setTimeout(saveDraft, 150)
  },
  { deep: true }
)
useEventListener('pagehide', saveDraft)
onBeforeUnmount(saveDraft)
const layout = computed(() => calculateCabinet(input))
const configuration = computed(() => layout.value.configuration)
const finishColor = CABINET_FINISH.color
const counts = HARDWARE.slice().sort(
  (a, b) =>
    ['thermometer', 'switch', 'metalSwitch', 'extraThermostat'].indexOf(a.id) -
    ['thermometer', 'switch', 'metalSwitch', 'extraThermostat'].indexOf(b.id)
)
const ledChoices: { id: LedColor; label: string; color: string }[] = [
  { id: 'warm', label: '暖白', color: '#ffe0a0' },
  { id: 'neutral', label: '自然', color: '#fff2d8' },
  { id: 'cool', label: '冷白', color: '#d9ebff' }
]
const lightChoices: { id: Lighting; label: string }[] = [
  { id: 'left', label: '左側' },
  { id: 'center', label: '中間' },
  { id: 'right', label: '右側' }
]
const cleanInput = () => Object.assign(input, normalizeCabinet(input))
const adjustment = ref('')
const chooseBox = (value: string) => {
  const prev = configuration.value
  input.boxVariant = Object.hasOwn(customerBoxes, value) ? (value as BoxVariant) : 'a4'
  input.template = BOXES[input.boxVariant].template
  if (!['a4', 'a6'].includes(input.boxVariant)) input.boxColor = 'clear'
  cleanInput()
  adjustment.value = [
    prev.columns !== input.columns ? '已依此盒款的寬度上限調為每層 ' + input.columns + ' 抽。' : '',
    prev.boxColor !== input.boxColor ? '此盒款僅提供透白示意。' : ''
  ].join('')
}
const numberFrom = (event: Event) => (event.target as HTMLInputElement).value
const draftNumber = (key: 'rows' | 'columns' | 'storageHeight', event: Event) => {
  const value = numberFrom(event)
  input[key] = value === '' ? NaN : Number(value)
}
const updateNumber = (key: 'rows' | 'columns' | 'ledLayers' | 'storageHeight', event: Event) => {
  const value = numberFrom(event)
  input[key] = value === '' ? NaN : Number(value)
  const dependent =
    key === 'rows' &&
    [input.counts.thermometer, input.counts.switch, input.ledLayers].some(
      (n) => n > configuration.value.rows
    )
  cleanInput()
  adjustment.value = dependent
    ? '已將超過層數的設備或照明數量同步調低。'
    : Number(value) !== input[key]
      ? '已依可用範圍自動調為 ' + input[key] + '。'
      : ''
  ;(event.target as HTMLInputElement).value = String(input[key])
}
let pendingMarker = ''
let markerTimer: ReturnType<typeof setTimeout> | undefined
function flashMarker() {
  if (!model.value || !pendingMarker) return
  showMarker(pendingMarker)
  pendingMarker = ''
  run('highlight')
}
function showMarker(kind: string) {
  model.value?.locate(kind)
  clearTimeout(markerTimer)
  markerTimer = setTimeout(() => {
    model.value?.locate('')
    run('highlight')
  }, 1800)
}
onBeforeUnmount(() => clearTimeout(markerTimer))
const updateCount = (key: CountKey, event: Event) => {
  input.counts[key] = Number(numberFrom(event))
  pendingMarker = input.counts[key] ? key : ''
  cleanInput()
}
const maxCount = (key: CountKey) =>
  key === 'metalSwitch'
    ? configuration.value.ledLayers
    : key === 'extraThermostat'
      ? 1
      : configuration.value.rows
const updateLightLevel = (event: Event) => {
  input.lightLevel = Number(numberFrom(event))
  cleanInput()
}
watch(
  () => props.modelValue,
  (value) => {
    if (value !== configuration.value.template) chooseBox(defaultBox(value))
  }
)
watch(
  configuration,
  (value) => {
    emit('update:modelValue', value.template)
    emit('change', value)
  },
  { immediate: true, deep: true }
)

const host = ref<HTMLElement | null>(null),
  stage = ref<HTMLElement | null>(null)
const touchMode = useMediaQuery('(max-width: 767px), (pointer: coarse), (hover: none)')
const { height: stageHeight } = useElementSize(stage)
const sheetStop = ref(1)
const dragHeight = ref<number | null>(null)
const sheetStops = computed(() => {
  const h = stageHeight.value
  // 保留預覽空間。材質資訊較短，以實際內容所需高度為中段。
  const high = Math.min(h * 0.65, Math.max(h * 0.54, h - 184))
  const mid = Math.min(high, h * 0.5, category.value === 1 ? 256 : 390)
  return [Math.max(0, Math.min(mid - 44, h * 0.34, 204)), mid, high]
})
const sheetHeight = computed(() => dragHeight.value ?? sheetStops.value[sheetStop.value])
let sheetDrag: {
  id: number
  y: number
  height: number
  lastY: number
  time: number
  velocity: number
} | null = null
function beginSheetDrag(event: PointerEvent) {
  if (!event.isPrimary || !optionsPanel.value) return
  sheetDrag = {
    id: event.pointerId,
    y: event.clientY,
    height: optionsPanel.value.getBoundingClientRect().height,
    lastY: event.clientY,
    time: event.timeStamp,
    velocity: 0
  }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function moveSheetDrag(event: PointerEvent) {
  if (!sheetDrag || sheetDrag.id !== event.pointerId) return
  const elapsed = event.timeStamp - sheetDrag.time
  if (elapsed > 0) {
    sheetDrag.velocity = (sheetDrag.lastY - event.clientY) / elapsed
    sheetDrag.time = event.timeStamp
    sheetDrag.lastY = event.clientY
  }
  const stops = sheetStops.value
  dragHeight.value = Math.max(
    stops[0],
    Math.min(stops[2], sheetDrag.height + sheetDrag.y - event.clientY)
  )
}
function cancelSheet() {
  dragHeight.value = null
  sheetDrag = null
}
function endSheetDrag(event: PointerEvent) {
  if (!sheetDrag || sheetDrag.id !== event.pointerId) return
  const y = sheetHeight.value
  const flick = event.timeStamp - sheetDrag.time < 75 && Math.abs(sheetDrag.velocity) > 0.45
  const projected = y + (flick ? Math.sign(sheetDrag.velocity) * 72 : 0)
  sheetStop.value = sheetStops.value.reduce(
    (best, stop, i, stops) =>
      Math.abs(stop - projected) < Math.abs(stops[best] - projected) ? i : best,
    1
  )
  cancelSheet()
}
let swipe: { x: number; y: number } | null = null
function startSwipe(event: TouchEvent) {
  const p = event.touches[0]
  swipe =
    p &&
    event.touches.length === 1 &&
    !(event.target as HTMLElement).closest('input,select,.cabinet-picker-list,.sheet-handle')
      ? { x: p.clientX, y: p.clientY }
      : null
}
function endSwipe(event: TouchEvent) {
  const p = event.changedTouches[0]
  if (!p || !swipe) return
  const dx = p.clientX - swipe.x
  if (Math.abs(dx) > Math.max(55, Math.abs(p.clientY - swipe.y) * 2))
    selectCategory(Math.min(sections.length - 1, Math.max(0, category.value - Math.sign(dx))))
  swipe = null
}
let lastTap: { x: number; y: number; t: number } | null = null
function tapPreview(event: PointerEvent) {
  if (event.pointerType !== 'touch' || !event.isPrimary || modelPointerDragged) {
    lastTap = null
    return
  }
  if (
    lastTap &&
    event.timeStamp - lastTap.t < 330 &&
    Math.hypot(lastTap.x - event.clientX, lastTap.y - event.clientY) < 24
  ) {
    lastTap = null
    modelPointerDragged = true
    reset()
  } else lastTap = { x: event.clientX, y: event.clientY, t: event.timeStamp }
}
const modelUpdating = ref(false)
let modelPointerStart: [number, number] | null = null
let modelPointerDragged = false
function startModelPointer(event: PointerEvent) {
  if (!event.isPrimary) {
    modelPointerDragged = true
    lastTap = null
    return
  }
  modelPointerStart = [event.clientX, event.clientY]
  modelPointerDragged = false
}
function trackModelPointer(event: PointerEvent) {
  if (
    modelPointerStart &&
    Math.hypot(event.clientX - modelPointerStart[0], event.clientY - modelPointerStart[1]) > 8
  )
    modelPointerDragged = true
}
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const mounted = ref(false),
  ready = ref(false),
  failed = ref(false),
  expanded = ref(false),
  panelOpen = ref(true),
  dimensionsVisible = ref(true)
const mobileSetup = ref(true)
const showcase = ref(false)
const gestureHelp = '單指旋轉 · 雙指縮放 · 點盒抽拉 · 連點兩下復位'
const guideVisible = ref(false)
const guideKey = 'cabinet-gesture-guide-v1'
let guideTimer: ReturnType<typeof setTimeout> | undefined
let guideFrame = 0
function dismissGuide() {
  if (!guideVisible.value) return
  guideVisible.value = false
  clearTimeout(guideTimer)
  cancelAnimationFrame(guideFrame)
  try {
    localStorage.setItem(guideKey, 'seen')
  } catch {
    /* 私密瀏覽仍可使用 */
  }
}
function setShowcase(enabled: boolean) {
  dismissGuide()
  showcase.value = enabled
  nextTick(() => stage.value?.focus({ preventScroll: true }))
}
const lightScenes = [
  { label: '室內暗光', side: 'left', level: 35 },
  { label: '自然日光', side: 'right', level: 82 },
  { label: '展示間', side: 'center', level: 60 },
  { label: '夜間 LED', side: 'left', level: 6 }
] as const
const activeScene = computed(() =>
  lightScenes.findIndex(
    (scene) => input.lighting === scene.side && input.lightLevel === scene.level
  )
)
function switchScene(event: Event) {
  const scene = lightScenes[Number((event.target as HTMLSelectElement).value)]
  if (scene) chooseScene(scene)
}
function chooseScene(scene: (typeof lightScenes)[number]) {
  input.lighting = scene.side
  input.lightLevel = scene.level
  if (scene.level === 6 && input.ledLayers) {
    input.ledEnabled = true
    if (!input.ledRowEnabled?.slice(0, input.ledLayers).some(Boolean))
      input.ledRowEnabled = Array.from({ length: 8 }, () => true)
  }
}
const detailView = computed(
  () =>
    view.value.startsWith('row-') || ['device', 'surface', 'tray', 'hardware'].includes(view.value)
)
const showMeasurements = computed(
  () => dimensionsVisible.value && !showcase.value && !detailView.value && mode.value === 'normal'
)
const canRender = ref(false)
function probeWebGL() {
  const test = document.createElement('canvas')
  const gl = test.getContext('webgl2')
  canRender.value = !!gl
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
}
watch([() => props.active, reducedMotion, mounted], ([active, reduce, isMounted]) => {
  if (isMounted && active && !reduce && !canRender.value) probeWebGL()
})
const render3d = computed(
  () => mounted.value && props.active && !failed.value && canRender.value && !reducedMotion.value
)
watch(
  () => props.active,
  (active) => {
    if (!active && touchMode.value) {
      mobileSetup.value = true
    }
  }
)
function confirmMobileConfiguration() {
  cleanInput()
  failed.value = false
  mobileSetup.value = false
  if (!canRender.value && !reducedMotion.value) probeWebGL()
}
function editMobileConfiguration() {
  mobileSetup.value = true
}
onMounted(() => {
  mounted.value = true
  if (touchMode.value) {
    panelOpen.value = true
  }
})
onErrorCaptured((error) => {
  console.warn('[cabinet] 3D 模型無法顯示', error)
  failed.value = true
  return false
})
watch([ready, modelUpdating, render3d], ([loaded, busy, enabled]) => {
  if (!enabled) {
    showcase.value = false
    dismissGuide()
    return
  }
  if (!touchMode.value || !loaded || busy || guideVisible.value) return
  try {
    if (localStorage.getItem(guideKey)) return
  } catch {
    /* 使用本次的提示 */
  }
  guideVisible.value = true
  // 首幀材質編譯也可能耗時，等畫面實際送出後才開始計時。
  guideFrame = requestAnimationFrame(() => {
    guideFrame = requestAnimationFrame(() => {
      guideTimer = setTimeout(dismissGuide, 6200)
    })
  })
})
const model = shallowRef<CabinetModel | null>(null)
const woodTextures = shallowRef<CabinetWoodTextures | null>(null)
let disposed = false
let loadingTextures = false
watch(render3d, async (enabled) => {
  if (!enabled || woodTextures.value || loadingTextures) return
  loadingTextures = true
  try {
    const textures = await loadCabinetWoodTextures()
    if (disposed) disposeCabinetWoodTextures(textures)
    else if (textures) woodTextures.value = markRaw(textures)
  } finally {
    loadingTextures = false
  }
})
const modelKey = computed(() => {
  const {
    lighting: _lighting,
    lightLevel: _lightLevel,
    ledEnabled: _ledEnabled,
    ledRowEnabled: _ledRows,
    ledColor: _ledColor,
    ledLayers: _ledLayers,
    capabilities: _capabilities,
    counts: modelCounts,
    ...modelConfiguration
  } = configuration.value
  const { metalSwitch: _metalSwitch, ...counts } = modelCounts
  return JSON.stringify({ ...modelConfiguration, counts })
})
let modelBuildSerial = 0
let prepareModel: (() => Promise<void>) | null = null
const rebuildModel = async () => {
  if (!render3d.value) return
  const serial = ++buildSerial
  modelUpdating.value = true
  // 先繪製更新提示，再進行同步幾何生成，讓等待狀態能確實出現在畫面。
  await nextTick()
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  )
  if (disposed || serial !== buildSerial || !render3d.value) return
  const previous = model.value
  try {
    modelBuildSerial = serial
    model.value = markRaw(createCabinetModel(layout.value, woodTextures.value))
    model.value.inspect(mode.value)
    if (previous && mode.value === 'normal') model.value.restorePose(previous.pose())
    flashMarker()
    model.value.measurements.visible = showMeasurements.value
    await nextTick()
    if (disposed || serial !== buildSerial || !render3d.value) return
    await prepareModel?.()
    if (disposed || serial !== buildSerial || !render3d.value) return
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  } catch (error) {
    if (!disposed && serial === buildSerial) {
      console.warn('[cabinet] 模型建立失敗', error)
      failed.value = true
    }
  } finally {
    // 建立失敗時保留仍在使用的舊模型；切頁或後續重建後釋放被取代的資源。
    if (previous && previous !== model.value) previous.dispose()
    if (!disposed && serial === buildSerial && failed.value) modelUpdating.value = false
  }
}
let buildSerial = 0
let buildTimer: ReturnType<typeof setTimeout> | null = null
function queueModelUpdate() {
  if (!render3d.value) return
  if (buildTimer) clearTimeout(buildTimer)
  ++buildSerial
  modelUpdating.value = true
  buildTimer = setTimeout(
    () => {
      buildTimer = null
      void rebuildModel()
    },
    touchMode.value ? 280 : 120
  )
}
// 更新中仍接受操作；連續修改合併，舊批次由序號取消。
watch(modelKey, queueModelUpdate)
watch(woodTextures, queueModelUpdate)
watch(render3d, async () => {
  ready.value = false
  if (render3d.value) queueModelUpdate()
  else {
    ++buildSerial
    if (buildTimer) clearTimeout(buildTimer)
    modelUpdating.value = false
    if (model.value) {
      const previous = model.value
      await nextTick()
      model.value = null
      previous?.dispose()
    }
  }
})
const controls = ref<{ instance: ThreeOrbitControls } | null>(null)

const illuminated = computed(() =>
  input.ledEnabled
    ? configuration.value.ledRowEnabled.slice(0, configuration.value.ledLayers).filter(Boolean)
        .length
    : 0
)
const toggleLedRow = (row: number) => {
  input.ledRowEnabled![row] = !input.ledRowEnabled![row]
}
const clickModel = (event: {
  object?: {
    userData?: { device?: string; ledRow?: number; drawerId?: number; storagePart?: number }
  }
  stopPropagation?: () => void
}) => {
  if (modelPointerDragged) return
  if (event.object?.userData?.device) {
    event.stopPropagation?.()
    focusDevice(event.object.userData.device)
    return
  }
  const storage = event.object?.userData?.storagePart
  if (typeof storage === 'number') {
    event.stopPropagation?.()
    model.value?.toggleStorage(storage)
    run('drawer')
    return
  }
  const drawer = event.object?.userData?.drawerId
  if (typeof drawer === 'number') {
    event.stopPropagation?.()
    model.value?.toggleDrawer(drawer)
    run('drawer')
    return
  }
  const row = event.object?.userData?.ledRow
  if (typeof row !== 'number' || !input.ledEnabled) return
  event.stopPropagation?.()
  toggleLedRow(row)
}
const mode = ref<'normal' | 'inside' | 'exploded'>('normal')
const deviceName = ref('device-0')
const devices = computed(() =>
  layout.value.hardware
    .map(({ type }, index) => ({
      id: 'device-' + index,
      label:
        type === 'standardThermostat'
          ? '標配溫控'
          : type === 'extraThermostat'
            ? '額外溫控'
            : type === 'thermometer'
              ? '溫度計 ' +
                (layout.value.hardware.slice(0, index).filter((h) => h.type === 'thermometer')
                  .length +
                  1)
              : ''
    }))
    .filter((d) => d.label)
)
function focusDevice(id: string) {
  deviceName.value = id
  setView('device')
}
const perspectives = {
  front: '正面',
  perspective: '立體',
  side: '側面',
  back: '背面',
  top: '俯視',
  surface: '貼皮近看',
  tray: '盒壁近看',
  hardware: '五金近看',
  device: '溫控特寫'
}
function inspect(value: typeof mode.value) {
  mode.value = value
  model.value?.inspect(value)
  setView(value === 'normal' ? 'front' : 'perspective')
}
function demonstrate(storage = false) {
  if (storage) {
    model.value?.toggleStorage(0)
    if (configuration.value.storageStyle === 'doors') model.value?.toggleStorage(1)
  } else model.value?.toggleDrawer(0)
  run('drawer')
}
function complete() {
  expanded.value = false
  emit('finish')
}
const command = ref({ serial: 0, type: 'perspective', value: 0 }),
  view = ref('perspective')
const run = (type: string, value = 0) => {
  command.value = { serial: command.value.serial + 1, type, value }
}
const setView = (value: string) => {
  // 櫃體拆開時側板不在原位。先復原外殼，再對準指定板件。
  if (
    mode.value !== 'normal' &&
    (['surface', 'hardware', 'back'].includes(value) || value.startsWith('row-'))
  ) {
    mode.value = 'normal'
    model.value?.inspect('normal')
  }
  model.value?.locate('')
  view.value = value
  run(value)
}
watch(
  () => configuration.value.rows,
  (count) => {
    if (view.value.startsWith('row-') && Number(view.value.slice(4)) > count) setView('perspective')
  }
)
function adjustRow(index: number) {
  toggleLedRow(index)
  if (render3d.value) nextTick(() => setView('row-' + (index + 1)))
}
const reset = () => inspect('normal')
const keydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && expanded.value && !showcase.value) {
    expanded.value = false
    return
  }
  if (event.target !== event.currentTarget) return
  if (event.key === 'Home') {
    event.preventDefault()
    reset()
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    run('rotate', event.key === 'ArrowLeft' ? -0.2 : 0.2)
  }
  if (event.key === '+' || event.key === '=') {
    event.preventDefault()
    run('zoom', 0.88)
  }
  if (event.key === '-') {
    event.preventDefault()
    run('zoom', 1.14)
  }
}
let oldOverflow: string | null = null
watch(
  () => expanded.value || (showcase.value && !touchMode.value),
  async (value) => {
    if (value) {
      oldOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    } else if (oldOverflow !== null) {
      document.body.style.overflow = oldOverflow
      oldOverflow = null
    }
    await nextTick()
    stage.value?.focus({ preventScroll: true })
    // 預覽區由尺寸監聽更新，切換工作區不重新設定視角。
  }
)
watch(touchMode, (value) => {
  if (value) expanded.value = false
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(guideTimer)
  cancelAnimationFrame(guideFrame)
  ++buildSerial
  if (buildTimer) clearTimeout(buildTimer)
  model.value?.dispose()
  disposeCabinetWoodTextures(woodTextures.value)
  if (oldOverflow !== null) document.body.style.overflow = oldOverflow
})
useEventListener('keydown', (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  if (showcase.value) {
    event.preventDefault()
    setShowcase(false)
  } else expanded.value = false
})
const lightPosition = computed<[number, number, number]>(() =>
  input.lighting === 'left'
    ? [-4.6, 8.2, 5.8]
    : input.lighting === 'right'
      ? [6.8, 8.2, 3.6]
      : [0, 8.2, 7.4]
)
const lightRatio = computed(() => input.lightLevel / 100)
// 保留夜間輪廓，降低日光下正面與側面同時泛白的環境補光。
const environmentLight = computed(() => 0.038 + lightRatio.value * (0.81 - 0.32 * lightRatio.value))
const renderDpr = ref(1)
const qualityActive = ref(false)
const shadowSize = ref(1024)
const nearLimit = ref(2)
const farLimit = ref(24)
const studioRender = ref<HTMLElement | null>(null)
const lightSide = computed(() =>
  input.lighting === 'left' ? -1 : input.lighting === 'right' ? 1 : 0
)
let takePhoto: ((poster: boolean, detail?: boolean) => HTMLCanvasElement | undefined) | undefined
let xrSession: XRSession | undefined
onBeforeUnmount(() => {
  void xrSession?.end().catch(() => {})
})
async function exportVisual(kind: string) {
  const request = clearExportFeedback()
  const cfg = configuration.value
  try {
    if (kind === 'ar') {
      if (!navigator.xr || !render3d.value) {
        downloadStatus.value = '此環境不支援 AR，請改用支援 WebXR 的手機與安全連線。'
        return
      }
      const plan = normalizeCabinet(input)
      const session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test']
      })
      if (disposed) {
        await session.end()
        return
      }
      xrSession = session
      session.addEventListener(
        'end',
        () => {
          xrSession = undefined
        },
        { once: true }
      )
      try {
        const { placeCabinet } = await import('~/utils/cabinet/placement')
        if (disposed || xrSession !== session) return
        await placeCabinet(session, plan, woodTextures.value)
      } catch (e) {
        await session.end().catch(() => {})
        throw e
      }
      return
    }
    if (render3d.value && (!takePhoto || modelUpdating.value || !ready.value)) {
      downloadStatus.value = '模型更新中，請稍後再匯出。'
      return
    }
    const link = cabinetShareLink(input, location.origin)
    const photo = render3d.value ? takePhoto?.(kind !== 'image') : undefined
    const detail =
      kind === 'pdf' &&
      render3d.value &&
      (mode.value !== 'normal' || !model.value?.bounds().equals(model.value.bounds(true)))
        ? takePhoto?.(true, true)
        : undefined
    const { visualExport } = await import('~/utils/cabinet/visual')
    if (request !== statusRequest) return
    await visualExport(kind, cfg, photo, link, detail)
    if (request === statusRequest)
      downloadStatus.value =
        kind === 'pdf'
          ? '已產生配置 PDF'
          : kind === 'card'
            ? '已建立含配置 QR 碼的分享圖'
            : '已建立模型圖片'
  } catch (err) {
    if (request === statusRequest)
      downloadStatus.value =
        kind === 'ar'
          ? 'AR 未啟動，請檢查裝置支援與相機權限。'
          : err instanceof Error && err.name === 'AbortError'
            ? '分享已取消'
            : '匯出失敗，請重試或匯出文字清單。'
  }
}
const Controller = defineComponent({
  setup() {
    const { camera, renderer, scene, invalidate, sizes } = useTres()
    const { onBeforeRender, render } = useLoop()
    const studio = createCabinetStudio()
    watch(
      model,
      (current) => {
        if (!current) return
        const { width, depth } = configuration.value.dimensions
        const scale = current.root.scale.x
        studio.setCabinet(
          width * scale,
          depth * scale,
          current.floorBounce,
          current.rearSpill,
          input.columns
        )
      },
      { immediate: true }
    )
    // 同步繪製到獨立畫布，不必常駐 preserveDrawingBuffer。
    takePhoto = (poster, detail = false) => {
      if (!camera.value || !(renderer instanceof WebGLRenderer) || !model.value) return
      const cam = camera.value.clone() as PerspectiveCamera
      const photo = document.createElement('canvas')
      const size = renderer.getSize(new Vector2()),
        ratio = renderer.getPixelRatio()
      // 下載時以原視角單次重繪，長邊及總像素設上限，操作中仍用自適應解析度。
      const exportRatio = Math.min(
        1440 / size.x,
        1620 / size.y,
        Math.sqrt(1555200 / (size.x * size.y))
      )
      const ambient = scene.value.environmentIntensity
      const restore = poster ? model.value.poseForPhoto(!detail) : undefined
      try {
        if (poster) {
          // 配置單與分享卡維持淺色底及可辨識的板材；下載目前畫面則保留現場光影。
          studio.room.visible = false
          scene.value.environmentIntensity = Math.max(0.52, ambient)
          const edge = detail ? 700 : 1080
          renderer.setDrawingBufferSize(edge, edge, 1)
          cam.clearViewOffset()
          cam.aspect = 1
          cam.updateProjectionMatrix()
          const box = model.value.bounds(!detail)
          const center = box.getCenter(new Vector3())
          cam.position.copy(center).add(new Vector3(4.6, 3.5, 9.2))
          frameCabinet(cam, cam.position, center, box, 0.9, 0.9)
          cam.lookAt(center)
          renderer.shadowMap.needsUpdate = true
        } else renderer.setDrawingBufferSize(size.x, size.y, exportRatio)
        photo.width = renderer.domElement.width
        photo.height = renderer.domElement.height
        renderer.render(scene.value, cam)
        photo.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
      } finally {
        restore?.()
        if (poster) {
          studio.room.visible = true
          scene.value.environmentIntensity = ambient
          renderer.shadowMap.needsUpdate = true
        }
        renderer.setDrawingBufferSize(size.x, size.y, ratio)
        invalidate()
      }
      return photo
    }
    const destination = new Vector3(),
      target = new Vector3(),
      offset = new Vector3(),
      up = new Vector3(0, 1, 0)
    let moving = false,
      environment: ReturnType<PMREMGenerator['fromScene']> | null = null
    let controllerDisposed = false
    const preparationTarget = new WebGLRenderTarget(1, 1)
    let preparing = true
    let preparationSerial = 0
    const qualityProfile = () =>
      cabinetQualityProfile({
        touch: touchMode.value,
        pixelRatio: window.devicePixelRatio || 1,
        cores: navigator.hardwareConcurrency,
        memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
        width: sizes.width.value || window.innerWidth,
        height: sizes.height.value || window.innerHeight
      })
    let profile = qualityProfile()
    let sampler = createCabinetQualitySampler(profile)
    let sharpeningTimer: ReturnType<typeof setTimeout> | null = null
    let controlHeld = false
    let lastQualityFrame = 0
    const applyQuality = () => {
      if (controllerDisposed) return
      const nextDpr = qualityActive.value ? sampler.ratio : profile.resting
      if (renderer instanceof WebGLRenderer) {
        // 尺寸變更會清空畫布，必須在目前這幀繪製前同步套用。
        // 若只更新 Tres 的 dpr prop，Vue 會在繪製後才縮放畫布，造成短暫空白。
        if (renderer.getPixelRatio() !== nextDpr) renderer.setPixelRatio(nextDpr)
        renderer.transmissionResolutionScale = qualityActive.value
          ? touchMode.value
            ? 0.55
            : 0.75
          : 1
      }
      renderDpr.value = nextDpr
      invalidate()
    }
    const clearSharpening = () => {
      if (sharpeningTimer) clearTimeout(sharpeningTimer)
      sharpeningTimer = null
    }
    const visibilityChanged = () => {
      if (document.hidden) {
        moving = false
        controlHeld = false
        clearSharpening()
        qualityActive.value = false
      }
      lastQualityFrame = 0
      if (!document.hidden) applyQuality()
    }
    document.addEventListener('visibilitychange', visibilityChanged)
    const beginQualityMotion = () => {
      clearSharpening()
      if (!qualityActive.value) {
        qualityActive.value = true
        sampler.reset()
        lastQualityFrame = 0
        applyQuality()
      }
    }
    const scheduleSharpening = () => {
      if (
        dragHeight.value !== null ||
        controlHeld ||
        moving ||
        sharpeningTimer ||
        !qualityActive.value
      )
        return
      sharpeningTimer = setTimeout(() => {
        sharpeningTimer = null
        if (controllerDisposed) return
        qualityActive.value = false
        lastQualityFrame = 0
        markShadowsDirty()
        applyQuality()
      }, 200)
    }
    // 編譯期間保留已繪製的畫面，避免首次 render 同步等待著色器。
    render((notifyFrameRendered) => {
      if (preparing || controllerDisposed || document.hidden || !camera.value) return
      renderer.render(scene.value, camera.value)
      if (renderer instanceof WebGLRenderer && renderer.domElement.style.objectFit) {
        const canvas = renderer.domElement
        if (
          Math.abs(canvas.width / canvas.height - canvas.clientWidth / canvas.clientHeight) < 0.02
        )
          canvas.style.objectFit = ''
      }
      notifyFrameRendered()
    })
    const prepare = async () => {
      const serial = ++preparationSerial
      const build = modelBuildSerial
      preparing = true
      modelUpdating.value = true
      try {
        if (renderer instanceof WebGLRenderer && camera.value) {
          // 使用與 compileAsync 相同的平行編譯擴充，另加入切頁取消，
          // 避免 renderer 釋放後仍持續查詢已失效的 WebGL 程式。
          // 分批編譯，避免一次建立整櫃所有程式而佔住主執行緒。
          const objects: Parameters<WebGLRenderer['compile']>[0][] = []
          const seen = new Set<string>()
          scene.value.traverse((object) => {
            if (
              ['Mesh', 'InstancedMesh', 'Points', 'Line', 'LineSegments', 'Sprite'].includes(
                object.type
              )
            ) {
              // 共用幾何與材質的抽屜只需預編譯一次，位置由繪製時的矩陣處理。
              const drawable = object as typeof object & {
                geometry?: { uuid: string }
                material?: { uuid: string } | { uuid: string }[]
                instanceColor?: { uuid: string }
              }
              const materials = Array.isArray(drawable.material)
                ? drawable.material
                : [drawable.material]
              const key = [
                object.type,
                drawable.geometry?.uuid,
                ...materials.map((material) => material?.uuid),
                drawable.instanceColor?.uuid,
                object.receiveShadow
              ].join(':')
              if (!seen.has(key)) {
                seen.add(key)
                objects.push(object)
              }
            }
          })
          for (const offscreen of [false, true]) {
            let batchStart = performance.now()
            for (const object of objects) {
              if (controllerDisposed || serial !== preparationSerial || build !== buildSerial)
                return
              const previousTarget = renderer.getRenderTarget()
              const previousFace = renderer.getActiveCubeFace()
              const previousLevel = renderer.getActiveMipmapLevel()
              try {
                if (offscreen) renderer.setRenderTarget(preparationTarget)
                // 由完整場景取得光源；只編譯本批物件，避免漏掉 LED。
                renderer.compile(object, camera.value, scene.value)
              } finally {
                renderer.setRenderTarget(previousTarget, previousFace, previousLevel)
              }
              if (performance.now() - batchStart >= 8) {
                await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
                batchStart = performance.now()
              }
            }
          }
          const gl = renderer.getContext()
          const extension = gl.getExtension('KHR_parallel_shader_compile')
          if (extension) {
            const programs = [...(renderer.info.programs || [])]
            await new Promise<void>((resolve) => {
              const check = () => {
                if (
                  controllerDisposed ||
                  serial !== preparationSerial ||
                  build !== buildSerial ||
                  gl.isContextLost() ||
                  programs.every(
                    (program) =>
                      !program.program ||
                      gl.getProgramParameter(program.program, extension.COMPLETION_STATUS_KHR)
                  )
                )
                  resolve()
                else requestAnimationFrame(check)
              }
              requestAnimationFrame(check)
            })
          }
        }
      } catch (error) {
        if (!controllerDisposed) console.warn('[cabinet] 材質預編譯失敗', error)
      } finally {
        if (!controllerDisposed && serial === preparationSerial) {
          preparing = false
          if (build === buildSerial) modelUpdating.value = false
          invalidate()
        }
      }
    }
    prepareModel = prepare
    watch(
      model,
      () => {
        preparing = true
      },
      { flush: 'sync' }
    )
    const fitMeasurements = (position: Vector3) => {
      const cam = camera.value as PerspectiveCamera
      const w = sizes.width.value,
        h = sizes.height.value
      if (!cam || !model.value || !w || !h || detailView.value) return
      const mobile = touchMode.value
      const labels = showMeasurements.value
      const reserve =
        !showcase.value && (labels || mode.value !== 'normal') ? Math.min(40, h * 0.26) : 0
      cam.aspect = w / h
      cam.clearViewOffset()
      if (reserve) cam.setViewOffset(w, h, 0, reserve / 2, w, h)
      cam.updateProjectionMatrix()
      const box = model.value.bounds()
      const direction = position.clone().sub(target)
      box.getCenter(target)
      position.copy(target).add(direction)
      frameCabinet(
        cam,
        position,
        target,
        box,
        mobile ? 0.92 : 0.9,
        (1 - reserve / h) * (mobile ? 0.93 : 0.92)
      )
      const fitted = position.distanceTo(target)
      nearLimit.value = Math.min(fitted * 0.82, box.getSize(new Vector3()).length() / 2 + 0.28)
      farLimit.value = Math.max(fitted, Math.min(48, fitted * 1.62))
      const orbit = controls.value?.instance
      if (orbit) {
        orbit.minDistance = nearLimit.value
        orbit.maxDistance = farLimit.value
        orbit.target.copy(target)
      }
    }
    const alignDimensions = () => {
      if (!model.value || !camera.value) return
      const cam = camera.value as PerspectiveCamera
      // 環境只擴張外圍，地磚、反光和櫃體沿用世界尺寸。
      studio.fitRoom(cam, controls.value?.instance?.target || target)
      cam.updateMatrixWorld()
      if (touchMode.value)
        model.value.fitSwitchTargets(
          (2 *
            Math.tan((cam.fov * Math.PI) / 360) *
            cam.position.distanceTo(controls.value?.instance?.target ?? target)) /
            Math.max(1, sizes.height.value)
        )
      arrangeDimensions(
        model.value.measurements,
        cam,
        controls.value?.instance?.target || target,
        sizes.width.value,
        sizes.height.value
      )
    }
    const fromOrbit = new Vector3(),
      toOrbit = new Vector3()
    let manualZoom = false
    let lastCameraTime = 0
    const frame = (type = view.value, initial = false) => {
      if (type === 'highlight') {
        invalidate()
        return
      }
      lastCameraTime = performance.now()
      if (type === 'drawer') {
        if (view.value === 'tray') manualZoom = false
        if (camera.value && model.value && !detailView.value && !manualZoom) {
          destination.copy(camera.value.position)
          fitMeasurements(destination)
          moving = true
        }
        beginQualityMotion()
        invalidate()
        return
      }
      if (!camera.value || !model.value) return
      if (type !== 'rotate') manualZoom = type === 'zoom'
      if (type === 'front') {
        const control = controls.value?.instance
        if (control) {
          const damping = control.enableDamping
          control.enableDamping = false
          control.update()
          control.enableDamping = damping
        }
      }
      if (!['zoom', 'rotate'].includes(type)) target.fromArray(model.value.target)
      else if (controls.value?.instance) target.copy(controls.value.instance.target)
      if (type === 'zoom')
        destination
          .copy(camera.value.position)
          .sub(target)
          .multiplyScalar(command.value.value)
          .clampLength(detailView.value ? 0.35 : nearLimit.value, farLimit.value)
          .add(target)
      else if (type === 'rotate')
        destination
          .copy(
            offset.copy(camera.value.position).sub(target).applyAxisAngle(up, command.value.value)
          )
          .add(target)
      else if (type === 'perspective') destination.set(4.8, target.y + 3.1, 10)
      else if (type === 'side') destination.set(11, target.y + 0.32, 0)
      else if (type === 'top') destination.set(0, target.y + 11, 0.08)
      else if (type === 'back') destination.set(0, target.y + 0.32, -11)
      else if (type.startsWith('row-')) {
        const cam = camera.value as PerspectiveCamera
        const { rows, dimensions, boardThickness } = configuration.value
        const rowIndex = Math.max(0, rows - Number(type.slice(4)))
        const { rackBase, rowPitch } = layout.value
        const scale = model.value.root.scale.x
        const y = rackBase + rowIndex * rowPitch + (rowPitch - boardThickness) / 2
        target.set(0, y, dimensions.depth / 2).multiplyScalar(scale)
        // 高櫃聚焦單層時，仍讓該層兩側與開關完整入鏡。
        const span = Math.max(dimensions.width / cam.aspect, rowPitch * 1.32)
        const distance = (span * scale) / (1.78 * Math.tan((cam.fov * Math.PI) / 360))
        destination.copy(target).add(new Vector3(0, 0.06, 1).multiplyScalar(distance + 0.07))
        if (!initial) showMarker('row-' + rowIndex)
      } else if (['surface', 'tray', 'hardware'].includes(type)) {
        const cam = camera.value as PerspectiveCamera
        const { width, height, depth } = configuration.value.dimensions
        const root = model.value.root
        const scale = root.scale.x
        let span = Math.min(26, depth * 0.78)
        target.set(width / 2, height * 0.75, depth * 0.39).multiplyScalar(scale)
        const direction = new Vector3(1, 0.19, 0.85)
        if (type === 'hardware') {
          root.getObjectByName('detail-bolt')?.getWorldPosition(target)
          span = 9
          direction.set(1, 0.32, 0.7)
        } else if (type === 'tray') {
          const tray = root.getObjectByName('drawer-body-0')
          if (tray)
            tray.localToWorld(
              target.set(
                0,
                configuration.value.boxDimensions.height * 0.76,
                configuration.value.boxDimensions.length / 2
              )
            )
          span = Math.min(20, configuration.value.boxDimensions.width * 0.88)
          direction.set(0.26, 0.18, 1)
        }
        const distance = Math.max(
          0.45,
          (span * scale) / (2 * Math.tan((cam.fov * Math.PI) / 360) * Math.min(1, cam.aspect))
        )
        destination.copy(target).addScaledVector(direction.normalize(), distance)
      } else if (type === 'device') {
        const device =
          model.value.root.getObjectByName(deviceName.value) ||
          model.value.root.getObjectByName('device-0')
        device?.getWorldPosition(target)
        // 以整個面框取景，直向螢幕也必須留出右側按鍵的空間。
        const cam = camera.value as PerspectiveCamera
        const index = Number(device?.name.split('-')[1])
        const panel = layout.value.hardware[index] || layout.value.hardware[0]!
        const halfSize = Math.max(panel.width / cam.aspect, panel.height) / 2
        const distance = Math.max(
          0.65,
          (halfSize / (0.8 * Math.tan((cam.fov * Math.PI) / 360)) + 0.5) * model.value.root.scale.x
        )
        destination.copy(target).add(new Vector3(0, distance * 0.03, distance))
      }
      // 正面目標需落在 OrbitControls 的極角限制內，避免動畫與限制持續互相拉扯。
      else destination.set(0, target.y + 0.3, touchMode.value ? 5.5 : 11.3)
      model.value.measurements.visible = showMeasurements.value
      if (!['rotate', 'zoom'].includes(type) && !detailView.value) {
        fitMeasurements(destination)
      } else if (detailView.value) {
        ;(camera.value as PerspectiveCamera).clearViewOffset()
        if (controls.value?.instance) controls.value.instance.minDistance = 0.35
      }
      controls.value?.instance?.target.copy(target)
      if (initial || reducedMotion.value || (touchMode.value && type === 'front')) {
        moving = false
        camera.value.position.copy(destination)
        controls.value?.instance?.update()
      } else {
        moving = true
        beginQualityMotion()
      }
      invalidate()
    }
    const resize = () => {
      if (!camera.value) return
      const cam = camera.value as PerspectiveCamera,
        w = sizes.width.value,
        h = sizes.height.value
      if (w > 0 && h > 0) {
        cam.aspect = w / h
        cam.updateProjectionMatrix()
        if (manualZoom) {
          // 縮放或平移後，僅更新投影。保留 OrbitControls 的視點、焦距與中心。
          const margin =
            detailView.value ||
            showcase.value ||
            (!showMeasurements.value && mode.value === 'normal')
              ? 0
              : Math.min(40, h * 0.26)
          cam.clearViewOffset()
          if (margin) cam.setViewOffset(w, h, 0, margin / 2, w, h)
          cam.updateProjectionMatrix()
          invalidate()
          return
        }
        if (detailView.value) return frame(view.value, true)
        if (moving) fitMeasurements(destination)
        else {
          fitMeasurements(cam.position)
          controls.value?.instance?.update()
        }
        invalidate()
      }
    }
    const gestureCenter = new Vector3()
    let gestureDistance = 0
    const stopMovement = () => {
      gestureCenter.copy(controls.value?.instance?.target ?? target)
      gestureDistance = camera.value?.position.distanceTo(gestureCenter) || 0
      moving = false
      controlHeld = true
      beginQualityMotion()
    }
    const endMovement = () => {
      controlHeld = false
      if (
        camera.value &&
        (Math.abs(
          gestureDistance -
            camera.value.position.distanceTo(controls.value?.instance?.target ?? target)
        ) >= 0.01 ||
          gestureCenter.distanceTo(controls.value?.instance?.target ?? target) > 0.002)
      )
        manualZoom = true
      if (
        touchMode.value &&
        camera.value &&
        modelPointerDragged &&
        !detailView.value &&
        !manualZoom &&
        !moving
      ) {
        // 單指旋轉時保留距離，只有超出邊界才退後。雙指手動取景優先。
        destination.copy(camera.value.position)
        fitMeasurements(destination)
        if (destination.distanceTo(target) * 0.9 > gestureDistance) {
          camera.value.position.copy(destination)
          controls.value?.instance?.update()
          invalidate()
        }
      }
      scheduleSharpening()
    }
    const panCorrection = new Vector3()
    const changeMovement = () => {
      const orbit = controls.value?.instance
      if (orbit && controlHeld) {
        panCorrection
          .copy(orbit.target)
          .sub(target)
          .clampLength(0, detailView.value ? 0.75 : 1.9)
          .add(target)
        panCorrection.y = Math.max(0.15, panCorrection.y)
        orbit.object.position.add(panCorrection.sub(orbit.target))
        orbit.target.add(panCorrection)
      }
      if (!qualityActive.value) return
      clearSharpening()
      scheduleSharpening()
    }
    const markShadowsDirty = () => {
      if (renderer instanceof WebGLRenderer) renderer.shadowMap.needsUpdate = true
    }
    const improveTextureFiltering = () => {
      if (!(renderer instanceof WebGLRenderer) || !model.value) return
      const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
      model.value.root.traverse((object) => {
        const material = (object as unknown as { material?: any }).material
        for (const item of Array.isArray(material) ? material : [material]) {
          for (const map of [item?.map, item?.normalMap, item?.roughnessMap]) {
            if (map && map.anisotropy !== anisotropy) {
              map.anisotropy = anisotropy
              map.needsUpdate = true
            }
          }
        }
      })
    }
    onMounted(() => {
      scene.value.add(studio.room)
      camera.value?.layers.enableAll()
      controls.value?.instance?.addEventListener('start', stopMovement)
      controls.value?.instance?.addEventListener('end', endMovement)
      controls.value?.instance?.addEventListener('change', changeMovement)
      if (renderer instanceof WebGLRenderer) {
        profile = qualityProfile()
        sampler = createCabinetQualitySampler(profile)
        shadowSize.value = profile.shadowSize
        applyQuality()
        improveTextureFiltering()
        renderer.shadowMap.type = PCFShadowMap
        renderer.shadowMap.autoUpdate = false
        markShadowsDirty()
        renderer.outputColorSpace = SRGBColorSpace
        renderer.toneMapping = ACESFilmicToneMapping
        renderer.toneMappingExposure = 0.9
        renderer.setClearAlpha(0)
        const pmrem = new PMREMGenerator(renderer),
          room = new RoomEnvironment()
        environment = pmrem.fromScene(room, 0.02)
        scene.value.environment = environment.texture
        room.dispose()
        pmrem.dispose()
        new HDRLoader().load(
          CABINET_MATERIAL_ASSETS.environment,
          (hdr) => {
            if (controllerDisposed) {
              hdr.dispose()
              return
            }
            const generator = new PMREMGenerator(renderer)
            const nextEnvironment = generator.fromEquirectangular(hdr)
            hdr.dispose()
            generator.dispose()
            scene.value.environment = nextEnvironment.texture
            environment?.dispose()
            environment = nextEnvironment
            void prepare()
          },
          undefined,
          () => {
            /* HDR 載入失敗時保留室內環境光。 */
          }
        )
      }
      studio.brightness.value = lightRatio.value
      studio.side.value = lightSide.value
      scene.value.environmentIntensity = environmentLight.value
      // 初次顯示直接就位，避免尚未操作就進入降低解析度的動畫狀態。
      frame(view.value, true)
      resize()
      void nextTick().then(() => {
        if (!controllerDisposed) return prepare()
      })
    })
    watch(command, () => frame(command.value.type))
    watch(model, (current, previous) => {
      improveTextureFiltering()
      markShadowsDirty()
      if (current && previous && current.bounds().equals(previous.bounds()) && !detailView.value) {
        invalidate()
        return
      }
      if (detailView.value || mode.value !== 'normal') {
        frame(view.value)
        return
      }
      // 換材質、設備或尺寸時保留使用者視角，只平移觀察中心。
      if (camera.value && model.value) {
        manualZoom = false
        const nextTarget = new Vector3(...model.value.target)
        const delta = nextTarget.clone().sub(target)
        camera.value.position.add(delta)
        destination.add(delta)
        target.copy(nextTarget)
        fitMeasurements(camera.value.position)
        if (moving) fitMeasurements(destination)
        controls.value?.instance?.target.copy(target)
        controls.value?.instance?.update()
      }
      invalidate()
    })
    watch(
      [
        () => input.ledEnabled,
        () => input.ledColor,
        () => input.ledLayers,
        () => input.ledRowEnabled?.join(',')
      ],
      ([, , , rows], [, , , oldRows]) => {
        if (configuration.value.ledLayers > 0 && input.ledEnabled) {
          const before = oldRows?.split(',')
          const changed = rows?.split(',').findIndex((state, i) => state !== before?.[i]) ?? -1
          pendingMarker = 'led-' + (changed >= 0 ? changed : configuration.value.ledLayers - 1)
          flashMarker()
        }
        model.value?.updateLed(
          input.ledEnabled !== false,
          input.ledRowEnabled || [],
          input.ledColor,
          configuration.value.ledLayers
        )
        invalidate()
      }
    )
    // 切換面板時不把上一張畫面拉伸到新的長寬比。
    const syncViewport = () => {
      const stage = studioRender.value
      if (!stage || controllerDisposed || !(renderer instanceof WebGLRenderer)) return
      const w = stage.clientWidth,
        h = stage.clientHeight
      if (!w || !h) return
      const canvas = renderer.domElement
      if (Math.abs(canvas.width / canvas.height - w / h) > 0.02) canvas.style.objectFit = 'contain'
    }
    watch([mobileSetup, showcase, panelOpen, category, sheetHeight], syncViewport, {
      flush: 'post'
    })
    watch(
      () => dragHeight.value !== null,
      (dragging) => {
        if (dragging) beginQualityMotion()
        else scheduleSharpening()
      }
    )
    watch([() => sizes.width.value, () => sizes.height.value, panelOpen], () => {
      const next = qualityProfile()
      if (next.active !== profile.active || next.minimum !== profile.minimum)
        sampler = createCabinetQualitySampler(next)
      profile = next
      applyQuality()
      resize()
    })
    watch([() => input.lighting, () => input.lightLevel], () => {
      studio.brightness.value = lightRatio.value
      studio.side.value = lightSide.value
      scene.value.environmentIntensity = environmentLight.value
      markShadowsDirty()
      invalidate()
    })
    watch(showMeasurements, (value) => {
      if (model.value) model.value.measurements.visible = value
      if (!detailView.value) resize()
      invalidate()
    })
    onBeforeRender(({ delta }) => {
      if (document.hidden) return
      const tray =
        view.value === 'tray' && !manualZoom
          ? model.value?.root.getObjectByName('drawer-body-0')?.parent
          : null
      const trayZ = tray?.position.z ?? 0
      const animating = model.value?.animateDrawers(delta)
      if (tray && model.value && camera.value && tray.position.z !== trayZ) {
        const shift = (tray.position.z - trayZ) * model.value.root.scale.x
        target.z += shift
        destination.z += shift
        camera.value.position.z += shift
        const orbit = controls.value?.instance
        if (orbit) orbit.target.z += shift
      }
      if (animating) {
        beginQualityMotion()
        markShadowsDirty()
        invalidate()
      } else scheduleSharpening()
      if (qualityActive.value && !preparing) {
        const now = performance.now()
        if (lastQualityFrame) {
          const ratio = sampler.sample(now - lastQualityFrame)
          if (Math.abs(ratio - renderDpr.value) > 0.01) applyQuality()
        }
        lastQualityFrame = now
      }
      const control = controls.value?.instance
      if (!moving || !camera.value) {
        alignDimensions()
        return
      }
      // 低幀率時以實際經過時間收斂，避免把一次鏡頭操作拖成數秒低解析度。
      const now = performance.now()
      const mix = 1 - Math.exp((-13 * (now - lastCameraTime)) / 1000)
      lastCameraTime = now
      fromOrbit.copy(camera.value.position).sub(target)
      toOrbit.copy(destination).sub(target)
      // 跨越正背面時繞櫃轉動，避免穿過模型。
      if (fromOrbit.dot(toOrbit) < 0) {
        const sign = fromOrbit.x * toOrbit.z - fromOrbit.z * toOrbit.x
        fromOrbit.applyAxisAngle(up, (sign > 0 ? -1 : 1) * mix * 1.9)
        if (Math.abs(fromOrbit.y) > Math.hypot(fromOrbit.x, fromOrbit.z) * 3)
          fromOrbit.lerp(toOrbit, mix)
        camera.value.position.copy(target).add(fromOrbit)
      } else camera.value.position.lerp(destination, mix)
      control?.update()
      alignDimensions()
      if (camera.value.position.distanceToSquared(destination) < 0.00005) {
        moving = false
        scheduleSharpening()
      } else invalidate()
    })
    onBeforeUnmount(() => {
      takePhoto = undefined
      controllerDisposed = true
      document.removeEventListener('visibilitychange', visibilityChanged)
      clearSharpening()
      qualityActive.value = false
      ++preparationSerial
      preparationTarget.dispose()
      if (prepareModel === prepare) prepareModel = null
      controls.value?.instance?.removeEventListener('start', stopMovement)
      controls.value?.instance?.removeEventListener('end', endMovement)
      controls.value?.instance?.removeEventListener('change', changeMovement)
      scene.value.remove(studio.room)
      studio.dispose()
      scene.value.environment = null
      environment?.dispose()
    })
    return () => null
  }
})
function applyTemplate(event: Event) {
  const el = event.target as HTMLSelectElement
  applyPlan(preset(el.value as 'a4' | 'a6' | 'a3' | 'acrylic-m'))
  el.value = ''
}
function actionMenu(event: Event) {
  const el = event.target as HTMLSelectElement
  const name = el.value
  el.value = ''
  if (name === 'showcase') setShowcase(true)
  else if (name === 'reset') {
    applyPlan(preset())
    reset()
  } else if (name === 'share') void copyShare()
  else if (name === 'copy') void copyExport()
  else if (name === 'txt') download()
  else void exportVisual(name)
}
const downloadStatus = ref('')
const shareFallback = ref('')
let statusRequest = 0
let statusTimer: ReturnType<typeof setTimeout> | undefined
watch(downloadStatus, (status) => {
  clearTimeout(statusTimer)
  if (status && !shareFallback.value)
    statusTimer = setTimeout(() => {
      downloadStatus.value = ''
    }, 4000)
})
function clearExportFeedback() {
  clearTimeout(statusTimer)
  downloadStatus.value = ''
  shareFallback.value = ''
  return ++statusRequest
}
async function copyShare() {
  const request = clearExportFeedback()
  const link = cabinetShareLink(input, location.origin)
  const feedback = beginCopy()
  try {
    await navigator.clipboard.writeText(link)
    if (!feedback.current()) return
    if (request !== statusRequest) return
    feedback.success()
    downloadStatus.value = '已複製配置連結，開啟後可還原配置'
  } catch {
    if (!feedback.current()) return
    if (request !== statusRequest) return
    shareFallback.value = link
    downloadStatus.value = '請複製下方配置連結'
  }
}
watch(configuration, clearExportFeedback, { flush: 'sync' })
async function copyExport() {
  const request = clearExportFeedback()
  const feedback = beginCopy()
  try {
    await navigator.clipboard.writeText(cabinetTextExport(configuration.value).text)
    if (!feedback.current()) return
    if (request !== statusRequest) return
    feedback.success()
    downloadStatus.value = '已複製清單'
  } catch {
    if (!feedback.current()) return
    if (request !== statusRequest) return
    downloadStatus.value = '瀏覽器未允許複製，請改用匯出清單'
  }
}
const download = () => {
  clearExportFeedback()
  const { text, filename } = cabinetTextExport(configuration.value)
  const url = URL.createObjectURL(
    new Blob([text], {
      type: 'text/plain;charset=utf-8'
    })
  )
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.hidden = true
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  downloadStatus.value = '已建立文字清單，若未下載可複製配置內容'
}
onBeforeUnmount(clearExportFeedback)
defineExpose({ reset, configuration, download })
</script>

<template>
  <div
    ref="host"
    class="cabinet-workspace"
    :class="{
      'is-expanded': expanded || (showcase && !touchMode),
      'is-showcase': showcase,
      'mobile-3d-active': touchMode,
      'is-configuring': touchMode && mobileSetup
    }"
    @pointerdown.capture="dismissGuide"
    :aria-busy="modelUpdating"
  >
    <div v-show="!showcase" class="workspace-toolbar">
      <div>
        <strong>
          3D 配置　{{ configuration.boxLabel }} · {{ configuration.rows }} 層 ×
          {{ configuration.columns }} 抽
        </strong>
        <small>{{ draftMessage || '拖曳旋轉 · 點盒抽拉 · 點溫控放大' }}</small>
      </div>
      <div class="toolbar-actions">
        <strong v-if="touchMode" class="studio-title">爬櫃 3D</strong>
        <small v-if="guideVisible" class="landscape-guide" role="status">{{ gestureHelp }}</small>
        <button type="button" :disabled="!history.length" @click="undo()">復原</button>
        <button type="button" :disabled="!future.length" @click="undo(true)">重做</button>

        <button
          v-if="!touchMode"
          type="button"
          :aria-expanded="panelOpen"
          aria-controls="cabinet-options"
          @click="panelOpen = !panelOpen"
        >
          {{ panelOpen ? '收起選項' : '配置選項' }}
        </button>
        <button v-if="!touchMode" type="button" @click="expanded = !expanded">
          {{ expanded ? '退出滿版' : '展開工作區' }}
        </button>
        <select aria-label="配置工具" value="" @change="actionMenu">
          <option disabled value="">配置工具</option>
          <option v-if="render3d" value="showcase">純展示模式</option>
          <option value="copy">複製清單</option>
          <option value="share">分享配置</option>
          <option value="image">下載模型圖片</option>
          <option value="card">分享預覽圖</option>
          <option value="pdf">匯出圖文 PDF</option>
          <option value="txt">匯出清單</option>
          <option value="ar">AR 空間擺放</option>
          <option value="reset">恢復預設</option>
        </select>
        <button v-if="!touchMode" class="btn-app btn-app--primary" type="button" @click="complete">
          整理需求
        </button>
      </div>
    </div>
    <div
      ref="stage"
      class="workspace-stage"
      :style="{
        '--sheet-height': (touchMode && mobileSetup && !showcase ? sheetHeight : 0) + 'px'
      }"
      tabindex="0"
      :aria-label="touchMode ? '爬櫃配置示意' : '爬櫃3D場景，方向鍵旋轉、加減縮放、Home回正面'"
      :data-lenis-prevent-wheel="!touchMode ? '' : undefined"
      @wheel="isolateStageWheel"
      @keydown="keydown"
      @webglcontextlost.capture.prevent="failed = true"
      @pointerdown.capture="startModelPointer"
      @pointermove.capture="trackModelPointer"
    >
      <div
        v-if="render3d && model"
        ref="studioRender"
        class="workspace-render"
        @pointerup.capture="tapPreview"
        @pointercancel="lastTap = null"
        :class="{ 'has-panel': panelOpen && !touchMode && !showcase }"
      >
        <span v-if="!showcase && mode !== 'normal' && !detailView" class="parts-legend">
          {{
            mode === 'exploded'
              ? '上方頂板 · 兩側側板 · 後方半高背板與層板 · 前方飼養盒'
              : '內部結構 · 每層後方為加熱墊'
          }}
        </span>
        <TresCanvas
          class="workspace-canvas"
          :alpha="true"
          :antialias="true"
          :dpr="renderDpr"
          :shadows="true"
          :tone-mapping="ACESFilmicToneMapping"
          render-mode="on-demand"
          @ready="ready = true"
          @error="failed = true"
        >
          <TresPerspectiveCamera :position="[0, 2, 11.3]" :fov="38" :near="0.1" :far="100" />
          <OrbitControls
            ref="controls"
            :target="model.target"
            :enable-pan="true"
            :zoom-to-cursor="!touchMode"
            :enable-damping="!reducedMotion && !touchMode"
            :damping-factor="0.16"
            :min-distance="detailView ? 0.35 : nearLimit"
            :max-distance="farLimit"
            :max-polar-angle="1.55"
            :rotate-speed="0.65"
          />
          <TresAmbientLight color="#e6eeff" :intensity="lightRatio * 0.32" />
          <TresSpotLight
            :position="lightPosition"
            :color="
              input.lightLevel >= 75 ? '#f5faff' : input.lightLevel <= 10 ? '#ffdfbf' : '#fff3e4'
            "
            :angle="0.85"
            :penumbra="0.62"
            :intensity="lightRatio * (480 - 60 * lightRatio)"
            :cast-shadow="true"
            :shadow-mapSize-width="shadowSize"
            :shadow-mapSize-height="shadowSize"
            :shadow-camera-near="2"
            :shadow-camera-far="28"
            :shadow-bias="-0.00015"
            :shadow-normal-bias="0.011"
            :shadow-radius="qualityActive ? 3 : 5"
          />
          <TresDirectionalLight
            color="#e7f1ff"
            :position="[-3, 4, 6]"
            :intensity="lightRatio * 0.72"
          />
          <TresPointLight
            color="#d2e4ff"
            :position="[4.8, 5.4, -3.2]"
            :intensity="lightRatio * 84"
          />
          <primitive :object="model.root" :dispose="null" @click="clickModel" />
          <Controller />
        </TresCanvas>
      </div>
      <div
        v-if="!render3d || !model || !ready"
        class="workspace-fallback"
        :class="{ 'with-panel': panelOpen && !touchMode }"
      >
        <div
          class="flat-cabinet"
          :style="{
            borderColor: finishColor,
            background: finishColor,
            gridTemplateColumns: `repeat(${configuration.columns}, 1fr)`,
            gridTemplateRows: `repeat(${configuration.rows}, 1fr)`
          }"
        >
          <span
            v-for="n in configuration.rows * configuration.columns"
            :key="n"
            :class="{ smoke: configuration.boxColor === 'smoke' }"
          ></span>
        </div>
        <p>
          {{
            reducedMotion
              ? '已減少動態效果 · 靜態配置圖'
              : failed || !canRender
                ? '靜態預覽，仍可調整與匯出配置'
                : '正在準備互動模型'
          }}
        </p>
        <button
          v-if="!reducedMotion && (failed || !canRender)"
          type="button"
          @click="confirmMobileConfiguration"
        >
          重新生成模型
        </button>
      </div>
      <div v-if="modelUpdating" class="workspace-updating" role="status" aria-live="polite">
        <span class="workspace-spinner" aria-hidden="true" />
        <span>正在更新模型</span>
      </div>
      <aside
        v-show="!showcase && (touchMode ? mobileSetup : panelOpen)"
        ref="optionsPanel"
        id="cabinet-options"
        class="workspace-options"
        aria-label="爬櫃配置選項"
        data-lenis-prevent
        @touchstart.passive="startSwipe"
        @touchend.passive="endSwipe"
        @touchcancel="swipe = null"
        @wheel.stop
        @scroll.passive="trackSection"
      >
        <div class="sheet-head">
          <button
            v-if="touchMode"
            class="sheet-handle"
            type="button"
            aria-label="上下拖曳調整選項面板高度"
            @pointerdown.stop="beginSheetDrag"
            @pointermove.stop="moveSheetDrag"
            @pointerup.stop="endSheetDrag"
            @pointercancel="cancelSheet"
            @lostpointercapture="cancelSheet"
            @keydown.up.prevent="sheetStop = Math.min(2, sheetStop + 1)"
            @keydown.down.prevent="sheetStop = Math.max(0, sheetStop - 1)"
          >
            <span />
            <small v-if="guideVisible" role="status" class="gesture-guide">{{ gestureHelp }}</small>
            <template v-else>
              {{ dimensions(configuration) }} · 配件參考 {{ money(quote.total) }}
            </template>
          </button>
          <div class="option-tabs">
            <button
              v-for="(name, i) in sections"
              :key="name"
              type="button"
              class="ui-press ui-compact"
              :aria-pressed="category === i"
              @click="selectCategory(i)"
            >
              {{ name }}
            </button>
          </div>
        </div>
        <p v-if="adjustment" role="status" class="field-note">{{ adjustment }}</p>
        <fieldset v-show="!touchMode || category === 0" class="box-fields">
          <legend>01 / 盒款與排列</legend>
          <label class="wide-field preset">
            常用範本
            <select aria-label="常用範本" value="" @change="applyTemplate">
              <option value="" disabled>套用整組配置</option>
              <option value="a4">A4 · 8 抽</option>
              <option value="a6">A6 · 16 抽</option>
              <option value="a3">A3 · 4 抽</option>
              <option value="acrylic-m">壓克力 M · 6 抽</option>
            </select>
          </label>
          <label>
            盒款
            <CabinetSelect
              aria-label="盒款"
              :value="input.boxVariant"
              @change="chooseBox(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="(box, key) in customerBoxes" :key="key" :value="key">
                {{ box.label }}
              </option>
            </CabinetSelect>
          </label>
          <p class="field-note box-note">
            長 {{ configuration.boxDimensions.length }} × 寬
            {{ configuration.boxDimensions.width }} × 高 {{ configuration.boxDimensions.height }} cm
          </p>
          <label v-if="['a4', 'a6'].includes(input.boxVariant)">
            盒色
            <CabinetSelect v-model="input.boxColor" aria-label="盒色">
              <option value="clear">透白</option>
              <option value="smoke">霧黑</option>
            </CabinetSelect>
          </label>
          <div class="field-pair">
            <label>
              層數
              <CabinetSelect
                v-if="touchMode"
                aria-label="層數"
                :value="configuration.rows"
                @change="updateNumber('rows', $event)"
              >
                <option v-for="n in Array.from({ length: 8 }, (_, i) => i + 1)" :key="n" :value="n">
                  {{ n }}
                </option>
              </CabinetSelect>
              <input
                v-else
                aria-label="層數"
                type="number"
                :value="configuration.rows"
                min="1"
                max="8"
                step="1"
                @input="draftNumber('rows', $event)"
                @change="updateNumber('rows', $event)"
              />
            </label>
            <label>
              每層抽數
              <CabinetSelect
                v-if="touchMode"
                aria-label="每層抽數"
                :value="configuration.columns"
                @change="updateNumber('columns', $event)"
              >
                <option
                  v-for="n in Array.from(
                    { length: maxCabinetColumns(configuration.boxVariant) },
                    (_, i) => i + 1
                  )"
                  :key="n"
                  :value="n"
                >
                  {{ n }}
                </option>
              </CabinetSelect>
              <input
                v-else
                aria-label="每層抽數"
                type="number"
                :value="configuration.columns"
                min="1"
                :max="maxCabinetColumns(configuration.boxVariant)"
                step="1"
                @input="draftNumber('columns', $event)"
                @change="updateNumber('columns', $event)"
              />
            </label>
          </div>
          <p class="field-note">
            最多 8 層，{{ configuration.boxLabel }} 每層最多
            {{ maxCabinetColumns(input.boxVariant) }} 抽，櫃寬上限 130 cm。
          </p>
        </fieldset>
        <fieldset v-show="!touchMode || category === 1">
          <legend>02 / 櫃體材質</legend>
          <div class="finish-sample">
            <img :src="CABINET_MATERIAL_ASSETS.color" alt="" width="64" height="64" />
            <div>
              <strong>{{ CABINET_FINISH.name }}</strong>
              <p class="field-note">{{ SPECIAL_FINISH_NOTE }}</p>
            </div>
          </div>
          <p class="field-note">每層飼養區上半部有背板，下半部留空。</p>
          <div v-if="render3d" class="field-pair">
            <button type="button" :aria-pressed="view === 'surface'" @click="setView('surface')">
              看貼皮細節
            </button>
            <button type="button" :aria-pressed="view === 'back'" @click="setView('back')">
              看背板開口
            </button>
          </div>
        </fieldset>
        <fieldset v-show="!touchMode || category === 2">
          <legend>03 / 收納模組</legend>
          <label>
            底部收納內高（cm，最低 10，0 為不加裝）
            <CabinetSelect
              v-if="touchMode"
              aria-label="收納抽屜內高"
              :value="configuration.storageHeight"
              @change="updateNumber('storageHeight', $event)"
            >
              <option
                v-for="n in [0, ...Array.from({ length: 15 }, (_, i) => 10 + i * 5)]"
                :key="n"
                :value="n"
              >
                {{ n }} cm
              </option>
            </CabinetSelect>
            <input
              v-else
              aria-label="收納抽屜內高"
              type="number"
              :value="input.storageHeight"
              min="0"
              max="80"
              step="5"
              @change="updateNumber('storageHeight', $event)"
            />
          </label>
          <label>
            底部收納款式
            <CabinetSelect
              v-model="input.storageStyle"
              aria-label="底部收納款式"
              :disabled="configuration.storageHeight === 0"
            >
              <option value="drawer">抽屜</option>
              <option value="doors">雙開門</option>
              <option value="open">無門</option>
            </CabinetSelect>
          </label>
          <p v-if="configuration.storageHeight > 0" class="field-note">
            {{
              input.storageStyle === 'open'
                ? '開放式收納，不加裝門片。'
                : '點擊模型中的抽屜或門片，可開啟／關閉。'
            }}
          </p>
          <label class="check-field">
            <input v-model="input.wheels" type="checkbox" />
            萬向輪組
          </label>
          <p class="field-note">
            層板與櫃壁厚 {{ BOARD_THICKNESS }} cm。貼皮為示意，後續依實際樣本確認。
          </p>
        </fieldset>
        <fieldset v-show="!touchMode || category === 3">
          <legend>04 / 嵌入設備數量</legend>
          <label>
            加熱墊（每層底部後方，寬 10 cm）
            <CabinetSelect v-model="input.heatingMat" aria-label="加熱墊款式">
              <option value="calorique">美國凱勒瑞克 8W（標配）</option>
              <option value="korea">韓國超薄款 6W／110V</option>
            </CabinetSelect>
          </label>
          <p class="field-note">
            每層含加熱墊；一般開關控制加熱墊。LED 每層配一個金屬發光開關；溫控總數最多 2 顆。
          </p>
          <div class="field-pair">
            <label v-for="item in counts" :key="item.id">
              {{ item.label }}
              <CabinetSelect
                :aria-label="item.label + '數量'"
                :value="configuration.counts[item.id]"
                :disabled="item.id === 'metalSwitch'"
                @change="updateCount(item.id, $event)"
              >
                <option v-for="n in maxCount(item.id) + 1" :key="n" :value="n - 1">
                  {{ n - 1 }} 個
                </option>
              </CabinetSelect>
            </label>
          </div>
        </fieldset>
        <fieldset v-show="!touchMode || category === 4">
          <legend>05 / 櫃內 LED</legend>
          <button
            type="button"
            role="switch"
            :aria-checked="configuration.ledLayers > 0 && input.ledEnabled !== false"
            :disabled="configuration.ledLayers === 0"
            @click="input.ledEnabled = !input.ledEnabled"
          >
            LED {{ configuration.ledLayers === 0 ? '未加裝' : input.ledEnabled ? '開啟' : '關閉' }}
          </button>
          <label>
            LED 照明層數
            <CabinetSelect
              aria-label="LED照明層數"
              :value="configuration.ledLayers"
              @change="updateNumber('ledLayers', $event)"
            >
              <option v-for="n in configuration.rows + 1" :key="n" :value="n - 1">
                {{ n - 1 }} 層
              </option>
            </CabinetSelect>
          </label>
          <div v-if="configuration.ledLayers" class="wide-field">
            <p class="field-note">
              已亮 {{ illuminated }} / {{ configuration.ledLayers }} 層{{
                !input.ledEnabled ? ' · 請先開啟總開關' : ''
              }}
            </p>
            <div class="led-row-controls" role="group" aria-label="分層照明">
              <button
                v-for="n in configuration.ledLayers"
                type="button"
                :key="n"
                :aria-label="'第' + n + '層 LED'"
                :aria-pressed="!!input.ledEnabled && configuration.ledRowEnabled[n - 1]"
                :disabled="!input.ledEnabled"
                @click="adjustRow(n - 1)"
              >
                第{{ n }}層
              </button>
            </div>
          </div>
          <div role="group" aria-label="LED色溫" class="segmented">
            <button
              v-for="item in ledChoices"
              :key="item.id"
              type="button"
              :aria-pressed="input.ledColor === item.id"
              :disabled="configuration.ledLayers === 0 || !input.ledEnabled"
              @click="input.ledColor = item.id"
            >
              {{ item.label }}
            </button>
          </div>
          <p class="field-note">
            {{
              configuration.ledLayers === 0
                ? '選擇照明層數後，可設定 LED 色溫。'
                : '由上往下編號，也可點模型開關。配件小計僅計入金屬開關，燈條另行報價。'
            }}
          </p>
          <div v-if="render3d" class="scene-settings">
            <strong>場景光源</strong>
            <p class="field-note">夜間情境會開啟已加裝的 LED，亮度滑桿只調整室內光。</p>
            <div id="cabinet-light-settings">
              <div role="group" aria-label="情境照明" class="scene-presets">
                <button
                  v-for="scene in lightScenes"
                  :key="scene.label"
                  type="button"
                  :aria-pressed="input.lighting === scene.side && input.lightLevel === scene.level"
                  @click="chooseScene(scene)"
                >
                  {{ scene.label }}
                </button>
              </div>
              <small v-if="!configuration.ledLayers && input.lightLevel === 6">
                夜間燈光需先選擇 LED 層數，配件不會自動加購。
              </small>
              <div role="group" aria-label="場景主燈" class="segmented">
                <button
                  v-for="item in lightChoices"
                  :key="item.id"
                  type="button"
                  :aria-pressed="input.lighting === item.id"
                  @click="input.lighting = item.id"
                >
                  {{ item.label }}
                </button>
              </div>
              <label>
                亮度 {{ configuration.lightLevel }}%
                <input
                  aria-label="場景光源亮度"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  :value="configuration.lightLevel"
                  @input="updateLightLevel"
                />
              </label>
            </div>
          </div>
        </fieldset>
        <fieldset v-show="!touchMode || category === 5">
          <legend>06 / 檢視工具</legend>
          <div v-if="render3d" class="wide-field inspect-list">
            <button type="button" @click="setShowcase(true)">純展示模式</button>
            <button type="button" @click="reset">復位鏡頭</button>
            <button type="button" @click="demonstrate()">試拉飼養盒</button>
            <button
              v-if="configuration.storageHeight && configuration.storageStyle !== 'open'"
              type="button"
              @click="demonstrate(true)"
            >
              開合收納
            </button>
            <button v-if="devices.length === 1" type="button" @click="focusDevice('device-0')">
              溫控特寫
            </button>
            <label v-else class="wide-field">
              設備特寫
              <select
                aria-label="設備特寫"
                :value="view === 'device' ? deviceName : ''"
                @change="focusDevice(($event.target as HTMLSelectElement).value)"
              >
                <option disabled value="">選擇設備</option>
                <option v-for="item in devices" :key="item.id" :value="item.id">
                  {{ item.label }}
                </option>
              </select>
            </label>
            <button
              type="button"
              :aria-pressed="mode === 'inside'"
              @click="inspect(mode === 'inside' ? 'normal' : 'inside')"
            >
              內部結構
            </button>
            <button
              type="button"
              :aria-pressed="mode === 'exploded'"
              @click="inspect(mode === 'exploded' ? 'normal' : 'exploded')"
            >
              爆炸圖
            </button>
          </div>
          <p class="field-note" v-if="touchMode">
            單指旋轉、雙指縮放或平移，連點兩下復位。左右滑動選項可切換分類。
          </p>
          <p class="field-note">點選盒體、門片與 LED 開關可操作對應零件，點選溫控螢幕可放大。</p>
          <p class="field-note">{{ quote.summary }}</p>
          <p class="field-note">
            使用配置工具的 AR 功能時，請先掃描水平地面，出現橘圈後點按定位。僅供示意，請實際丈量。
          </p>
          <p class="field-note" v-if="touchMode">{{ draftMessage }}</p>
        </fieldset>
      </aside>
      <div v-if="showcase" class="showcase-exit">
        <button class="btn-app btn-app--secondary" type="button" @click="setShowcase(false)">
          退出展示
        </button>
      </div>
      <div v-if="render3d && !failed" v-show="!showcase" class="workspace-view-stack">
        <div class="workspace-view" role="group" aria-label="模型視角">
          <select
            aria-label="切換視角"
            :value="view"
            @change="setView(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="(label, key) in perspectives" :key="key" :value="key">
              {{ label }}
            </option>
            <optgroup label="分層近看 · 由上往下">
              <option v-for="n in configuration.rows" :key="n" :value="'row-' + n">
                第{{ n }}層
              </option>
            </optgroup>
          </select>
          <button type="button" @click="reset">復位</button>
          <button type="button" aria-label="放大模型" @click="run('zoom', 0.88)">＋</button>
          <button type="button" aria-label="縮小模型" @click="run('zoom', 1.14)">−</button>
          <button
            type="button"
            :aria-pressed="showMeasurements"
            :disabled="detailView || mode !== 'normal'"
            @click="dimensionsVisible = !dimensionsVisible"
          >
            尺寸
          </button>
        </div>
        <div v-if="!touchMode" class="workspace-light-control">
          <div class="light-control-heading">
            <select aria-label="快速切換照明情境" :value="activeScene" @change="switchScene">
              <option value="-1" disabled>自訂光源</option>
              <option v-for="(scene, i) in lightScenes" :key="scene.label" :value="i">
                {{ scene.label }}
              </option>
            </select>
            <button
              v-if="configuration.ledLayers"
              type="button"
              aria-label="比較 LED 燈效"
              :aria-pressed="input.ledEnabled"
              @click="input.ledEnabled = !input.ledEnabled"
            >
              LED {{ input.ledEnabled ? '開' : '關' }}
            </button>
          </div>
        </div>
      </div>
      <div
        v-if="touchMode && !showcase"
        class="mobile-confirm"
        :class="{ 'with-led': !mobileSetup && render3d && configuration.ledLayers }"
      >
        <select
          v-if="render3d"
          aria-label="快速切換照明情境"
          :value="activeScene"
          @change="switchScene"
        >
          <option value="-1" disabled>自訂光源</option>
          <option v-for="(scene, i) in lightScenes" :key="scene.label" :value="i">
            {{ scene.label }}
          </option>
        </select>
        <button
          v-if="!mobileSetup && render3d && configuration.ledLayers"
          class="btn-app btn-app--secondary"
          type="button"
          aria-label="比較 LED 燈效"
          :aria-pressed="input.ledEnabled"
          @click="input.ledEnabled = !input.ledEnabled"
        >
          LED {{ input.ledEnabled ? '開' : '關' }}
        </button>
        <button
          v-if="mobileSetup"
          class="btn-app btn-app--secondary"
          type="button"
          @click="confirmMobileConfiguration"
        >
          放大預覽
        </button>
        <button
          v-else
          type="button"
          class="btn-app btn-app--secondary"
          aria-label="調整配置"
          @click="editMobileConfiguration"
        >
          <span class="action-prefix">調整</span>
          配置
        </button>
        <button
          class="btn-app btn-app--primary"
          type="button"
          aria-label="完成配置"
          @click="complete"
        >
          完成
          <span class="action-prefix">配置</span>
        </button>
      </div>
    </div>
    <p
      v-if="touchMode && downloadStatus && !showcase"
      class="mobile-export-status"
      role="status"
      aria-live="polite"
    >
      {{ downloadStatus }}
    </p>
    <div v-if="!touchMode && !showcase" class="workspace-footer">
      <span class="workspace-metrics">
        <strong>櫃體 {{ dimensions(configuration) }}</strong>
        <span>
          單盒 {{ configuration.boxDimensions.width }} × {{ configuration.boxDimensions.length }} ×
          {{ configuration.boxDimensions.height }} cm
        </span>
        <small>寬 × 深 × 高</small>
      </span>
      <span role="status">
        {{ downloadStatus || '配件參考小計 ' + money(quote.total) + ' · 非正式報價' }}
      </span>
    </div>
    <input
      v-if="shareFallback"
      :value="shareFallback"
      readonly
      aria-label="配置分享連結"
      style="width: 100%; min-width: 0"
    />
  </div>
</template>

<style scoped>
.mobile-export-status {
  margin: 0;
  padding: 4px 8px;
  font-size: 12px;
  line-height: 1.4;
  background: #faf9f6;
  color: #29251f;
}
.cabinet-workspace {
  position: relative;
  width: 100%;
  height: min(850px, calc(100dvh - 100px));
  min-height: 560px;
  display: flex;
  flex-direction: column;
  background: #ddd9d0;
  color: #292822;
  border: 1px solid var(--bd);
  isolation: isolate;
}
.cabinet-workspace.is-expanded {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  min-height: 0;
  z-index: 10000;
  border: 0;
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}
.workspace-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.8rem 1rem;
  background: #f8f7f3;
  border-bottom: 1px solid #ccc8bf;
  z-index: 3;
}
.workspace-toolbar > div:first-child {
  display: grid;
  gap: 0.2rem;
}
.workspace-toolbar span {
  font-size: 0.65rem;
  letter-spacing: 0.12em;
  color: #7b6651;
}
.workspace-toolbar strong {
  font-size: 1rem;
}
.toolbar-actions {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}
button,
select,
input {
  font: inherit;
  scroll-margin-block: 72px;
}
button {
  border: 1px solid #b9b5ad;
  background: #faf9f6;
  color: #35332d;
  padding: 0.4rem 0.65rem;
  min-height: 44px;
  cursor: pointer;
  font-size: 0.8rem;
  border-radius: 3px;
  position: relative;
  z-index: 1;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
button[aria-pressed='true'] {
  border-color: #855c3b;
  background: #ece2d5;
  color: #49321f;
}
button:focus-visible,
select:focus-visible,
input:focus-visible,
summary:focus-visible {
  outline: 2px solid #b04423;
  outline-offset: 2px;
}
.workspace-stage {
  background: radial-gradient(ellipse at 52% 42%, #35363a, #15171a);
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  outline: none;
  isolation: isolate;
}
.workspace-updating {
  position: absolute;
  inset: 62px 8px auto auto;
  padding: 8px 12px;
  border-radius: 4px;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #fff;
  background: #0005;
  pointer-events: none;
}
.workspace-spinner {
  width: 24px;
  height: 24px;
  border: 3px solid #ffffff55;
  border-top-color: white;
  border-radius: 50%;
  animation: cabinet-spin 0.8s linear infinite;
}
@keyframes cabinet-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .workspace-spinner {
    animation: none;
  }
}
.workspace-pending {
  padding: 8px;
  background: #f8f2e6;
  color: #59402c;
  font-size: 0.75rem;
}
.workspace-canvas {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  touch-action: none;
}
.workspace-render {
  position: absolute;
  inset: 0;
  min-width: 0;
  z-index: 0;
}
.workspace-render.has-panel {
  left: 318px;
}
.workspace-options {
  scrollbar-width: thin;
  scrollbar-color: #b8afa0 #efede7;
  position: absolute;
  top: 1rem;
  left: 1rem;
  bottom: 1rem;
  width: 286px;
  overflow: auto;
  overscroll-behavior: contain;
  background: rgba(250, 249, 246, 0.97);
  border: 1px solid #c5c0b5;
  border-radius: 5px;
  padding: 1rem;
  z-index: 4;
  pointer-events: auto;
  scroll-padding-block: 1rem;
  box-shadow: 0 6px 24px #3a312017;
}
fieldset {
  padding: 0 0 1rem;
  margin: 0 0 1rem;
  border: 0;
  border-bottom: 1px solid #d5d0c6;
  min-width: 0;
  scroll-margin-block: 1rem;
}
legend {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  margin-bottom: 0.7rem;
  color: #765435;
}
label {
  display: grid;
  gap: 0.35rem;
  font-size: 0.8rem;
  margin-bottom: 0.6rem;
  min-width: 0;
}
select,
input[type='number'] {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  border: 1px solid #c3beb4;
  background: #fff;
  color: #292822;
  padding: 0.35rem 0.45rem;
  border-radius: 3px;
  touch-action: manipulation;
}
.field-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.field-note {
  font-size: 0.72rem;
  line-height: 1.6;
  color: #726b60;
  margin: 0.35rem 0 0.65rem;
}
.finish-sample {
  display: flex;
  align-items: center;
  grid-column: 1 / -1;
  gap: 0.8rem;
}
.finish-sample img {
  border-radius: 6px;
  object-fit: cover;
  filter: grayscale(1) brightness(1.5) contrast(0.4);
}
.finish-sample .field-note {
  margin: 0;
}
.check-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  cursor: pointer;
  touch-action: manipulation;
}
.check-field input {
  accent-color: #80593b;
  width: 20px;
  height: 20px;
  margin: 0;
}
.segmented {
  display: flex;
  gap: 0.3rem;
}
.segmented button {
  flex: 1;
  padding: 0.4rem 0.2rem;
}
.clearance-settings summary {
  cursor: pointer;
  font-size: 0.82rem;
  font-weight: 600;
}
.clearance-settings .field-pair {
  margin-top: 0.6rem;
}
.workspace-view-stack {
  position: absolute;
  right: 1rem;
  top: 1rem;
  width: min(310px, calc(100% - 2rem));
  z-index: 4;
  pointer-events: auto;
  display: grid;
  gap: 0.45rem;
}
.workspace-view {
  display: flex;
  justify-content: flex-end;
  gap: 0.3rem;
}
.workspace-view button {
  min-width: 44px;
  flex-shrink: 0;
}
.workspace-light-control {
  display: grid;
  gap: 0.4rem;
  padding: 0.55rem;
  border: 1px solid #c5c0b5;
  border-radius: 4px;
  background: rgba(250, 249, 246, 0.94);
}
.light-control-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.light-control-heading > span {
  color: #765435;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
}
.light-control-heading button {
  min-width: 44px;
  font-size: 1.1rem;
  padding: 0.1rem 0.4rem;
}
.light-control-heading button[aria-pressed] {
  font-size: 0.8rem;
  padding-inline: 0.5rem;
}
.scene-settings .scene-presets {
  margin-bottom: 8px;
}
.scene-settings label {
  margin: 0;
  grid-template-columns: auto 1fr;
  align-items: center;
}
.scene-settings input[type='range'] {
  width: 100%;
  min-height: 44px;
  accent-color: #9c5c3b;
  touch-action: manipulation;
}
.workspace-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  align-items: center;
  font-variant-numeric: tabular-nums;
}
.workspace-metrics small {
  color: var(--txt-muted);
  font-size: inherit;
}
.workspace-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  background: #f8f7f3;
  border-top: 1px solid #ccc8bf;
  padding: 0.55rem 1rem;
  font-size: 0.7rem;
  color: #756d61;
}
.workspace-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  padding: 2rem;
  z-index: 1;
  pointer-events: none;
}
.workspace-fallback.with-panel {
  padding-left: 320px;
}
.workspace-fallback button {
  pointer-events: auto;
  min-height: 44px;
  padding: 6px 16px;
  border: 1px solid #bcb6ac;
  background: white;
  color: #29251f;
  border-radius: 3px;
}
.workspace-fallback p {
  font-size: 0.8rem;
  color: #e2ded9;
}
.flat-cabinet {
  display: grid;
  width: 210px;
  height: 260px;
  border: 10px solid;
  padding: 20px 0 0;
  gap: 6px;
}
.flat-cabinet span {
  border: 1px solid #b8c6c8;
  background: #eff6f1b0;
  min-width: 0;
}
.flat-cabinet span.smoke {
  background: #293735aa;
}
.toolbar-actions select,
.workspace-view select,
.wide-field select {
  min-height: 44px;
  max-width: 100%;
  min-width: 0;
  border-radius: 12px;
  padding: 0 8px;
  color: var(--txt);
  background: var(--soft);
  border: 1px solid var(--bd);
  font-size: 14px;
}
.workspace-toolbar small {
  font-size: 12px;
  color: var(--txt-muted);
}
.workspace-toolbar .toolbar-actions button,
.mobile-confirm button {
  min-height: 44px;
}
.workspace-toolbar .toolbar-actions .btn-app--primary,
.mobile-confirm button.btn-app--primary {
  background: var(--pri) !important;
  color: white !important;
  border-color: var(--pri) !important;
}
.mobile-3d-active .workspace-view select {
  font-size: 16px;
}
.mobile-3d-active .mobile-confirm .btn-app--secondary {
  background: var(--soft);
  color: var(--txt);
  border-color: var(--bd);
}
.workspace-fallback .flat-cabinet {
  border: 1px solid var(--bd);
}
.workspace-options :deep(.cabinet-select-trigger) {
  min-width: 0;
}
.workspace-options label,
.workspace-options legend {
  font-size: 14px;
}
.workspace-options .field-note {
  font-size: 13px;
  line-height: 1.6;
}
.toolbar-actions button:disabled {
  opacity: 0.48;
  cursor: default;
}
.workspace-view-stack {
  width: auto;
  justify-items: end;
}
.workspace-light-control {
  max-width: 300px;
}
.workspace-view,
.inspect-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.workspace-view select {
  max-width: 100px;
}
.wide-field {
  grid-column: 1/-1;
}
.workspace-fallback {
  color: #f6f3ed;
}
@media (min-width: 768px) and (max-width: 1100px) {
  .workspace-toolbar > div:first-child {
    min-width: 0;
  }
  .workspace-toolbar strong {
    font-size: 14px;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .workspace-toolbar small {
    display: none;
  }
  .toolbar-actions {
    flex-shrink: 0;
    justify-content: end;
  }
  .workspace-view-stack {
    max-width: calc(100% - 320px);
  }
  .workspace-render.has-panel {
    inset: 54px 0 0 318px;
  }
}
@media (max-width: 767px), (pointer: coarse), (hover: none) {
  .cabinet-workspace.mobile-3d-active {
    min-height: 0;
    height: 100%;
  }
  .workspace-toolbar {
    padding: 5px 8px;
  }
  .workspace-toolbar > div:first-child {
    display: none;
  }
  .toolbar-actions {
    width: 100%;
    flex-wrap: nowrap;
    gap: 4px;
  }
  .toolbar-actions button {
    padding: 4px;
    white-space: nowrap;
    flex: 1;
  }
  .toolbar-actions select,
  .workspace-view select,
  .wide-field select {
    font-size: 16px;
  }
  .workspace-stage {
    display: block;
    min-height: 0;
    margin-bottom: 56px;
    --panel-room: var(--sheet-height);
    overflow: visible;
  }
  .mobile-3d-active .workspace-render,
  .mobile-3d-active .workspace-fallback {
    position: absolute;
    left: 0;
    top: 54px;
    bottom: auto;
    width: 100%;
    height: calc(100% - var(--panel-room) - 54px);
    min-height: 0;
    touch-action: none;
  }
  .workspace-fallback {
    padding: 4px;
    gap: 2px;
    font-size: 13px;
  }
  .flat-cabinet {
    max-height: 68%;
    max-width: 50%;
    min-height: 0;
  }
  .workspace-view-stack {
    inset: 4px 6px auto;
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: 4px;
    max-width: none;
  }
  .workspace-view {
    gap: 3px;
    flex-wrap: nowrap;
  }
  .workspace-view select {
    width: 82px;
  }
  .workspace-view button {
    padding: 4px;
    min-height: 44px;
  }
  #cabinet-light-settings {
    display: grid;
    gap: 10px;
    margin-top: 8px;
  }
  .workspace-options {
    position: absolute;
    inset: auto 0 0;
    min-height: 0;
    height: var(--panel-room);
    width: 100%;
    padding: 0 10px 16px;
    box-shadow: none;
    scroll-padding-top: 96px;
  }
  .sheet-head {
    position: sticky;
    top: 0;
    background: var(--card-bg-solid);
    z-index: 6;
    padding-bottom: 6px;
  }
  .workspace-options .sheet-handle {
    width: 100%;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 4px;
    color: var(--txt);
    background: var(--card-bg-solid);
    border: none;
    padding: 0;
    touch-action: none;
    font-weight: 600;
    font-size: 13px;
  }
  .sheet-handle span {
    width: 40px;
    height: 4px;
    background: var(--txt-muted);
    border-radius: 4px;
  }
  .option-tabs {
    touch-action: pan-y pinch-zoom;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 3px;
  }
  .option-tabs button {
    padding: 0;
    font-size: 14px;
  }
  .workspace-options fieldset {
    touch-action: pan-y pinch-zoom;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin: 6px 0;
    padding: 0;
    border: 0;
  }
  .workspace-options label,
  .workspace-options legend,
  .workspace-options .field-note {
    margin: 0;
    font-size: 14px;
  }
  .workspace-options label {
    align-content: end;
    min-width: 0;
  }
  .workspace-options .field-pair,
  .workspace-options .field-note,
  .workspace-options .led-row-controls,
  .workspace-options .segmented {
    grid-column: 1/-1;
  }
  .workspace-options button,
  .workspace-options :deep(.cabinet-select-trigger) {
    min-height: 44px;
  }
  .workspace-options :deep(.cabinet-select-trigger) {
    font-size: 16px;
    height: auto;
    white-space: normal;
  }
  .mobile-confirm {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    height: 56px;
    padding: 6px 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    z-index: 6;
    background: var(--card-bg-solid);
  }
  .mobile-confirm button {
    flex: 1;
    white-space: nowrap;
  }
  .mobile-3d-active:not(.is-configuring) .mobile-export-status {
    bottom: calc(60px + max(48px, 9dvh) + env(safe-area-inset-bottom));
  }
  .mobile-export-status {
    position: absolute;
    bottom: calc(60px + env(safe-area-inset-bottom));
    padding: 8px 12px;
    margin: 0;
    z-index: 9;
    max-width: 100%;
    pointer-events: none;
    color: var(--txt);
    background: var(--card-bg-solid);
  }
}
.parts-legend {
  position: absolute;
  inset: auto 0 6px;
  pointer-events: none;
  text-align: center;
  color: #f6f3ed;
  text-shadow: 0 1px 3px #000;
  font-size: 12px;
  z-index: 1;
}
.led-row-controls {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.led-row-controls button {
  min-height: 44px;
  padding-inline: 2px;
}
.studio-title {
  font-size: 14px;
  white-space: nowrap;
}
@media (max-width: 767px), (pointer: coarse), (hover: none) {
  .workspace-options legend {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  .workspace-options .box-fields .field-pair {
    order: -1;
  }
  .workspace-options .box-note {
    order: 1;
  }
  .workspace-options .preset {
    order: 2;
  }
  .workspace-options .scene-settings {
    grid-column: 1/-1;
    border-top: 1px solid var(--bd);
    padding-block: 12px;
  }
  .scene-settings input {
    width: 100%;
    min-height: 44px;
  }
  .mobile-3d-active .workspace-view-stack {
    width: auto;
    justify-content: center;
    align-items: center;
  }
  .mobile-3d-active .workspace-view {
    width: 100%;
    justify-content: center;
  }
  .mobile-3d-active .workspace-view button {
    min-width: 48px;
  }
  .workspace-view select {
    flex: 1;
  }
  .toolbar-actions {
    justify-content: space-between;
  }
  .toolbar-actions button {
    min-width: 44px;
  }
}
@media (max-height: 540px) and (orientation: landscape) {
  .is-configuring .workspace-stage {
    margin-bottom: 0;
  }
  .is-configuring .mobile-confirm {
    top: auto;
    left: 48%;
    bottom: 0;
    padding-inline: 6px;
    gap: 5px;
  }
  .is-configuring .mobile-confirm button {
    padding-inline: 4px;
  }
  .is-configuring .workspace-render,
  .is-configuring .workspace-fallback {
    width: 48%;
    height: calc(100% - 54px);
  }
  .is-configuring .workspace-options {
    width: 52%;
    left: auto;
    height: calc(100% - 56px);
    bottom: 56px;
    scroll-padding-top: 54px;
  }
  .is-configuring .workspace-view-stack {
    right: 53%;
  }
  .is-configuring .sheet-handle {
    display: none;
  }
}
.scene-presets {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
.scene-presets button {
  min-height: 44px;
  padding: 4px;
}
.showcase-exit {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 5;
}
.gesture-guide,
.landscape-guide {
  font-size: 12px;
  color: var(--txt);
}
.landscape-guide {
  display: none;
}
.is-showcase .workspace-stage {
  margin: 0;
  overflow: hidden;
}
.is-showcase .workspace-stage .workspace-render {
  inset: 0;
  width: 100%;
  height: 100%;
}
.workspace-stage .workspace-fallback p {
  color: #f2efe9;
}
@media (max-width: 767px), (pointer: coarse), (hover: none) {
  .mobile-3d-active .workspace-view button {
    min-width: 44px;
    padding-inline: 4px;
  }
  .mobile-3d-active .workspace-view select {
    min-width: 0;
    width: 0;
    padding-inline: 3px;
  }
  .mobile-3d-active .mobile-confirm button {
    min-width: 0;
    padding-inline: 4px;
  }
}
@media (min-width: 600px) and (max-height: 540px) and (orientation: landscape),
  (min-width: 860px) and (orientation: landscape) {
  .toolbar-actions .landscape-guide {
    display: block;
    align-self: center;
    margin-right: auto;
    font-size: clamp(10px, 1.6vw, 12px);
  }
  .toolbar-actions .studio-title:has(+ .landscape-guide) {
    margin-right: 4px;
  }
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .cabinet-workspace:not(.is-expanded) {
    height: min(1000px, calc(100dvh - 181px));
    min-height: 420px;
  }
  .workspace-toolbar {
    padding: 5px 12px;
  }
  .workspace-options {
    top: 10px;
    bottom: 10px;
    left: 10px;
    width: 302px;
    padding: 0 10px 10px;
    scroll-padding-top: 58px;
  }
  .sheet-head {
    position: sticky;
    top: 0;
    z-index: 6;
    padding-block: 8px;
    background: var(--card-bg-solid);
  }
  .option-tabs {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 3px;
  }
  .option-tabs button {
    padding-inline: 0;
    font-size: 13px;
    min-height: 44px;
  }
  .box-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 8px;
  }
  .box-fields .field-note,
  .box-fields .field-pair {
    grid-column: 1 / -1;
  }
  .box-fields .box-note {
    grid-row: 3;
    margin-top: 0;
  }
  .workspace-options fieldset {
    margin-bottom: 12px;
    padding-bottom: 10px;
  }
  .workspace-options legend {
    margin-bottom: 6px;
  }
  .workspace-view-stack {
    top: 5px;
    right: 10px;
  }
  .workspace-light-control {
    padding: 5px;
  }
  .light-control-heading select {
    width: auto;
  }
}
@media (max-width: 767px), (pointer: coarse), (hover: none) {
  .mobile-confirm {
    gap: 5px;
    padding-inline: 6px;
  }
  .mobile-confirm select {
    width: auto;
    min-width: 0;
    flex: 1 1 0;
    font-size: 16px;
    color: var(--txt);
    background-color: var(--soft);
    border-color: var(--bd);
    border-radius: 22px;
    padding-inline: 6px 0;
  }
  .mobile-confirm .btn-app {
    min-width: 0;
    padding-inline: 4px;
    flex: 1 1 0;
  }
  .finish-sample img {
    width: 48px;
    height: 48px;
  }
}
@media (max-height: 540px) and (orientation: landscape) {
  .is-configuring .mobile-confirm select {
    font-size: 14px;
  }
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .scene-settings {
    padding-top: 8px;
    border-top: 1px solid var(--bd);
  }
  .workspace-light-control {
    padding: 0;
    border: none;
    background: transparent;
  }
  .light-control-heading {
    gap: 5px;
  }
  .cabinet-workspace:not(.is-showcase) .workspace-render {
    top: 54px;
  }
  .workspace-view-stack {
    display: flex;
    flex-direction: row-reverse;
    gap: 5px;
  }
}
@media (min-width: 768px) and (max-width: 1100px) and (hover: hover) and (pointer: fine) {
  .workspace-view-stack {
    max-width: calc(100% - 328px);
    flex-wrap: wrap;
    align-content: start;
  }
  .workspace-light-control button {
    display: none;
  }
  .workspace-view-stack .workspace-view {
    gap: 3px;
  }
  .workspace-view-stack .workspace-view button {
    min-width: 40px;
  }
}

.mobile-confirm .btn-app {
  gap: 0;
}
.mobile-confirm.with-led select {
  flex: 1.3 1 0;
}
@media (max-width: 420px) {
  .mobile-confirm.with-led .action-prefix {
    display: none;
  }
  .mobile-confirm.with-led select {
    flex: 1.6 1 0;
    font-size: 14px;
  }
  .mobile-confirm.with-led .btn-app {
    padding-inline: 2px;
  }
}
@media (max-height: 650px) and (orientation: portrait) {
  .workspace-options .finish-sample img {
    width: 38px;
    height: 38px;
  }
  .workspace-options .finish-sample .field-note,
  .workspace-options .finish-sample + .field-note {
    font-size: 12px;
  }
  .workspace-options fieldset {
    row-gap: 6px;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (max-height: 700px) {
  .workspace-footer {
    padding-block: 4px;
  }
  .cabinet-workspace:not(.is-expanded) {
    height: calc(100dvh - 167px);
    min-height: 374px;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (max-width: 900px) {
  .workspace-metrics small {
    display: none;
  }
  .workspace-footer {
    padding-inline: 8px;
    font-size: 11px;
    gap: 6px;
  }
  .workspace-metrics {
    gap: 6px;
  }
}
@media (min-width: 600px) and (pointer: coarse), (min-width: 600px) and (hover: none) {
  .toolbar-actions button {
    flex: 0 0 auto;
    padding-inline: 14px;
  }
  .toolbar-actions .studio-title {
    margin-right: auto;
  }
  .mobile-confirm {
    justify-content: center;
    gap: 10px;
  }
  .mobile-confirm .btn-app,
  .mobile-confirm select {
    max-width: 190px;
  }
}
@media (min-width: 860px) and (min-height: 541px) and (orientation: landscape) and (pointer: coarse),
  (min-width: 860px) and (min-height: 541px) and (orientation: landscape) and (hover: none) {
  .is-configuring .workspace-render,
  .is-configuring .workspace-fallback {
    width: 56%;
    height: calc(100% - 54px);
  }
  .is-configuring .workspace-options {
    width: 44%;
    left: auto;
    height: 100%;
    scroll-padding-top: 56px;
  }
  .is-configuring .workspace-view-stack {
    right: 44%;
  }
  .is-configuring .workspace-options .sheet-handle {
    display: none;
  }
}
</style>
