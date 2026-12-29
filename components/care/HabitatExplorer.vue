<script setup lang="ts">
import { TEMP_GRADIENT } from '~/utils/care'
import { computed, defineAsyncComponent, onErrorCaptured, onMounted, ref, watch } from 'vue'
import {
  useDocumentVisibility,
  useElementSize,
  useIntersectionObserver,
  useMediaQuery
} from '@vueuse/core'
import {
  habitatLayout,
  HABITAT_SIZES,
  HABITAT_POSTER_POINTS,
  type HabitatConfig
} from '~/utils/habitat-parts'
import type { HabitatCommand, HabitatPartId, HabitatView } from '~/utils/habitat-parts'

const props = defineProps<{ config: HabitatConfig }>()
const dimension = computed(() => HABITAT_SIZES[props.config.size].join(' × '))
const layout = computed(() => habitatLayout(props.config))
const parts = computed(() => layout.value.parts)
const posterKey = computed(
  () => `${props.config.size}-${props.config.mode}-${props.config.floor}` as const
)
const HabitatViewport = defineAsyncComponent({
  loader: () => import('./HabitatViewport.client.vue'),
  suspensible: false
})
const host = ref<HTMLElement | null>(null)
const touchMode = useMediaQuery('(max-width: 767px), (pointer: coarse), (hover: none)')
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const documentVisibility = useDocumentVisibility()
const inView = ref(false)
const mounted = ref(false)
const failed = ref(false)
const ready = ref(false)
const roof = ref(false)
const playing = ref(true)
const marked = ref(false)
const view = ref<HabitatView | null>('perspective')
const selected = ref<HabitatPartId>('tank')
const thermal = ref(true)
const temperature = ref(0)
const zone = computed(() =>
  thermal.value && !marked.value && view.value !== 'follow' && selected.value === 'tank'
    ? temperature.value
    : -1
)
const temperatures = [
  {
    label: '冷區',
    range: TEMP_GRADIENT.cold.range,
    note: '量測冷區空氣溫度，水盆放在遠離熱源的一端。'
  },
  {
    label: '過渡區',
    range: TEMP_GRADIENT.middle.range,
    note: '中間數值只用來示範溫差，讓守宮自行選擇停留位置。'
  },
  {
    label: '熱區',
    range: TEMP_GRADIENT.hot.range,
    note: '量測熱區底材表面溫度，加熱設備需搭配溫控器。'
  }
]
const pins = ref<{ x: number; y: number }[]>([])
const stage = ref<HTMLElement | null>(null)
const { width: stageWidth, height: stageHeight } = useElementSize(stage)
const partPins = computed(() =>
  pins.value.length === parts.value.length + 5 ? pins.value.slice(0, -5) : []
)
const liveScreen = computed(() => interactiveMode.value && ready.value)
// 備援圖沿用各缸型的後上緣位置，依圖片等比縮放後的實際範圍定位。
const posterEdges = {
  compact: { starter: [30, 12, 81, 23], eco: [23, 16, 88, 22] },
  wide: { starter: [28, 7, 87, 21], eco: [23, 9, 92, 20] }
}
const headroom = 44
const track = computed(() => {
  const w = stageWidth.value,
    h = stageHeight.value
  if (!w || !h || zone.value < 0) return null
  const [x1, y1, x2, y2] = posterEdges[props.config.size][props.config.mode]
  const scale = Math.min(w / 1.5, h) / 100
  const live = liveScreen.value && partPins.value.length > 0
  const rim = pins.value.slice(-5)
  const [left, right, center] = rim
  const dx = live ? ((right.x - left.x) * w) / 100 : (x2 - x1) * 1.5 * scale
  const dy = live ? ((right.y - left.y) * (h + headroom)) / 100 : (y2 - y1) * scale
  const mid = live ? ((right.x + left.x) * w) / 200 : w / 2 + ((x1 + x2) / 2 - 50) * 1.5 * scale
  const highest = live
    ? (Math.min(...rim.map((pin) => pin.y)) * (h + headroom)) / 100
    : headroom + h / 2 + (Math.min(y1, y2) - 50) * scale
  // 側視時保留三格可點選的最小寬度，背面依缸內實際冷熱位置換序。
  const width = Math.min(
    w - 24,
    Math.max(w < 420 ? 226 : 282, Math.min(480, Math.hypot(dx, dy) * 1.08))
  )
  // 經過正側面時後緣兩端會交錯，讓傾角連續通過零，避免瞬間翻轉。
  const angle = Math.atan2(dx * dy, Math.max(150 ** 2, dx ** 2))
  // 以投影後的中點偏移還原近大遠小，文字和觸控區共用同一個透視變換。
  const skew = live
    ? Math.max(-0.14, Math.min(0.14, (((center.x * w) / 100 - mid) * 2) / width))
    : 0
  const tilt = (Math.abs(Math.sin(angle)) * width) / 2
  const screenHeight = w < 420 ? 52 : 60
  const maxHeight = screenHeight / (1 - Math.abs(skew))
  const bottom = Math.max(maxHeight + tilt + 5, highest - 16 - tilt)
  // 傾斜時螢幕上緣會偏到側邊，保留投影後的可點選範圍。
  const shift = Math.sin(angle) * maxHeight
  const margin = Math.min(12, (w - width - Math.abs(shift)) / 2)
  return {
    reverse: dx < 0,
    style: {
      left:
        Math.max(
          margin - Math.min(0, shift),
          Math.min(w - width - margin - Math.max(0, shift), mid - width / 2)
        ) + 'px',
      width: width + 'px',
      height: screenHeight + 'px',
      bottom: h + headroom - bottom + 'px',
      transform:
        'rotate(' +
        angle +
        'rad) matrix3d(1,0,0,' +
        (2 * skew) / width +
        ', 0,1,0,0, 0,0,1,0, ' +
        (skew * width) / 2 +
        ',0,0,1)'
    }
  }
})
const command = ref<HabitatCommand>({ serial: 0, type: 'view', value: 'perspective' })
const currentIndex = computed(() =>
  Math.max(
    0,
    parts.value.findIndex((part) => part.id === selected.value)
  )
)
const current = computed(() => parts.value[currentIndex.value])
const posterPoint = computed(() => {
  const points = HABITAT_POSTER_POINTS[posterKey.value]
  const id = current.value.id
  return id === 'back' ? ('back' in points ? points.back : points.tank) : points[id]
})
const alt = computed(
  () =>
    `${layout.value.natural ? '造景缸' : '新手入門'}，${dimension.value} 公分，底材為${layout.value.substrate}。${layout.value.overview}右側有箱外加熱墊和溫度計。`
)
const render3d = computed(
  () =>
    mounted.value &&
    !reducedMotion.value &&
    !failed.value &&
    inView.value &&
    documentVisibility.value === 'visible'
)
const interactiveMode = computed(() => mounted.value && !reducedMotion.value && !failed.value)
let checkedWebGL = false
watch(render3d, (value) => {
  if (value && !checkedWebGL) {
    checkedWebGL = true
    const gl = document.createElement('canvas').getContext('webgl2')
    failed.value = !gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  if (!value) ready.value = false
})
useIntersectionObserver(
  host,
  ([entry]) => {
    inView.value = Boolean(entry?.isIntersecting)
  },
  { rootMargin: '120px' }
)
onMounted(() => {
  mounted.value = true
})
onErrorCaptured((error) => {
  console.warn('[habitat] 互動模型載入失敗，改用示意圖', error)
  failed.value = true
  return false
})

function onContextLost(event: Event) {
  if (render3d.value && event.target instanceof HTMLCanvasElement && event.target.isConnected)
    failed.value = true
}
const select = (id: HabitatPartId) => {
  if (!parts.value.some((part) => part.id === id)) return
  selected.value = id
  roof.value = false
  view.value = id === 'tank' ? 'perspective' : null
  runCommand('focus', id)
}
const runCommand = (type: HabitatCommand['type'], value: string | number) => {
  command.value = { serial: command.value.serial + 1, type, value }
}
const changeView = (value: HabitatView) => {
  selected.value = 'tank'
  if (value === 'follow') roof.value = false
  view.value = value
  runCommand('view', value)
}
watch(
  () => props.config,
  () => {
    press = undefined
    roof.value = false
    changeView(view.value ?? 'perspective')
  }
)
function toggleThermal() {
  thermal.value = zone.value < 0
  if (thermal.value) {
    marked.value = false
    if (selected.value !== 'tank' || view.value === 'follow') changeView('perspective')
  }
}
const route = useRoute()
watch([mounted, () => route.hash], ([active, hash]) => {
  if (active && hash === '#temp' && zone.value < 0) toggleThermal()
})
const onReady = () => {
  ready.value = true
  if (!view.value) runCommand('focus', selected.value)
  else if (view.value !== 'perspective') runCommand('view', view.value)
}
const reset = () => {
  marked.value = false
  roof.value = false
  changeView('perspective')
}
// 標號不攔截畫布手勢。只有短距離單指點按才優先選取標號。
let press: { x: number; y: number; id?: HabitatPartId } | undefined
function beginPress(e: PointerEvent) {
  press = undefined
  if (
    !e.isPrimary ||
    zone.value >= 0 ||
    !marked.value ||
    !ready.value ||
    roof.value ||
    view.value !== 'perspective' ||
    !(e.target instanceof HTMLCanvasElement)
  )
    return
  // 按下時記住標號，避免鏡頭尚在移動時放開點到另一個設備。
  const rect = e.target.getBoundingClientRect()
  let distance = 22
  partPins.value.forEach((pin, i) => {
    const d = Math.hypot(
      rect.left + (rect.width * pin.x) / 100 - e.clientX,
      rect.top + (rect.height * pin.y) / 100 - e.clientY
    )
    if (d < distance) {
      distance = d
      press = { x: e.clientX, y: e.clientY, id: parts.value[i]?.id }
    }
  })
}
function pickPin(e: MouseEvent) {
  const start = press
  press = undefined
  if (!start?.id || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return
  e.stopPropagation()
  select(start.id)
}
const keyboard = (event: KeyboardEvent) => {
  if (!interactiveMode.value || event.target !== event.currentTarget) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    runCommand('rotate', event.key === 'ArrowLeft' ? -0.25 : 0.25)
  } else if (event.key === '+' || event.key === '=') {
    event.preventDefault()
    runCommand('zoom', 0.86)
  } else if (event.key === '-') {
    event.preventDefault()
    runCommand('zoom', 1.16)
  } else if (event.key === 'Home') {
    event.preventDefault()
    reset()
  }
}
</script>

<template>
  <section ref="host" class="habitat-explorer" aria-labelledby="habitat-title">
    <div id="temp" class="temperature-study">
      <div class="habitat-main">
        <div class="stage-head" :class="{ 'habitat-toolbar': interactiveMode }">
          <div class="mode-tools">
            <h2 id="habitat-title" class="habitat-heading" aria-label="3D 飼養箱與溫度梯度">
              <button
                class="btn-app btn-app--sm btn-app--toggle"
                :aria-pressed="zone >= 0"
                aria-controls="zone-controls"
                @click="toggleThermal"
              >
                溫度梯度
              </button>
            </h2>
            <template v-if="interactiveMode">
              <button
                class="btn-app btn-app--sm btn-app--toggle"
                :aria-pressed="view === 'follow'"
                @click="changeView(view === 'follow' ? 'perspective' : 'follow')"
              >
                近看守宮
              </button>
              <button class="btn-app btn-app--sm btn-app--text" @click="playing = !playing">
                {{ playing ? '暫停爬行' : '開始爬行' }}
              </button>
            </template>
          </div>
          <template v-if="interactiveMode">
            <div class="views" role="group" aria-label="模型視角與顯示">
              <button
                v-for="(label, key) in { perspective: '立體', front: '正面', top: '俯視' }"
                :key="key"
                class="btn-app btn-app--sm btn-app--toggle"
                :aria-pressed="view === key"
                @click="changeView(key)"
              >
                {{ label }}
              </button>
            </div>
            <label class="roof">
              <input
                v-model="roof"
                aria-label="顯示頂蓋"
                type="checkbox"
                @change="changeView('perspective')"
              />
              頂蓋
            </label>
            <button
              class="btn-app btn-app--icon"
              aria-label="重設視角"
              title="重設視角"
              @click="reset"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M3 4v6h6M3 10a9 9 0 1 1 1.2 7" />
              </svg>
            </button>
          </template>
          <span v-else>飼養箱配置示意</span>
        </div>
        <div
          class="habitat-stage"
          :style="{ '--headroom': zone >= 0 ? headroom + 'px' : '0px' }"
          :class="{
            'habitat-stage--interactive': interactiveMode,
            'has-live-screen': zone >= 0 && liveScreen
          }"
          :tabindex="interactiveMode ? 0 : undefined"
          :aria-label="
            interactiveMode
              ? '3D 飼養環境：單指旋轉、雙指縮放；鍵盤左右鍵轉向，加減鍵縮放，Home 重設'
              : undefined
          "
          @keydown="keyboard"
          @pointerdown.capture="beginPress"
          @pointercancel="press = undefined"
          @click.capture="pickPin"
        >
          <div ref="stage" class="habitat-viewport">
            <img
              class="habitat-poster"
              :src="'/images/care/' + posterKey + '.webp'"
              :alt="alt"
              width="1200"
              height="800"
              fetchpriority="high"
              :class="{ 'habitat-poster--covered': render3d && ready }"
            />
            <div
              v-if="render3d"
              class="habitat-canvas-layer"
              @webglcontextlost.capture="onContextLost"
            >
              <HabitatViewport
                :config="config"
                :playing="playing"
                :zone="zone"
                :selected="selected"
                :roof="roof"
                :command="command"
                :reduced-motion="reducedMotion"
                :touch-mode="touchMode"
                @pins="pins = $event"
                @ready="onReady"
                @change="view = null"
                @error="failed = true"
                @temperature="temperature = $event"
                @select="select"
              />
            </div>
            <div
              v-if="!interactiveMode && zone < 0 && selected !== 'tank'"
              class="habitat-points"
              aria-hidden="true"
            >
              <span
                class="habitat-selected-point"
                :style="{ left: `${posterPoint[0]}%`, top: `${posterPoint[1]}%` }"
              >
                {{ currentIndex + 1 }}
              </span>
            </div>
            <template
              v-if="
                zone < 0 && ready && marked && interactiveMode && !roof && view === 'perspective'
              "
            >
              <span
                v-for="(pin, i) in partPins"
                :key="i"
                aria-hidden="true"
                class="pin"
                :data-part="parts[i]?.id"
                :style="{ left: pin.x + '%', top: pin.y + '%' }"
              >
                <span>{{ i + 1 }}</span>
              </span>
            </template>
            <span
              v-if="interactiveMode && !ready && render3d"
              class="habitat-loading"
              role="status"
            >
              正在準備互動模型
            </span>
          </div>
          <div
            v-if="zone >= 0"
            role="group"
            aria-label="選擇溫度區域"
            class="thermal-track"
            :class="{ 'is-reversed': track?.reverse }"
            :style="track?.style"
          >
            <button
              v-for="(item, i) in temperatures"
              :key="item.label"
              class="btn-app btn-app--sm"
              :aria-pressed="zone === i"
              @click.stop="temperature = i"
            >
              <span>{{ item.label }}</span>
              <strong class="zone-label" :class="{ active: zone === i }">{{ item.range }}</strong>
            </button>
          </div>
        </div>

        <div class="stage-footer">
          <div class="stage-info">
            <div class="dimension" aria-live="polite">
              <b>{{ layout.natural ? '造景缸' : '新手入門' }}</b>
              · {{ dimension }} cm
              <span>長 × 寬 × 高</span>
            </div>
            <p class="habitat-caption">
              {{
                zone >= 0
                  ? interactiveMode
                    ? touchMode
                      ? '旋轉 · 點溫區'
                      : '拖曳旋轉 · 點選溫區'
                    : '點選溫區查看測溫位置'
                  : interactiveMode
                    ? touchMode
                      ? '旋轉 · 雙指縮放'
                      : '拖曳旋轉 · 點選設備'
                    : '點選設備查看位置'
              }}
            </p>
          </div>
          <label class="roof" v-if="interactiveMode && view === 'perspective' && !roof">
            <input type="checkbox" v-model="marked" />
            標號
          </label>
          <div v-if="interactiveMode" class="habitat-zoom" role="group" aria-label="模型縮放">
            <button
              class="btn-app btn-app--icon"
              aria-label="放大模型"
              @click="runCommand('zoom', 0.86)"
            >
              ＋
            </button>
            <button
              class="btn-app btn-app--icon"
              aria-label="縮小模型"
              @click="runCommand('zoom', 1.16)"
            >
              −
            </button>
          </div>
        </div>
      </div>
      <div id="zone-controls" v-show="zone >= 0" class="thermal-controls">
        <p aria-live="polite">{{ temperatures[zone]?.note }}</p>
        <small>{{ TEMP_GRADIENT.nightMin }}（夜間空氣） · 色帶為示意，非實測值。</small>
      </div>
    </div>
    <aside class="habitat-details" aria-label="設備配置說明">
      <div class="habitat-parts" role="group" aria-label="選擇設備">
        <button
          v-for="(part, i) in parts"
          :key="part.id"
          class="btn-app btn-app--sm btn-app--toggle"
          :aria-pressed="selected === part.id"
          @click="select(part.id)"
        >
          <small>{{ i + 1 }}</small>
          {{ part.label }}
        </button>
      </div>
      <div class="habitat-description" aria-live="polite" aria-atomic="true">
        <h4>{{ current.label }}</h4>
        <p>{{ current.description }}</p>
      </div>
    </aside>
  </section>
