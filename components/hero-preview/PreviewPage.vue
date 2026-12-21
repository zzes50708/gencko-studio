<script setup lang="ts">
import { useMediaQuery, useEventListener } from '@vueuse/core'
import { chapters, exhibits, last } from './exhibits'
import { useLobby } from './lobby'
import { useSound } from './sound'
import { useTour } from './controls'
const props = defineProps<{ standalone?: boolean }>()
const Canvas = defineAsyncComponent({
  loader: () => import('./PreviewCanvas.vue'),
  onError(_, __, reject) {
    fail()
    reject()
  }
})
const screen = ref<HTMLElement>()
const visible = ref(false)
const inView = ref(true)
const active = computed(() => visible.value && inView.value)
const { facts, hospitals } = useLobby(active)
const rendered = ref(0)
const progress = ref(0)
const ready = ref(false)
const minimal = computed(() => !ready.value && !props.standalone)
watch(minimal, (value) => {
  if (value) menu.value?.close()
})
useEventListener('pageshow', (event: PageTransitionEvent) => {
  if (event.persisted) go(0)
})
const index = computed(() => (ready.value ? rendered.value : Math.round(progress.value * last)))
const { enabled, failed, toggle, cue } = useSound(active, index)
const runtime = reactive({ active, hospitals, fps: 0, quality: 1, mode: 'auto' })
const syncVisibility = () => {
  visible.value = !document.hidden
}
if (import.meta.client) useEventListener(document, 'visibilitychange', syncVisibility)
let observer: IntersectionObserver | undefined
onBeforeUnmount(() => observer?.disconnect())
const compact = useMediaQuery('(max-width:767px), (pointer:coarse), (hover:none)')
const reduced = useMediaQuery('(prefers-reduced-motion:reduce)')