</template>
<style scoped>
.habitat-explorer {
  position: relative;
}
.habitat-heading {
  margin: 0;
  display: flex;
}
.temperature-study {
  --ed-pad: 0px;
  scroll-margin-top: var(--focus-top);
}
.habitat-main {
  border-radius: inherit;
  overflow: hidden;
  position: relative;
}
.stage-head,
.views,
.roof,
.habitat-parts,
.habitat-description {
  display: flex;
  align-items: center;
}
.stage-head {
  gap: 8px;
  padding: 5px 10px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--bd);
}
.views {
  margin-right: auto;
}
.roof {
  min-height: 44px;
  gap: 6px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
}
.roof input {
  accent-color: var(--pri);
  width: 17px;
  height: 17px;
  margin: 0;
}
.habitat-stage {
  position: relative;
  padding-top: var(--headroom, 0px);
  overflow: hidden;
  isolation: isolate;
  background-color: color-mix(in srgb, var(--txt) 2%, var(--bg-dark));
  background-image: radial-gradient(var(--bd) 0.8px, transparent 0.9px);
  background-size: 20px 20px;
}
.habitat-viewport {
  position: relative;
  height: clamp(292px, min(36vw, 100svh - 428px), 660px);
}
.has-live-screen .habitat-canvas-layer {
  top: calc(-1 * var(--headroom));
  height: calc(100% + var(--headroom));
}
.habitat-stage--interactive {
  cursor: grab;
}
.habitat-stage--interactive:active {
  cursor: grabbing;
}
.habitat-stage :deep(canvas),
.habitat-canvas-layer,
.habitat-poster {
  position: absolute !important;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.habitat-poster--covered {
  visibility: hidden;
}
.habitat-stage .pin {
  position: absolute;
  transform: translate(-50%, -50%);
  pointer-events: none;
  font-weight: 750;
}
.pin span,
.habitat-selected-point {
  display: grid;
  place-items: center;
  background: var(--pri-btn);
  color: white;
  border: 2px solid white;
  width: 25px;
  height: 25px;
  border-radius: 50%;
  box-shadow: 0 2px 7px #41220844;
  font-size: 12px;
}
.habitat-points {
  position: absolute;
  inset: 0;
  aspect-ratio: 1.5;
  max-height: 100%;
  max-width: 100%;
  margin: auto;
}
.habitat-selected-point {
  position: absolute;
  transform: translate(-50%, -50%);
}
.habitat-zoom {
  display: grid;
  grid-auto-flow: column;
  gap: 4px;
}
.habitat-loading {
  position: absolute;
  bottom: 0;
  right: 12px;
  background: var(--bg-dark);
  padding: 4px 8px;
  font-size: 13px;
}
.stage-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 46px;
  padding: 0 14px;
  gap: 6px;
}
.stage-footer label {
  flex: none;
}
.habitat-caption {
  font-size: 13px;
  color: var(--txt-muted);
  margin: 0;
}
.habitat-parts {
  --control-min-height: 46px;
  flex-wrap: wrap;
  gap: 2px;
  justify-content: space-between;
  padding: 6px 0;
}
.habitat-parts small {
  color: var(--pri);
  font-weight: 750;
}
.habitat-description {
  align-items: baseline;
  gap: 14px;
  min-height: 2.8em;
  border-top: 1px solid var(--bd);
  padding-top: 6px;
  font-size: 14px;
}
.habitat-description h4,
.habitat-description p {
  margin: 0;
}
.habitat-description h4 {
  flex: none;
  color: var(--pri);
}
@media (max-width: 1200px) {
  .habitat-parts {
    justify-content: flex-start;
  }
}
@media (max-width: 767px) {
  .habitat-viewport {
    height: clamp(208px, min(71vw, 100svh - 598px), 370px);
  }
  .stage-head {
    gap: 0 4px;
    padding: 4px 5px;
  }
  .views .btn-app,
  .habitat-parts .btn-app {
    padding-inline: 7px;
    gap: 4px;
  }
  .habitat-zoom {
    gap: 2px;
  }
  .habitat-description {
    font-size: 14px;
    gap: 10px;
    min-height: 5.5em;
  }
  .habitat-parts {
    padding-block: 6px;
    justify-content: center;
    max-width: 340px;
    margin: auto;
  }
  .stage-footer {
    padding-inline: 8px;
    gap: 3px;
  }
  .habitat-caption {
    font-size: 12px;
  }
}
.stage-info {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-right: auto;
}
.dimension {
  font-size: 14px;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
}
.dimension b {
  color: var(--pri);
}
.dimension span {
  color: var(--txt-muted);
  font-size: 12px;
}
@media (max-width: 767px) {
  .stage-info {
    display: block;
    line-height: 1.4;
  }
  .dimension {
    font-size: 12px;
  }
  .dimension span {
    display: none;
  }
}
.thermal-track {
  position: absolute;
  left: 10%;
  width: 80%;
  bottom: calc(100% - 64px);
  display: flex;
  transform-origin: center bottom;
  --signal: var(--pri-light);
  --trace: color-mix(in srgb, var(--signal) 52%, transparent);
  --corner: linear-gradient(var(--signal) 0 0);
  color: var(--txt);
  background:
    linear-gradient(112deg, transparent 22%, #ffffff38 22.4%, transparent 36%),
    linear-gradient(var(--direction, 90deg), #86a8ad1a, transparent 42%, #ff7c1417),
    color-mix(in srgb, var(--bg-dark) 34%, transparent);
  border-block: 1px solid var(--trace);
  font-variant-numeric: tabular-nums;
}
/* 四角定位線和刻度與數字共用投影，中央保持透光。 */
.thermal-track::before,
.thermal-track::after {
  content: '';
  position: absolute;
  pointer-events: none;
}
.thermal-track::before {
  inset: -1px 0;
  background:
    var(--corner) left top / 14px 2px,
    var(--corner) right top / 14px 2px,
    var(--corner) left bottom / 14px 2px,
    var(--corner) right bottom / 14px 2px,
    linear-gradient(var(--signal) 10px, transparent 10px calc(100% - 10px), var(--signal) 0) left /
      2px 100%,
    linear-gradient(var(--signal) 10px, transparent 10px calc(100% - 10px), var(--signal) 0) right /
      2px 100%;
  background-repeat: no-repeat;
  filter: drop-shadow(0 0 3px var(--trace));
}
.thermal-track::after {
  inset: auto 3% -1px;
  height: 5px;
  background:
    repeating-linear-gradient(90deg, var(--trace) 0 1px, transparent 1px 6px),
    linear-gradient(var(--direction, 90deg), #77969f, #ffbc70, #ff5b00) bottom / 100% 2px no-repeat;
  box-shadow: 0 4px 7px -3px var(--signal);
}
.thermal-track.is-reversed {
  flex-direction: row-reverse;
  --direction: 270deg;
}
.thermal-track .btn-app {
  flex: 1;
  flex-direction: column;
  padding: 1px 0 5px;
  gap: 2px;
  border-radius: 0;
  line-height: 1.2;
  font-size: 12px;
  color: inherit;
  text-shadow: 0 0 4px var(--bg-dark);
}
.thermal-track .btn-app[aria-pressed='true'] {
  color: var(--pri);
  background: linear-gradient(transparent, #ff731121);
  box-shadow: inset 0 -3px var(--signal);
}
.thermal-track .btn-app[aria-pressed='true'] span::before {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  margin: 0 5px 2px 0;
  background: var(--signal);
  box-shadow: 0 0 6px var(--signal);
  border-radius: 50%;
}
.thermal-track .btn-app:focus-visible {
  outline-offset: -3px;
}
.thermal-track .btn-app:nth-child(2)::before {
  content: '';
  position: absolute;
  inset: 20% -1px;
  border-inline: 1px solid var(--trace);
  pointer-events: none;
}
.zone-label {
  white-space: nowrap;
  font-size: clamp(13px, 1.18vw, 18px);
}
.mode-tools {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-right: auto;
}
.thermal-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 10px;
  border-top: 1px solid var(--bd);
  padding: 8px 14px;
}
.thermal-controls p {
  font-size: 14px;
  margin: 0;
}
.thermal-controls small {
  font-size: 13px;
  color: var(--txt-muted);
}
@media (max-width: 1160px) {
  .stage-head .btn-app--sm {
    padding-inline: 7px;
  }
}
@media (max-width: 640px) {
  .mode-tools {
    flex-basis: 100%;
    justify-content: space-between;
  }
}
@media (min-width: 1161px) {
  .habitat-parts .btn-app {
    padding-inline: clamp(6px, 0.6vw, 12px);
    gap: 5px;
  }
}
@media (min-width: 961px) and (max-width: 1160px) {
  .habitat-viewport {
    height: clamp(270px, 100svh - 473px, 404px);
  }
  .habitat-parts {
    justify-content: space-between;
  }
  .habitat-parts .btn-app {
    padding-inline: 4px;
    gap: 3px;
    font-size: 13px;
  }
}
@media (max-width: 767px) and (max-height: 765px) {
  .habitat-viewport {
    height: clamp(184px, 100svh - 487px, 265px);
  }
}
@media (max-width: 480px) {
  .mode-tools {
    gap: 0;
  }
  .mode-tools .btn-app {
    padding-inline: 7px;
    font-size: 13px;
  }
}
</style>