const menu = ref<HTMLDialogElement>()
const supported = ref(false)
const { played, control, go, down, dragMove, up } = useTour(ready, progress, menu, () => cue(true))
const mounted = ref(false)
const pointer = reactive({ x: 0, y: 0 })
const captions = [
  '豹紋守宮的夜行世界',
  '推算子代基因機率',
  '尋找附近的特寵醫院',
  '虹膜裡的遺傳線索',
  '追溯每一代的血緣',
  '尋找合適的守宮'
]
const menuItems = [
  ...chapters.map(({ link, label, to }) => ({ title: link, label, to })),
  ...exhibits.filter((item) => !chapters.some((chapter) => chapter.to === item.to))
]
const chapter = computed(() => chapters[index.value]!)
// 以運鏡的同一條時間軸收放字幕，回捲時也能立刻反轉。
const captionStyle = computed(() => {
  if (!ready.value || reduced.value) return
  const phase = played.value * last - index.value
  const fade = Math.min(1, Math.max(0, (Math.abs(phase) - 0.38) / 0.12))
  return { '--ink': 1 - fade * fade * 0.32, '--lift': -phase * fade * 12 + 'px' }
})
// 滑動換幕後瀏覽器可能攔下第一個合成 click。只接手唯一、短促且未移動的點按。
let homeTap: { x: number; y: number; time: number } | undefined
function beginHomeTap(event: TouchEvent) {
  const touch = event.touches[0]
  homeTap = event.touches.length === 1 && touch
    ? { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
    : undefined
}
function finishHomeTap(event: TouchEvent) {
  const start = homeTap
  homeTap = undefined
  const end = event.changedTouches[0]
  if (!start || !end || event.touches.length || !event.cancelable || event.defaultPrevented ||
      event.timeStamp - start.time > 450 || Math.hypot(end.clientX - start.x, end.clientY - start.y) > 10) return
  event.preventDefault()
  ;(event.currentTarget as HTMLAnchorElement).click()
}
function openMenu() {
  menu.value?.showModal()
  cue(true)
}
function point(e: PointerEvent) {
  if (control.held || e.buttons) return
  pointer.x = (e.clientX / innerWidth) * 2 - 1
  pointer.y = (e.clientY / innerHeight) * 2 - 1
}
function reset() {
  pointer.x = pointer.y = 0
}
function fail() {
  ready.value = supported.value = false
  runtime.fps = 0
}
watch(reduced, () => {
  runtime.fps = 0
  runtime.mode = 'auto'
  ready.value = false
  reset()
})
onMounted(() => {
  mounted.value = true
  syncVisibility()
  observer = new IntersectionObserver(([entry]) => {
    inView.value = entry.isIntersecting
  })
  observer.observe(screen.value!)
  if (!reduced.value) checkSupport()
})
watch(reduced, (value) => {
  if (!value && !supported.value) checkSupport()
})
function checkSupport() {
  const gl = document.createElement('canvas').getContext('webgl2')
  supported.value = !!gl?.getExtension('EXT_color_buffer_float')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
}
watch([supported, ready, reduced, active], (_, __, cleanup) => {
  if (!active.value || !supported.value || ready.value || reduced.value) return
  const timeout = window.setTimeout(fail, 15000)
  cleanup(() => window.clearTimeout(timeout))
})
</script>
<template>
  <component :is="standalone ? 'main' : 'div'" class="dive" :class="{ minimal }" :style="{ '--steps': last }">
    <slot />
    <section
      ref="screen"
      class="screen"
      :data-fps="runtime.fps"
      :data-quality="runtime.quality"
      :data-mode="runtime.mode"
      :data-active="active"
      @pointerdown="down"
      @pointermove="dragMove"
      @pointerup="up"
      @lostpointercapture="up"
      @pointercancel="up"
      :class="{ ready, macro: index === 3, lineage: index === 4 }"
      v-on="compact ? {} : { pointermove: point, pointerleave: reset }"
    >
      <span v-if="!ready" :class="minimal ? 'scene-status' : 'sr-only'" role="status">
        {{
          !mounted
            ? '3D 品牌動畫需要 JavaScript 與 WebGL 2。'
            : supported && !reduced
              ? '正在準備 3D 品牌動畫。'
              : '目前無法播放 3D 品牌動畫。'
        }}
      </span>
      <div class="film" aria-hidden="true">
        <svg v-if="!ready && !minimal" viewBox="0 0 40 40" class="seal">
          <path
            v-for="n in 15"
            :key="n"
            :transform="'rotate(' + n * 24 + ' 20 20)'"
            d="M20 1V13"
            stroke="currentColor"
            stroke-width="3.2"
          />
        </svg>
        <Canvas
          v-if="supported && !reduced"
          :runtime="runtime"
          :control="control"
          :compact="compact"
          :pointer="pointer"
          :progress="progress"
          @ready="ready = true"
          @chapter="rendered = $event"
          @playhead="played = $event"
          @unavailable="fail"
        />
      </div>
      <header :id="standalone ? 'main-content' : undefined" tabindex="-1">
        <NuxtLink
          to="/home"
          class="ui-press mark"
          aria-label="前往首頁"
          @touchstart.passive="beginHomeTap"
          @touchmove.passive="homeTap = undefined"
          @touchcancel="homeTap = undefined"
          @touchend="finishHomeTap"
        >
          <svg v-if="!minimal" viewBox="0 0 40 40" width="35" aria-hidden="true">
            <path
              v-for="n in 15"
              :key="n"
              :transform="'rotate(' + n * 24 + ' 20 20)'"
              d="M20 1V13"
              stroke="currentColor"
              stroke-width="3.2"
            />
          </svg>
          {{ minimal ? '前往首頁' : 'GENCKO' }}
        </NuxtLink>
        <div v-if="!minimal" class="tools">
          <button
            class="ui-press"
            :aria-pressed="enabled"
            aria-label="空間音效"
            :title="enabled ? '關閉音效' : '開啟音效'"
            @click="toggle"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              aria-hidden="true"
            >
              <path d="M3 9h4l5-4v14l-5-4H3z" />
              <path :d="enabled ? 'M15 8q4 4 0 8M18 5q7 7 0 14' : 'M16 10l5 5m0-5-5 5'" />
            </svg>
          </button>
          <span v-if="failed" role="alert">音效無法啟用</span>
          <button class="ui-press" @click="openMenu">
            INDEX
            <span class="bars"></span>
          </button>
        </div>
      </header>
      <div v-if="!minimal" class="caption" :style="captionStyle">
        <div class="label">
          <b>ACT 0{{ index + 1 }}</b>
          <i />
          {{ captions[index] }}
        </div>

        <h2 aria-live="polite" aria-atomic="true">{{ chapter.title }}</h2>

        <p v-if="mounted && (reduced || !supported)" class="intro">
          {{
            exhibits.find((item) => item.to === chapter.to)?.detail ||
            '從配對、照護到選購，探索工作室的守宮與最新競標。'
          }}
        </p>
        <div class="actions">
          <NuxtLink :to="chapter.to" class="btn-app btn-app--ghost">
            {{ chapter.link }}
            <span aria-hidden="true">↗</span>
          </NuxtLink>
          <NuxtLink
            v-if="index === 0 || index === last"
            class="ui-press fact"
            :to="index === 0 ? '/auction' : '/shop/all?sp=豹紋守宮'"
          >
            {{ facts[index] }} ↗
          </NuxtLink>
          <span v-else class="fact">{{ facts[index] }}</span>
        </div>
      </div>
      <nav v-if="!minimal" aria-label="場景">
        <button
          v-for="(item, i) in chapters"
          :key="item.title"
          class="ui-press"
          :aria-current="index === i ? 'step' : undefined"
          :aria-label="item.title"
          :title="item.link"
          @click="go(i)"
        >
          <span />
          <small aria-hidden="true">0{{ i + 1 }}</small>
        </button>
      </nav>
      <footer v-if="!minimal">
        <button class="ui-press" @click="go((index + 1) % chapters.length)">
          <span class="arrow">{{ index === last ? '↑' : '↓' }}</span>
          {{ index === last ? 'BACK TO START' : 'SCROLL TO DIVE' }}
        </button>
        <button v-if="mounted && !reduced && !supported" class="ui-press" @click="checkSupport">
          重試 3D
        </button>
        <span class="meter">
          0{{ index + 1 }}
          <i><em :style="{ transform: 'scaleX(' + (ready ? played : progress) + ')' }" /></i>
          0{{ chapters.length }}
        </span>
      </footer>
    </section>
    <dialog v-if="!minimal" ref="menu" aria-label="網站索引" @click.self="menu?.close()">
      <button autofocus class="ui-press" @click="menu?.close()">CLOSE　×</button>
      <NuxtLink v-for="(item, i) in menuItems" :key="item.to" :to="item.to" @click="menu?.close()">
        <b>0{{ i + 1 }}</b>
        {{ item.title }}
        <small>{{ item.label }}</small>
      </NuxtLink>
    </dialog>
  </component>
</template>
<style scoped>
@font-face {
  font-family: 'Cormorant Preview';
  src: url('~/assets/fonts/cormorant/cormorant-garamond-latin-500-normal.woff2') format('woff2');
  font-weight: 500;
  font-display: swap;
}
:global(html:has(.dive)),
:global(body:has(.dive)) {
  background: #08090b;
}
.dive {
  height: calc(100dvh + var(--steps) * 110svh);
  background: #08090b;
  color: #faf8f5;
  font:
    11px/1.3 Consolas,
    monospace;
  letter-spacing: 0.11em;
}
.screen,
.film {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.screen {
  --txt: #fff0dd;
  --btn-secondary-bg: #341a12;
  --edge: clamp(22px, 4vw, 85px);
  background: #08090b;
  isolation: isolate;
}
.film {
  z-index: -1;
  pointer-events: none;
}
.film :deep(canvas) {
  opacity: 0;
}
.ready .film :deep(canvas) {
  opacity: 1;
}
.seal {
  position: absolute;
  width: min(42vw, 65vh);
  top: 44%;
  left: 69%;
  transform: translate(-50%, -50%);
  opacity: 0.28;
}
.intro {
  max-width: min(84vw, 28em);
  font: 16px/1.75 var(--font-heading-zh);
  letter-spacing: 0.04em;
  margin: 0 0 1.2em;
}
@media (max-aspect-ratio: 1/1) {
  .seal {
    top: 30%;
    left: 50%;
    width: min(60vw, 30svh);
  }
  .intro {
    font-size: 14px;
    min-height: 5.25em;
  }
}
@media (max-height: 520px) {
  .intro {
    font-size: 12px;
    line-height: 1.4;
    margin-bottom: 6px;
    max-width: 75vw;
  }
}
.screen:not(.ready) .film {
  background: radial-gradient(ellipse at 68% 35%, #793211, #291711 32%, #08090b 72%);
}
.screen.ready {
  touch-action: pinch-zoom;
  user-select: none;
}
.screen.ready[data-mode='drag'] {
  cursor: grabbing;
}
.tools,
.actions {
  display: flex;
  align-items: center;
  gap: 16px;
}
.tools .ui-press {
  min-width: 44px;
  justify-content: center;
}
.caption .fact {
  padding: 0;
  font: 14px/1.4 var(--font-heading-zh);
  color: #ffdfbd;
  letter-spacing: 0.04em;
  text-shadow: 0 1px 5px #000;
}
@media (max-width: 540px) {
  .actions {
    gap: 10px;
  }
  .caption .fact {
    font-size: 12px;
    max-width: 43vw;
  }
  .caption a.btn-app {
    padding: 0 14px;
    gap: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dive :deep(*) {
    transition: none !important;
    animation: none !important;
  }
  .dive .ui-press:active,
  .dive .btn-app:active {
    transform: none;
  }
}
.film:after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 44% 58% at 69% 40%, #e8440a15, transparent);
  pointer-events: none;
}
.macro .film:after {
  background: linear-gradient(90deg, #030407 12%, transparent 60%);
}
.lineage h2 {
  font-size: 8.3vw;
}
header,
footer {
  position: absolute;
  left: var(--edge);
  right: var(--edge);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
header {
  top: max(3.8vh, env(safe-area-inset-top));
}
button.ui-press {
  appearance: none;
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
}
footer {
  color: #ddd;
  cursor: default;
  margin: 0;
  padding: 0;
  bottom: max(3.8vh, env(safe-area-inset-bottom));
}
.ui-press,
.mark,
.label,
.meter,
dialog a {
  display: flex;
  align-items: center;
  gap: 15px;
  min-height: 44px;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
}
a {
  text-decoration: none;
}
header .mark {
  font: bold 17px Arial;
  letter-spacing: -0.04em;
  gap: 9px;
}
svg,
b,
.arrow {
  color: #ff6b27;
}
.bars {
  width: 26px;
  height: 7px;
  border-block: 1px solid;
}
.caption {
  pointer-events: none;
  position: absolute;
  top: 49%;
  left: 6%;
  transform: translateY(-50%);
}
.label,
h2 {
  opacity: var(--ink, 1);
  translate: 0 var(--lift, 0px);
}
.label {
  font: 500 clamp(14px, 1.12vw, 20px)/1.5 var(--font-heading-zh);
  color: #e7d6bf;
  letter-spacing: 0.14em;
}
i {
  display: block;
  width: 44px;
  height: 1px;
  background: #ffffff66;
}
h2 {
  font:
    500 clamp(56px, 8vw, 230px)/0.98 'Cormorant Preview',
    Georgia,
    serif;
  letter-spacing: -0.045em;
  margin: 0 0 0.18em -0.04em;
  color: #ffefda;
}
.caption a {
  pointer-events: auto;
  gap: 20px;
  border-radius: 99px;
  padding: 0 21px;
  font-size: 14px;
}
.caption a span,
.arrow {
  font: 21px Arial;
}
nav {
  position: absolute;
  right: calc(var(--edge) - 19px);
  top: 50%;
  transform: translateY(-50%);
}
nav .ui-press {
  width: 44px;
  justify-content: center;
}
nav span {
  width: 5px;
  height: 5px;
  background: #aaa;
  border-radius: 50%;
}
nav [aria-current] span {
  background: #ff7a31;
  outline: 1px solid #ff6b27ae;
  outline-offset: 6px;
  box-shadow: 0 0 8px #e8440a;
}
.screen :focus-visible {
  outline: 2px solid #ff873b;
  outline-offset: 4px;
}
.meter {
  color: #eee;
  text-shadow: 0 1px 4px black;
}
.meter i {
  width: 10vw;
}
em {
  display: block;
  background: #ff6b27;
  height: 100%;
  transform-origin: left;
}
dialog {
  position: fixed;
  inset: 0 0 0 auto;
  margin: 0;
  background: #0b0b0bf7;
  color: white;
  width: min(440px, 100%);
  height: 100dvh;
  max-height: none;
  max-width: none;
  padding: 5vh 32px;
  border: none;
  overscroll-behavior: contain;
}
:global(html:has(.dive dialog[open])) {
  overflow: hidden;
}
dialog::backdrop {
  background: #0009;
}
dialog button {
  margin: 0 0 4vh auto;
}
dialog a {
  font: 500 18px sans-serif;
  border-top: 1px solid #ffffff24;
  min-height: 8vh;
}
dialog small,
dialog b {
  font: 11px monospace;
}
dialog small {
  margin-left: auto;
  color: #ccc;
}
@media (hover: hover) and (pointer: fine) {
  dialog a:hover,
  .ui-press:hover {
    color: #f1c282;
  }
}
@media (max-aspect-ratio: 1/1) {
  .caption {
    top: auto;
    bottom: 13%;
    transform: none;
  }
  h2 {
    font-size: 17vw;
  }
  .film:after,
  .macro .film:after {
    background:
      linear-gradient(0deg, #030407 30%, transparent 48%),
      linear-gradient(180deg, #030407 2%, transparent 18%);
  }
  .lineage h2 {
    font-size: 16vw;
  }
  .meter {
    gap: 7px;
  }
  nav {
    top: 36%;
  }
  .dive {
    font-size: 10px;
  }
}
@media (min-aspect-ratio: 1/1) and (max-aspect-ratio: 3/2) {
  h2 {
    font-size: 8.5vw;
  }
}
@media (max-height: 520px) {
  nav {
    top: 50%;
  }
  h2 {
    font-size: min(10vw, 17vh);
  }
  header {
    top: 6px;
  }
  button.ui-press {
    appearance: none;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
  }
  footer {
    color: #ddd;
    cursor: default;
    margin: 0;
    padding: 0;
    bottom: 6px;
  }
}

@media (min-aspect-ratio: 5/4) and (min-height: 521px) {
  .caption {
    top: auto;
    bottom: 13%;
    left: var(--edge);
    transform: none;
  }
  .caption h2 {
    font-size: min(8.2vw, 14.7vh);
  }
  .film:after,
  .macro .film:after {
    background: radial-gradient(ellipse 49% 52% at 5% 81%, #020307f2, transparent 92%);
  }
}

.label b {
  font:
    600 12px/1.1 Consolas,
    monospace;
  letter-spacing: 0.14em;
}
nav small {
  display: none;
}
@media (min-aspect-ratio: 5/4) and (min-height: 521px) {
  .caption h2 {
    letter-spacing: -0.055em;
  }
  .lineage .caption h2 {
    font-size: min(7.4vw, 13vh);
  }
  .label i {
    background: #ff772e;
    width: 2.8vw;
  }
  .caption {
    bottom: 14%;
  }
  nav .ui-press {
    position: relative;
    min-height: clamp(44px, 6vh, 72px);
  }
  nav small {
    display: block;
    position: absolute;
    right: 41px;
    opacity: 0.56;
    letter-spacing: 0.16em;
    font:
      11px Consolas,
      monospace;
  }
  nav [aria-current] small {
    opacity: 1;
    color: #ff9a52;
  }
  nav span {
    height: 1px;
    width: 12px;
    border-radius: 0;
  }
  nav [aria-current] span {
    width: 30px;
    outline: none;
    box-shadow: 0 0 9px #ff641c;
  }
}

.dive.minimal { height: 100dvh; }
.minimal .screen {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 12px;
  padding-inline: 12px;
  font: 500 1rem/1.5 system-ui, sans-serif;
  letter-spacing: normal;
}
.minimal .film { visibility: hidden; }
.minimal .screen header {
  position: static;
  display: flex;
  justify-content: center;
  padding: 0;
  width: auto;
  transform: none;
}
.minimal .mark {
  min-height: var(--control-min-height, 44px);
  color: #ff9658;
  font: inherit;
  letter-spacing: normal;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
