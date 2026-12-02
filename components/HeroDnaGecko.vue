<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onErrorCaptured,
  onMounted,
  ref,
  watch
} from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
const DnaGeckoParticles = defineAsyncComponent(() => import('@/components/DnaGeckoParticles.vue'))
const GalleryGlitchScreen = defineAsyncComponent(
  () => import('@/components/GalleryGlitchScreen.vue')
)
const HeroScrollProgress = defineAsyncComponent(() => import('@/components/HeroScrollProgress.vue'))

interface HeroGalleryCard {
  title: string
  color: string
  accent: string
  video: string
  poster: string
  atlasIndex: number
  to: string
  year: string
  kind: string
  description: string
}

const bottomRenderMode = ref<'always' | 'manual'>('always')
const animationRoot = ref<HTMLElement | null>(null)
const props = defineProps<{
  hero3dEnabled: boolean
  availabilityChecked: boolean
  sceneReady: boolean
}>()
const emit = defineEmits<{ 'scene-ready': []; 'scene-unavailable': [] }>()

watch(
  () => props.hero3dEnabled && !props.sceneReady,
  (loading, _, onCleanup) => {
    if (!loading) return
    const timeout = window.setTimeout(() => emit('scene-unavailable'), 30000)
    onCleanup(() => window.clearTimeout(timeout))
  }
)

onErrorCaptured(() => {
  if (props.hero3dEnabled && !props.sceneReady) emit('scene-unavailable')
})
const compactViewport = ref(false)
const canvasDpr = computed<[number, number]>(() => (compactViewport.value ? [1, 1] : [1, 1.5]))
const ambientLightIntensity = computed(() => (compactViewport.value ? 0.5 : 0.36))
const keyLightIntensity = computed(() => (compactViewport.value ? 1.45 : 1.35))
const fillLightIntensity = computed(() => (compactViewport.value ? 0.72 : 0.58))
const particlesRef = ref<{
  scrubTo: (progress: number, immediate?: boolean) => void
  scanScene: () => boolean
  focusFinale: (to: string) => void
} | null>(null)
const focusedCard = ref<HeroGalleryCard | null>(null)
const journeyProgress = ref(0)
const finaleExposureReveal = ref(0)
// 終章揭露進度：白實驗室 + 玻璃蛋易觸發 Bloom，終章時把 Bloom 平滑壓下來（其他場景不動）。
const finaleReveal = ref(0)
function setFinaleReveal(v: number) {
  finaleReveal.value = v
}
function setFinaleExposureReveal(v: number) {
  finaleExposureReveal.value = v
}
const canvasColorFilter = computed(() => {
  if (!compactViewport.value) return 'none'

  // 前段保留手機補亮；終章沿房間 wipe 漸進還原，避免白色材質被 1.14 倍亮度剪白。
  const reveal = Math.min(1, Math.max(0, finaleExposureReveal.value))
  const brightness = 1.06 + (1 - 1.06) * reveal
  const saturation = 1
  const contrast = 1.025 + (1 - 1.025) * reveal
  return `brightness(${brightness}) saturate(${saturation}) contrast(${contrast})`
})
const bloomStrength = computed(
  () => (compactViewport.value ? 0.06 : 0.1) * (1 - 0.88 * finaleReveal.value)
) // 手機降低 Bloom，避免窄畫面高亮溢出；桌面維持原值。
const bloomThreshold = computed(
  () => (compactViewport.value ? 1.12 : 1.06) + 0.1 * finaleReveal.value
) // 手機只保留高亮邊緣，桌面維持原本閾值。
const journeySegments = ref<{ key: string; end: number }[]>([])
const interactionStage = computed(() => {
  const end = (key: string, fallback: number) =>
    journeySegments.value.find((segment) => segment.key === key)?.end ?? fallback
  const p = journeyProgress.value
  if (p < end('scene01', 0.26)) return 'model'
  if (p < end('scene03', 0.4)) return 'transition'
  if (p <= end('cards', 0.66)) return 'cards'
  if (p < 0.94) return 'embryo'
  return 'finale'
})
const cardIndex = computed(() => {
  const start = journeySegments.value.find((segment) => segment.key === 'scene03')?.end ?? 0.4
  const end = journeySegments.value.find((segment) => segment.key === 'cards')?.end ?? 0.66
  return Math.max(
    0,
    Math.min(7, Math.round(((journeyProgress.value - start) / Math.max(0.001, end - start)) * 7))
  )
})
const finaleDestinations = [
  { title: '新手入門', to: '/start-here' },
  { title: '選購守宮', to: '/shop' },
  { title: '特寵醫院', to: '/hospital' },
  { title: '基因計算', to: '/calculator' }
]
let finaleFocusIndex = 0
function onSceneKeydown(event: KeyboardEvent) {
  if (selectedCard.value || event.target !== event.currentTarget) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const direction = event.key === 'ArrowRight' ? 1 : -1
    if (interactionStage.value === 'cards') stepCard(direction)
    else if (interactionStage.value === 'finale') {
      finaleFocusIndex =
        (finaleFocusIndex + direction + finaleDestinations.length) % finaleDestinations.length
      particlesRef.value?.focusFinale(finaleDestinations[finaleFocusIndex].to)
    } else return
    event.preventDefault()
  } else if (event.key === 'Enter') {
    if (interactionStage.value === 'cards' && focusedCard.value) selectHeroCard(focusedCard.value)
    else if (interactionStage.value === 'finale')
      void goFinaleAction(finaleDestinations[finaleFocusIndex].to)
    else if (interactionStage.value !== 'transition') particlesRef.value?.scanScene()
    else return
    event.preventDefault()
  }
}
function stepCard(direction: number) {
  const start = journeySegments.value.find((segment) => segment.key === 'scene03')?.end
  const end = journeySegments.value.find((segment) => segment.key === 'cards')?.end
  if (start === undefined || end === undefined) return
  const next = Math.max(0, Math.min(7, cardIndex.value + direction))
  onScrub(start + ((end - start) * next) / 7)
}
const selectedCard = ref<HeroGalleryCard | null>(null)
const isGalleryExiting = ref(false)
const galleryTransitionKey = ref(0)
const galleryDialogRef = ref<HTMLElement | null>(null)
const galleryCloseRef = ref<HTMLButtonElement | null>(null)
let closeGalleryTimer: ReturnType<typeof setTimeout> | null = null
let galleryFocusFrame = 0
let nativeScrollFrame = 0
let lastNativeScrollProgress = Number.NaN
let initialStartClampFrame = 0
let initialStartClampTimer: number | null = null
let initialStartClampUntil = 0
let finaleNavigationPending = false
let compactViewportMedia: MediaQueryList | null = null
let galleryReturnFocus: HTMLElement | null = null

const galleryVideoSource = computed(() => {
  const card = selectedCard.value
  if (!card) return ''
  return card.video
})

const heroAccessibleDestinations = [
  { title: '選購守宮', to: '/shop' },
  { title: '新手準備', to: '/start-here' },
  { title: '購買與售後', to: '/buying-guide' },
  { title: '首頁', to: '/home' },
  { title: '飼養指南', to: '/care' },
  { title: '專欄文章', to: '/articles' },
  { title: '信任保證', to: '/why-gencko' },
  { title: '種群展示', to: '/breeders' },
  { title: '基因圖鑑', to: '/genes' },
  { title: '基因計算', to: '/calculator' },
  { title: '特寵醫院', to: '/hospital' }
]

const HERO_FORCE_START_EVENT = 'hero-lab:force-start'

function resetNativeHeroState() {
  lastNativeScrollProgress = Number.NaN
  particlesRef.value?.scrubTo(0, true)
}

function clearInitialStartClamp() {
  if (initialStartClampFrame) {
    window.cancelAnimationFrame(initialStartClampFrame)
    initialStartClampFrame = 0
  }
  if (initialStartClampTimer) {
    window.clearTimeout(initialStartClampTimer)
    initialStartClampTimer = null
  }
}

function clampInitialHeroStart() {
  resetNativeHeroState()
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
}

function forceInitialHeroStart() {
  clearInitialStartClamp()
  initialStartClampUntil = performance.now() + 220
  clampInitialHeroStart()

  let frames = 0
  const clampFrame = () => {
    if (performance.now() > initialStartClampUntil) {
      initialStartClampFrame = 0
      return
    }
    clampInitialHeroStart()
    frames += 1
    if (frames < 4) {
      initialStartClampFrame = window.requestAnimationFrame(clampFrame)
    } else {
      initialStartClampFrame = 0
    }
  }
  initialStartClampFrame = window.requestAnimationFrame(clampFrame)

  initialStartClampTimer = window.setTimeout(() => {
    clampInitialHeroStart()
    initialStartClampTimer = null
    initialStartClampUntil = 0
    queueNativeHeroScrollSync()
  }, 240)
}

function getNativeHeroScrollProgress() {
  if (typeof document === 'undefined') return null
  if (!document.body.classList.contains('hero-lab-active')) return null
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
  return Math.max(0, Math.min(1, window.scrollY / maxScroll))
}

function syncNativeHeroScroll() {
  nativeScrollFrame = 0
  if (performance.now() < initialStartClampUntil) {
    clampInitialHeroStart()
    return
  }
  const progress = getNativeHeroScrollProgress()
  if (progress === null) return
  if (!particlesRef.value) return
  if (progress === lastNativeScrollProgress) return
  lastNativeScrollProgress = progress
  particlesRef.value.scrubTo(progress, false)
}

// A visitor can scrub while the lazy scene module is still loading.
watch(
  particlesRef,
  (scene) => {
    if (!scene) return
    lastNativeScrollProgress = Number.NaN
    queueNativeHeroScrollSync()
  },
  { flush: 'post' }
)

function queueNativeHeroScrollSync() {
  if (performance.now() < initialStartClampUntil) {
    clampInitialHeroStart()
    return
  }
  if (nativeScrollFrame) return
  nativeScrollFrame = window.requestAnimationFrame(syncNativeHeroScroll)
}

function scrollNativeHeroTo(progress: number) {
  if (typeof document === 'undefined') return false
  if (!document.body.classList.contains('hero-lab-active')) return false
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  if (maxScroll <= 0) return false
  window.scrollTo({
    top: Math.max(0, Math.min(1, progress)) * maxScroll,
    left: 0,
    behavior: 'auto'
  })
  return true
}

function setBottomRenderMode(mode: 'always' | 'manual') {
  if (bottomRenderMode.value !== mode) bottomRenderMode.value = mode
}

function onScrub(progress: number) {
  clearInitialStartClamp()
  initialStartClampUntil = 0
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('hero-lab:manual-scrub'))
  scrollNativeHeroTo(progress)
  // Explicit keyboard and pointer jumps must bypass native-scroll damping,
  // including when software WebGL renders too slowly to settle between keys.
  particlesRef.value?.scrubTo(progress, true)
  journeyProgress.value = Math.max(0, Math.min(1, progress))
}

function setJourneyProgress(value: number) {
  journeyProgress.value = value
}

function setJourneySegments(segments: { key: string; end: number }[]) {
  journeySegments.value = segments
}

function syncCompactViewport() {
  if (typeof window === 'undefined') return
  // DevTools 窄視窗不一定模擬 coarse pointer；低於 md 一律使用手機 DPR 與場景配置。
  compactViewport.value =
    window.innerWidth < 768 || window.matchMedia('(hover: none), (pointer: coarse)').matches
}

function selectHeroCard(card: HeroGalleryCard) {
  galleryReturnFocus =
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null
  if (closeGalleryTimer) {
    clearTimeout(closeGalleryTimer)
    closeGalleryTimer = null
  }
  isGalleryExiting.value = false
  galleryTransitionKey.value += 1
  selectedCard.value = card
  if (galleryFocusFrame) window.cancelAnimationFrame(galleryFocusFrame)
  void nextTick(() => {
    const focusCloseButton = () => galleryCloseRef.value?.focus({ preventScroll: true })
    focusCloseButton()
    // 觸控瀏覽器可能在 Vue 更新後才把焦點放回 tap 目標，下一幀再校正一次。
    galleryFocusFrame = window.requestAnimationFrame(() => {
      galleryFocusFrame = window.requestAnimationFrame(() => {
        focusCloseButton()
        galleryFocusFrame = 0
      })
    })
  })
}

function closeGalleryScene(lockReverse = true) {
  if (!selectedCard.value || isGalleryExiting.value) return
  if (galleryFocusFrame) {
    window.cancelAnimationFrame(galleryFocusFrame)
    galleryFocusFrame = 0
  }
  isGalleryExiting.value = true
  galleryTransitionKey.value += 1
  if (closeGalleryTimer) clearTimeout(closeGalleryTimer)
  closeGalleryTimer = setTimeout(() => {
    selectedCard.value = null
    isGalleryExiting.value = false
    closeGalleryTimer = null
    void nextTick(() => {
      if (galleryReturnFocus?.isConnected) galleryReturnFocus.focus()
      else animationRoot.value?.focus({ preventScroll: true })
      galleryReturnFocus = null
    })
  }, 820)
}

function onGalleryKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeGalleryScene(true)
    return
  }
  if (event.key !== 'Tab') return

  const dialog = galleryDialogRef.value
  if (!dialog) return
  const focusable = Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'button, a, input, select, textarea, video, [tabindex]:not([tabindex="-1"])'
    )
  ).filter((element) => !element.hasAttribute('disabled') && element.getClientRects().length > 0)
  if (focusable.length === 0) {
    event.preventDefault()
    dialog.focus()
    return
  }

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function onGalleryWheel(event: WheelEvent) {
  event.preventDefault()
  event.stopPropagation()
  if (event.deltaY < 0) closeGalleryScene(true)
}

async function goFinaleAction(to: string) {
  if (finaleNavigationPending) return
  finaleNavigationPending = true
  clearInitialStartClamp()
  try {
    await navigateTo(to)
  } finally {
    finaleNavigationPending = false
  }
}

onBeforeRouteLeave(() => {
  clearInitialStartClamp()
})

onMounted(() => {
  syncCompactViewport()
  compactViewportMedia = window.matchMedia('(hover: none), (pointer: coarse)')
  compactViewportMedia.addEventListener?.('change', syncCompactViewport)
  window.addEventListener('resize', syncCompactViewport, { passive: true })
})

watch(
  () => props.hero3dEnabled,
  (enabled) => {
    if (enabled) {
      forceInitialHeroStart()
      window.addEventListener(HERO_FORCE_START_EVENT, forceInitialHeroStart)
      window.addEventListener('scroll', queueNativeHeroScrollSync, { passive: true })
    } else {
      closeGalleryScene()
      window.removeEventListener(HERO_FORCE_START_EVENT, forceInitialHeroStart)
      window.removeEventListener('scroll', queueNativeHeroScrollSync)
      clearInitialStartClamp()
      if (nativeScrollFrame) window.cancelAnimationFrame(nativeScrollFrame)
      nativeScrollFrame = 0
      lastNativeScrollProgress = Number.NaN
    }
  },
  { flush: 'post' }
)

onBeforeUnmount(() => {
  compactViewportMedia?.removeEventListener?.('change', syncCompactViewport)
  window.removeEventListener('resize', syncCompactViewport)
  if (closeGalleryTimer) clearTimeout(closeGalleryTimer)
  clearInitialStartClamp()
  if (galleryFocusFrame) window.cancelAnimationFrame(galleryFocusFrame)
  galleryFocusFrame = 0
  window.removeEventListener(HERO_FORCE_START_EVENT, forceInitialHeroStart)
  window.removeEventListener('scroll', queueNativeHeroScrollSync)
  lastNativeScrollProgress = Number.NaN
  if (nativeScrollFrame) window.cancelAnimationFrame(nativeScrollFrame)
})
</script>

<template>
  <section
    ref="animationRoot"
    class="hero-composite"
    :class="{ 'hero-composite--pending': !availabilityChecked, 'hero-composite--ready': sceneReady }"
    tabindex="0"
    :aria-label="hero3dEnabled ? '互動展示，方向鍵切換卡片，Enter 操作' : 'Gencko Studio 品牌介紹'"
    @keydown="onSceneKeydown"
  >
    <div class="hero-underlay" :aria-hidden="!sceneReady">
      <div class="intro-backdrop" aria-hidden="true" />

      <div class="intro-copy">
        <p class="intro-eyebrow">ABOUT US</p>
        <h2 class="intro-title">
          <span>Scientific breeding</span>
          <span>&amp; premium gecko</span>
        </h2>
      </div>

      <div class="intro-meta">
        <p class="intro-meta__label">FOUNDED IN 2025</p>
        <p class="intro-meta__lead">We are a professional leopard gecko breeding team.</p>
        <p class="intro-meta__body">
          Taking a scientific approach, we record the genetic data of each generation, and through
          precise daily nutritional management, select and breed gecko individuals with clear
          genetic profiles and robust builds. We are committed to providing comprehensive husbandry
          plans, offering keepers trustworthy, healthy geckos and long-term, professional care and
          breeding consultation services.
        </p>
      </div>

      <div class="band-logo-stage" aria-hidden="true">
        <div class="band-logo-rig">
          <LazyHeroLogoDisc v-if="hero3dEnabled" src="/hero-logo.webp" flip />
          <img v-else class="band-logo-static" src="/hero-logo.webp" alt="" />
        </div>
      </div>
    </div>

    <div
      v-if="hero3dEnabled"
      class="hero-canvas-shell"
      @webglcontextlost.capture="emit('scene-unavailable')"
    >
      <LazyTresCanvas
        class="hero-canvas"
        clear-color="#07080a"
        :alpha="true"
        :dpr="canvasDpr"
        :render-mode="bottomRenderMode"
        :style="{ filter: canvasColorFilter }"
      >
        <TresPerspectiveCamera :position="[0, 0, 7]" :fov="55" />
        <TresAmbientLight :intensity="ambientLightIntensity" />
        <TresDirectionalLight
          :position="[2.2, 3.6, 4.4]"
          :intensity="keyLightIntensity"
          color="#fff1d9"
        />
        <TresDirectionalLight
          :position="[0, 5.8, 6.8]"
          :intensity="fillLightIntensity"
          color="#d8e5ed"
        />

        <DnaGeckoParticles
          ref="particlesRef"
          :animation-root="animationRoot"
          @scene-ready="emit('scene-ready')"
          @bottom-render-mode="setBottomRenderMode"
          @card-select="selectHeroCard"
          @card-focus="focusedCard = $event"
          @journey-progress="setJourneyProgress"
          @journey-segments="setJourneySegments"
          @finale-reveal="setFinaleReveal"
          @finale-exposure-reveal="setFinaleExposureReveal"
          @finale-action="goFinaleAction"
        />

        <LazyEffectComposer v-if="!compactViewport">
          <LazyUnrealBloom :strength="bloomStrength" :radius="0.28" :threshold="bloomThreshold" />
        </LazyEffectComposer>
      </LazyTresCanvas>
    </div>

    <div v-else class="hero-mobile-fallback">
      <div class="hero-mobile-fallback__content">
        <p class="hero-mobile-fallback__eyebrow">GENCKO STUDIO</p>
        <h2 class="hero-mobile-fallback__title">
          科學繁育
          <br />
          專業守宮
        </h2>
        <p class="hero-mobile-fallback__lead">以基因紀錄與日常照護，陪你找到適合的守宮。</p>
        <nav class="hero-mobile-fallback__links" aria-label="Gencko 快速導覽">
          <NuxtLink
            v-for="destination in heroAccessibleDestinations"
            :key="destination.to"
            :to="destination.to"
            no-prefetch
          >
            {{ destination.title }}
          </NuxtLink>
        </nav>
      </div>
    </div>

    <div v-if="sceneReady" class="scroll-cue" aria-hidden="true">
      <span class="scroll-cue__line" />
      <span class="scroll-cue__text">SCROLL</span>
    </div>

    <HeroScrollProgress
      v-if="hero3dEnabled && !selectedCard"
      :progress="journeyProgress"
      :segments="journeySegments"
      @scrub="onScrub"
    />

    <Transition name="gallery">
      <div
        v-if="selectedCard"
        ref="galleryDialogRef"
        class="gallery-scene"
        :class="{ 'gallery-scene--exiting': isGalleryExiting }"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hero-gallery-title"
        aria-describedby="hero-gallery-description"
        tabindex="-1"
        @keydown="onGalleryKeydown"
        @wheel="onGalleryWheel"
      >
        <div class="gallery-noise" aria-hidden="true" />
        <GalleryGlitchScreen
          v-if="!compactViewport"
          :key="`${selectedCard.title}-${galleryTransitionKey}`"
          class="gallery-transition-canvas"
          :card="selectedCard"
          :mode="isGalleryExiting ? 'exit' : 'enter'"
          :video-src="galleryVideoSource"
          :atlas-index="selectedCard.atlasIndex"
          :use-atlas="false"
        />
        <aside class="gallery-copy">
          <p class="gallery-kicker">GENCKO EXHIBIT</p>
          <h3 id="hero-gallery-title">{{ selectedCard.title }}</h3>
          <p class="gallery-meta">{{ selectedCard.year }} / {{ selectedCard.kind }}</p>
          <p id="hero-gallery-description" class="gallery-desc">{{ selectedCard.description }}</p>
          <button
            ref="galleryCloseRef"
            class="gallery-close"
            type="button"
            aria-label="關閉展覽"
            @click="closeGalleryScene(true)"
          >
            &lt;- CLOSE
          </button>
        </aside>

        <div
          class="gallery-projector"
          :style="{ '--screen-accent': selectedCard.accent, '--screen-color': selectedCard.color }"
        >
          <div class="gallery-projector__ground" aria-hidden="true" />
          <div class="gallery-screen">
            <div class="gallery-screen__image">
              <video
                v-if="!compactViewport"
                :key="`${selectedCard.title}-${galleryTransitionKey}-${compactViewport ? 'mobile' : 'desktop'}`"
                class="gallery-screen__video"
                :src="galleryVideoSource"
                :poster="selectedCard.poster"
                autoplay
                muted
                loop
                playsinline
                controls
              />
              <img
                v-else
                class="gallery-screen__video"
                :src="selectedCard.poster"
                :alt="`${selectedCard.title} 新版頁面預覽`"
              />
              <span class="gallery-screen__live">
                {{ compactViewport ? 'PAGE PREVIEW' : 'VIDEO PREVIEW' }}
              </span>
              <span class="gallery-screen__label">{{ selectedCard.title }}</span>
              <span class="gallery-screen__code">{{ selectedCard.kind }}</span>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.hero-composite {
  --hero-logo-mask-radius: clamp(96px, 10vw, 156px);
  position: relative;
  width: 100%;
  height: 100vh;
  overflow: hidden;
  background: #07080a;
  /* 手機觸控可捲動（canvas 為最上層觸控目標，需明確允許垂直平移）。 */
  touch-action: pan-y;
}
.hero-composite:focus {
  outline: none;
}
.hero-composite:focus-visible {
  outline: 2px solid #e79046;
  outline-offset: -2px;
}

.hero-underlay,
.hero-canvas-shell {
  position: absolute;
  inset: 0;
}

.hero-composite:not(.hero-composite--ready) :is(.hero-underlay, .hero-canvas-shell) {
  visibility: hidden;
}

.hero-underlay {
  --hero-underlay-overscan-x: 0px;
  --hero-underlay-overscan-y: 0px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(1.5rem, 6vw, 6rem);
  inset: calc(var(--hero-underlay-overscan-y) * -1) calc(var(--hero-underlay-overscan-x) * -1);
  padding: calc(clamp(3rem, 7vw, 6rem) + var(--hero-underlay-overscan-y))
    calc(clamp(1.6rem, 5vw, 5rem) + var(--hero-underlay-overscan-x));
  isolation: isolate;
  /* 使用獨立填色變數，避免 HMR 殘留的舊透明值讓斜帶只剩文字沒有黑底。 */
  background: rgba(7, 8, 10, var(--hero-underlay-fill-opacity, 1));
  opacity: var(--hero-underlay-opacity, 1);
  z-index: var(--hero-underlay-z, 1);
  clip-path: var(--hero-underlay-clip, polygon(0 0, 100% 0, 100% 100%, 0 100%));
  transition: none;
  pointer-events: none;
}

/* 斜帶內部凹陷光影：::before 內側陰影(multiply)、::after 兩緣白+橘高光(screen)
   兩者隨父層 clip-path 一起被裁到斜帶內；漸層由 JS 逐幀對齊帶緣 */
.hero-underlay::before,
.hero-underlay::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
}

.hero-underlay::before {
  background: var(--hero-underlay-shade-lo, none);
  mix-blend-mode: multiply;
}

.hero-underlay::after {
  background: var(--hero-underlay-shade-hi, none);
  mix-blend-mode: screen;
  transform: translateZ(0);
}

.hero-canvas-shell {
  background: transparent;
  z-index: var(--hero-canvas-z, 2);
  clip-path: var(--hero-clip, polygon(0 0, 100% 0, 100% 100%, 0 100%));
  mix-blend-mode: var(--hero-canvas-blend, normal);
  will-change: clip-path;
}

.hero-mobile-fallback {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: grid;
  justify-items: center;
  padding: max(1.5rem, env(safe-area-inset-top)) max(1.25rem, env(safe-area-inset-right))
    max(1.5rem, env(safe-area-inset-bottom)) max(1.25rem, env(safe-area-inset-left));
  overflow: auto;
  background:
    linear-gradient(180deg, #07080a75 0%, #07080adc 40%, #07080a 68%),
    url('/images/guide/hero-gecko.webp') center top / 100% auto no-repeat,
    #07080a;
  color: #f7efe4;
}

@media (prefers-reduced-motion: no-preference) {
  .hero-composite--pending .hero-mobile-fallback {
    display: none;
  }
}

.hero-mobile-fallback__content {
  display: grid;
  gap: 1rem;
  margin-block: auto;
  width: min(100%, 28rem);
  text-align: center;
}

.hero-mobile-fallback__eyebrow {
  margin: 0;
  color: #ffb278;
  font:
    0.72rem/1.4 'Courier New',
    monospace;
  letter-spacing: 0.28em;
}

.hero-mobile-fallback__title {
  margin: 0;
  font-size: clamp(2.25rem, 12vw, 4.5rem);
  line-height: 1.05;
  letter-spacing: -0.06em;
  text-wrap: balance;
}

.hero-mobile-fallback__lead {
  max-width: 22rem;
  margin: 0 auto;
  color: rgba(247, 239, 228, 0.72);
  font-size: 0.92rem;
  line-height: 1.7;
}

.hero-mobile-fallback__links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
  margin-top: 0.6rem;
}

.hero-mobile-fallback__links a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--control-min-height);
  padding: 0.65rem 0.55rem;
  border: 1px solid rgba(255, 178, 120, 0.28);
  border-radius: 999px;
  color: #f7efe4;
  background: rgba(255, 255, 255, 0.04);
  font-size: 0.82rem;
  font-weight: 800;
  text-decoration: none;
  transition:
    background-color var(--transition),
    border-color var(--transition);
}

.hero-mobile-fallback__links a:focus-visible {
  outline: 3px solid #ffb278;
  outline-offset: 3px;
}

.hero-mobile-fallback__links a:first-child {
  border-color: #ffb278;
  background: #f7efe4;
  color: #21140e;
}

@media (hover: hover) and (pointer: fine) {
  .hero-mobile-fallback__links a:hover {
    border-color: rgba(255, 178, 120, 0.72);
    background: rgba(255, 178, 120, 0.12);
  }
}

:deep(canvas.hero-canvas) {
  width: 100%;
  height: 100%;
  display: block;
  /* TresCanvas 會寫入 inline touch-action:none；必須強制覆蓋，手機才能原生垂直捲動。 */
  touch-action: pan-y !important;
}

.scroll-cue {
  --cue-progress: var(--hero-scroll-progress, 0);
  position: fixed;
  left: 50%;
  top: calc(50% - var(--hero-logo-dna-lift, 0vh) - clamp(8.5rem, 14vw, 12.5rem));
  z-index: 5000;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
  color: rgba(255, 214, 166, 0.98);
  opacity: calc(1 - var(--cue-progress));
  transform: translate(-50%, calc(-50% + var(--cue-progress) * -48px));
  pointer-events: none;
  filter: drop-shadow(0 0 22px rgba(255, 178, 95, 0.42)) drop-shadow(0 14px 34px rgba(0, 0, 0, 0.5));
}

@media (max-width: 767px), (hover: none), (pointer: coarse) {
  .scroll-cue {
    display: none;
  }
}

.scroll-cue__line {
  width: 2px;
  height: 5rem;
  background: linear-gradient(180deg, rgba(255, 196, 128, 0), rgba(255, 196, 128, 1));
  transform-origin: top;
  animation: scrollCueLine 1.45s ease-in-out infinite;
}

.scroll-cue__text {
  font-family: 'Courier New', Courier, monospace;
  font-size: 1rem;
  letter-spacing: 0.34em;
}

.finale-action-grid {
  position: fixed;
  left: 50%;
  bottom: clamp(4rem, 8vh, 6rem);
  z-index: 6650;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(0.45rem, 0.75vw, 0.8rem);
  width: min(60vw, 900px);
  opacity: var(--shop-progress, 0);
  pointer-events: none;
  transform-origin: center bottom;
  transform-style: preserve-3d;
  transform: translateX(-50%) perspective(900px) rotateX(45deg)
    translateY(calc(22px * (1 - var(--shop-progress, 0))))
    scale(calc(0.92 + var(--shop-progress, 0) * 0.08));
  transition:
    opacity 180ms ease,
    transform 260ms cubic-bezier(0.22, 0.8, 0.2, 1);
}

.finale-action-grid--active {
  pointer-events: auto;
}

.finale-shop-button {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.12rem;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: clamp(88px, 11vh, 112px);
  padding: 0 1rem;
  color: rgba(255, 246, 232, 0.96);
  font-family: 'Courier New', Courier, monospace;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  background: transparent;
  border: 0;
  border-radius: 0;
  clip-path: none;
  transform-style: preserve-3d;
  backface-visibility: hidden;
  --button-rise: 8px;
  transform: none;
  box-shadow: none;
  backdrop-filter: none;
  transition:
    filter 160ms ease,
    border-color 160ms ease,
    transform 160ms ease,
    box-shadow 160ms ease;
  overflow: hidden;
}

.finale-shop-button::before,
.finale-shop-button::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* 後排離相機較遠，抬高後與前排連成一個向牆面上升的整體斜面。 */
.finale-shop-button:nth-child(-n + 2) {
  --button-rise: 34px;
}

.finale-shop-button::before {
  display: none;
}

.finale-shop-button::after {
  display: none;
}

.finale-shop-button span {
  font-size: clamp(1rem, 1.8vw, 1.55rem);
  color: transparent;
  transform: none;
}

.finale-shop-button small {
  color: transparent;
  font-size: 0.72rem;
  letter-spacing: 0.34em;
  text-shadow: none;
  transform: none;
}

@media (hover: hover) and (pointer: fine) {
  .finale-shop-button:hover {
    filter: brightness(1.08) saturate(1.08);
    transform: scale(1.018);
  }
}

@media (hover: none), (pointer: coarse) {
  .finale-action-grid {
    bottom: max(1rem, 4vh);
    width: min(88vw, 480px);
    gap: 0.45rem;
  }

  .finale-shop-button {
    height: clamp(54px, 8vh, 66px);
    padding: 0 0.55rem;
  }

  .finale-shop-button span {
    font-size: clamp(0.86rem, 4vw, 1.05rem);
  }

  .finale-shop-button small {
    font-size: 0.58rem;
    letter-spacing: 0.18em;
  }
}

.gallery-scene {
  position: fixed;
  inset: 0;
  z-index: 7000;
  overflow: hidden;
  color: rgba(245, 241, 236, 0.92);
  background:
    radial-gradient(circle at 52% 42%, rgba(99, 152, 170, 0.18), transparent 24%),
    radial-gradient(circle at 30% 70%, rgba(214, 115, 62, 0.1), transparent 30%),
    linear-gradient(90deg, #0f0c0d, #050708 52%, #020304);
  isolation: isolate;
}

.gallery-scene::before,
.gallery-scene::after {
  content: '';
  position: absolute;
  pointer-events: none;
}

.gallery-scene::before {
  inset: -12%;
  z-index: 0;
  background:
    radial-gradient(
      ellipse at 62% 49%,
      color-mix(in srgb, var(--screen-color, #d88a48) 20%, transparent),
      transparent 31%
    ),
    linear-gradient(90deg, transparent 47%, rgba(255, 235, 209, 0.05) 50%, transparent 53%);
  filter: blur(22px);
  opacity: 0.78;
}

.gallery-scene::after {
  inset: 8% 7%;
  z-index: 1;
  border: 1px solid rgba(255, 222, 192, 0.07);
  clip-path: polygon(
    0 0,
    15% 0,
    15% 1px,
    85% 1px,
    85% 0,
    100% 0,
    100% 15%,
    calc(100% - 1px) 15%,
    calc(100% - 1px) 85%,
    100% 85%,
    100% 100%,
    85% 100%,
    85% calc(100% - 1px),
    15% calc(100% - 1px),
    15% 100%,
    0 100%,
    0 85%,
    1px 85%,
    1px 15%,
    0 15%
  );
  opacity: 0.72;
}

.gallery-noise {
  position: absolute;
  inset: -10%;
  z-index: 0;
  pointer-events: none;
  opacity: 0.48;
  background:
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.05) 0 1px, transparent 1px 4px),
    repeating-linear-gradient(90deg, rgba(255, 145, 78, 0.08) 0 1px, transparent 1px 19px),
    linear-gradient(115deg, transparent 0 24%, rgba(255, 255, 255, 0.08) 25%, transparent 26% 100%);
  mix-blend-mode: screen;
  mask-image: radial-gradient(ellipse at 52% 50%, #000 0 55%, transparent 83%);
  animation: galleryNoiseDrift 9s steps(8) infinite;
}

.gallery-transition-canvas {
  position: absolute;
  inset: 0;
  z-index: 4;
  width: 100%;
  height: 100%;
  pointer-events: none;
  mix-blend-mode: screen;
  animation: galleryTransitionOut 0.9s cubic-bezier(0.2, 0.84, 0.18, 1) both;
}

.gallery-scene--exiting .gallery-transition-canvas {
  animation: galleryTransitionExit 0.82s cubic-bezier(0.2, 0.84, 0.18, 1) both;
}

.gallery-scene--exiting .gallery-copy,
.gallery-scene--exiting .gallery-projector {
  opacity: 0;
  transition:
    opacity 0.36s ease,
    transform 0.36s cubic-bezier(0.2, 0.84, 0.18, 1);
}

.gallery-scene--exiting .gallery-copy {
  transform: translateY(-3.5vh) scale(0.98);
}

.gallery-scene--exiting .gallery-projector {
  transform: translateY(calc(-50% - 3.5vh)) perspective(1100px) rotateY(-5deg) rotateX(1.5deg)
    scale(0.98);
}

.gallery-copy {
  position: absolute;
  left: clamp(1.1rem, 3vw, 2.4rem);
  bottom: clamp(1.4rem, 6vh, 5rem);
  z-index: 5;
  width: min(22rem, calc(100vw - 2.2rem));
  font-family: 'Courier New', Courier, monospace;
  text-transform: uppercase;
  text-shadow: 0 0 20px rgba(255, 198, 150, 0.12);
}

.gallery-kicker {
  margin: 0 0 1.35rem;
  color: rgba(255, 188, 132, 0.9);
  font-size: 0.8rem;
  letter-spacing: 0.22em;
}

.gallery-copy h3 {
  margin: 0 0 1rem;
  font-size: clamp(1.15rem, 2vw, 1.6rem);
  line-height: 1.1;
  letter-spacing: -0.04em;
  color: #fff;
}

.gallery-meta {
  margin: 0 0 1.2rem;
  color: rgba(211, 199, 194, 0.56);
  font-size: 0.88rem;
  line-height: 1.8;
}

.gallery-desc {
  margin: 0 0 1.4rem;
  color: rgba(235, 226, 220, 0.72);
  font-size: 0.92rem;
  line-height: 1.75;
  text-transform: none;
  text-wrap: pretty;
}

.gallery-close {
  border: 0;
  padding: 0;
  color: rgba(245, 241, 236, 0.82);
  background: transparent;
  font: inherit;
  letter-spacing: 0.08em;
  text-decoration: underline;
  text-underline-offset: 0.22em;
  cursor: pointer;
}

.gallery-close:focus-visible {
  outline: 2px solid #ffb567;
  outline-offset: 4px;
}
@media (prefers-reduced-motion: reduce) {
  .hero-mobile-fallback__links a {
    transition: none;
  }

  .scroll-cue__line,
  .gallery-noise,
  .gallery-screen__image::before,
  .gallery-transition-canvas,
  .gallery-enter-active .gallery-projector,
  .gallery-enter-active .gallery-copy {
    animation: none;
  }

  .gallery-enter-active,
  .gallery-leave-active {
    transition-duration: 1ms;
  }
}

.gallery-projector {
  position: absolute;
  left: clamp(23rem, 31vw, 37rem);
  top: 50%;
  z-index: 2;
  width: min(56vw, 760px);
  transform: translateY(-50%) perspective(1100px) rotateY(-5deg) rotateX(1.5deg);
  transform-origin: center;
  transform-style: preserve-3d;
  isolation: isolate;
  filter: drop-shadow(0 34px 90px rgba(0, 0, 0, 0.72));
}

.gallery-projector::after {
  content: '';
  position: absolute;
  z-index: -1;
  left: 50%;
  bottom: -8%;
  width: 50%;
  aspect-ratio: 3.8 / 1;
  border: 1px solid color-mix(in srgb, var(--screen-accent) 32%, transparent);
  border-radius: 50%;
  box-shadow:
    0 0 22px color-mix(in srgb, var(--screen-color) 28%, transparent),
    inset 0 0 14px color-mix(in srgb, var(--screen-accent) 16%, transparent);
  opacity: 0.54;
  transform: translateX(-50%) translateZ(-52px) perspective(620px) rotateX(68deg);
  transform-origin: center top;
}

.gallery-projector__ground {
  position: absolute;
  left: 50%;
  bottom: -24%;
  z-index: -3;
  width: 94%;
  aspect-ratio: 2.4 / 1;
  pointer-events: none;
  background:
    radial-gradient(
      ellipse at 50% 22%,
      color-mix(in srgb, var(--screen-color) 30%, transparent),
      transparent 42%
    ),
    radial-gradient(
      ellipse at 50% 36%,
      color-mix(in srgb, var(--screen-accent) 18%, transparent),
      transparent 68%
    );
  filter: blur(14px);
  mix-blend-mode: screen;
  opacity: 0.58;
  transform: translateX(-50%) translateZ(-76px) perspective(620px) rotateX(68deg);
  transform-origin: center top;
}

.gallery-screen {
  --screen-color: #d88a48;
  --screen-accent: #6f96c7;
  position: relative;
  aspect-ratio: 16 / 9.5;
  padding: clamp(0.55rem, 1vw, 0.9rem);
  transform: translateZ(24px);
  transform-style: preserve-3d;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(185, 176, 165, 0.78)),
    linear-gradient(90deg, rgba(255, 255, 255, 0.25), transparent);
  clip-path: polygon(4% 0, 96% 0, 100% 7%, 100% 92%, 96% 100%, 4% 100%, 0 92%, 0 7%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.62),
    inset 0 -16px 28px rgba(0, 0, 0, 0.18),
    0 0 44px rgba(255, 201, 145, 0.13),
    0 20px 34px rgba(0, 0, 0, 0.34);
}

.gallery-screen::before,
.gallery-screen::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.gallery-screen::before {
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0.36),
    transparent 11% 89%,
    rgba(0, 0, 0, 0.26)
  );
  mix-blend-mode: overlay;
}

.gallery-screen::after {
  inset: 0.55rem;
  border: 1px solid rgba(255, 244, 229, 0.24);
  clip-path: inherit;
}

.gallery-screen__image {
  position: relative;
  display: grid;
  place-items: center;
  height: 100%;
  overflow: hidden;
  background:
    linear-gradient(120deg, color-mix(in srgb, var(--screen-accent) 70%, #071117), transparent 42%),
    radial-gradient(
      circle at 72% 36%,
      color-mix(in srgb, var(--screen-color) 62%, transparent),
      transparent 28%
    ),
    linear-gradient(
      160deg,
      #101416,
      color-mix(in srgb, var(--screen-color) 34%, #0d0f10) 48%,
      #060708
    );
  clip-path: polygon(4% 0, 96% 0, 100% 7%, 100% 92%, 96% 100%, 4% 100%, 0 92%, 0 7%);
}

.gallery-screen__video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #090b0c;
  filter: saturate(0.88) contrast(1.1) brightness(0.92);
  z-index: 0;
}

.gallery-screen__image::before {
  content: '';
  position: absolute;
  inset: -20%;
  background:
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.08) 0 1px, transparent 1px 5px),
    linear-gradient(105deg, transparent 0 40%, rgba(255, 255, 255, 0.16) 45%, transparent 54% 100%);
  opacity: 0.45;
  z-index: 1;
  pointer-events: none;
  mix-blend-mode: screen;
  animation: galleryScan 5.5s linear infinite;
}

.gallery-screen__label {
  position: relative;
  z-index: 2;
  color: rgba(255, 250, 242, 0.92);
  font-size: clamp(2.2rem, 6vw, 5.4rem);
  font-weight: 800;
  letter-spacing: -0.07em;
  text-shadow:
    0 0 20px color-mix(in srgb, var(--screen-color) 50%, transparent),
    0 12px 34px rgba(0, 0, 0, 0.55);
}

.gallery-screen__code {
  position: absolute;
  left: 2rem;
  bottom: 1.8rem;
  z-index: 2;
  color: rgba(255, 237, 218, 0.58);
  font-family: 'Courier New', Courier, monospace;
  font-size: 0.78rem;
  letter-spacing: 0.08em;
}

.gallery-screen__live {
  position: absolute;
  top: 1.2rem;
  right: 1.45rem;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  color: rgba(255, 246, 233, 0.82);
  font-family: 'Courier New', Courier, monospace;
  font-size: clamp(0.57rem, 0.75vw, 0.72rem);
  letter-spacing: 0.12em;
}

.gallery-screen__live::before {
  content: '';
  width: 0.42rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--screen-color);
  box-shadow: 0 0 10px var(--screen-color);
}

/* 轉場前後淡入淡出，遮住 gallery WebGL 初始化那一兩幀的卡頓 */
.gallery-enter-active {
  transition:
    opacity 0.42s ease,
    filter 0.42s ease;
}

.gallery-leave-active {
  transition:
    opacity 0.36s ease,
    filter 0.36s ease;
}

.gallery-enter-from {
  opacity: 0;
  filter: blur(8px);
}

.gallery-leave-to {
  opacity: 0;
  filter: blur(10px);
}

.gallery-enter-active .gallery-projector {
  animation: galleryScreenIn 0.72s cubic-bezier(0.2, 0.84, 0.18, 1) both;
}

.gallery-enter-active .gallery-copy {
  animation: galleryCopyIn 0.55s cubic-bezier(0.2, 0.84, 0.18, 1) 0.08s both;
}

@keyframes scrollCueLine {
  0% {
    transform: scaleY(0.28);
    opacity: 0.35;
  }

  48% {
    transform: scaleY(1);
    opacity: 1;
  }

  100% {
    transform: scaleY(0.28) translateY(0.7rem);
    opacity: 0.25;
  }
}

@keyframes galleryScreenIn {
  from {
    opacity: 0;
    transform: translateY(-42%) perspective(1100px) rotateY(-17deg) rotateX(6deg) translateZ(-110px)
      scale(0.74);
  }

  to {
    opacity: 1;
    transform: translateY(-50%) perspective(1100px) rotateY(-5deg) rotateX(1.5deg) scale(1);
  }
}

@keyframes galleryTransitionOut {
  0% {
    opacity: 1;
    filter: saturate(1.35) contrast(1.14);
  }

  72% {
    opacity: 0.82;
  }

  100% {
    opacity: 0;
    filter: saturate(1) contrast(1);
  }
}

@keyframes galleryTransitionExit {
  0% {
    opacity: 0;
    filter: saturate(1) contrast(1);
  }

  18% {
    opacity: 1;
    filter: saturate(1.45) contrast(1.2);
  }

  100% {
    opacity: 0;
    filter: saturate(1) contrast(1);
  }
}

@keyframes galleryCopyIn {
  from {
    opacity: 0;
    transform: translateX(-1.2rem);
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes galleryNoiseDrift {
  0%,
  100% {
    transform: translate3d(0, 0, 0);
  }

  50% {
    transform: translate3d(-2%, 1%, 0);
  }
}

@keyframes galleryScan {
  from {
    transform: translateY(-10%);
  }

  to {
    transform: translateY(10%);
  }
}

.intro-backdrop {
  position: absolute;
  inset: 0;
  z-index: -1;
  background: none;
  opacity: 0;
}

.intro-copy,
.intro-meta {
  position: relative;
  z-index: 1;
}

.intro-eyebrow,
.intro-meta__label {
  font-family: var(--font-body-zh);
  font-weight: 500;
}

.intro-copy,
.intro-meta {
  opacity: var(--hero-initial-copy-opacity, 0);
  transform-origin: center;
  transition: none;
}

.intro-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 1.25rem;
  color: #c99b76;
  font-size: 0.66rem;
  letter-spacing: 0.22em;
}

.intro-eyebrow::before {
  content: '';
  width: 1.8rem;
  height: 1px;
  background: currentColor;
}

.intro-title {
  margin: 0;
  font-family: Georgia, 'Times New Roman', serif;
  font-weight: 400;
  font-size: clamp(2.35rem, 3.3vw, 4.4rem);
  line-height: 1.12;
  letter-spacing: -0.025em;
  text-wrap: balance;
}

.intro-title span {
  display: block;
  color: #f0eae0;
  text-shadow: 0 2px 2px rgba(0, 0, 0, 0.22);
}

.intro-title span + span {
  color: #c9bca9;
  font-style: italic;
}

.intro-copy {
  justify-self: start;
  max-width: min(29vw, 32rem);
  transform: translate(2vw, -11vh);
}

.intro-logo-stage {
  --hero-logo-mask-radius: clamp(96px, 10vw, 156px);
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  opacity: var(--hero-initial-logo-opacity, 0);
  transform: translate(-50%, calc(-50% - var(--hero-logo-dna-lift, 0vh)));
  pointer-events: none;
}

.intro-logo-rig {
  position: relative;
  width: clamp(190px, 20vw, 300px);
  aspect-ratio: 1 / 1;
  display: grid;
  place-items: center;
  transform: scale(var(--hero-initial-logo-scale, 0.92));
  transform-origin: center;
  filter: drop-shadow(0 24px 58px rgba(255, 122, 40, 0.34))
    drop-shadow(0 10px 30px rgba(255, 90, 30, 0.2));
}

.band-logo-stage {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 3;
  display: grid;
  place-items: center;
  opacity: var(--hero-band-logo-opacity, 0);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.band-logo-rig {
  width: clamp(190px, 20vw, 300px);
  aspect-ratio: 1 / 1;
  transform: scale(1.2);
  transform-origin: center;
  filter: brightness(0.96) saturate(0.98) drop-shadow(0 12px 24px rgba(255, 122, 40, 0.16));
}

.band-logo-static {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.intro-meta {
  justify-self: end;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  max-width: 23rem;
  min-width: 0;
  color: #bcbab5;
  text-align: left;
}

.intro-meta__label {
  margin: 0 0 0.25rem;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid rgba(201, 155, 118, 0.28);
  font-size: 0.65rem;
  letter-spacing: 0.18em;
  color: #c99b76;
}

.intro-meta p {
  margin: 0;
  font-family: var(--font-body-zh);
  font-size: 0.86rem;
  line-height: 1.75;
  letter-spacing: normal;
  overflow-wrap: break-word;
  text-wrap: pretty;
}

.intro-meta .intro-meta__label {
  font-size: 0.65rem;
  letter-spacing: 0.18em;
}

.intro-meta .intro-meta__lead {
  font-size: 1rem;
  line-height: 1.6;
  color: #ece5da;
}

.intro-copy,
.intro-title,
.intro-meta {
  min-width: 0;
  overflow-wrap: break-word;
}

@media (max-width: 1024px) {
  .hero-underlay {
    grid-template-columns: 1fr;
    justify-items: center;
    text-align: center;
  }

  .intro-meta {
    align-items: center;
    align-self: end;
    max-width: 32rem;
    text-align: center;
  }

  .intro-copy {
    max-width: min(100%, 30rem);
  }

  .intro-copy,
  .intro-meta {
    transform: none;
  }
}

@media (max-width: 767px), (hover: none), (pointer: coarse) {
  .hero-composite {
    height: 100svh;
    height: 100dvh;
    min-height: 100svh;
  }

  .hero-underlay {
    --hero-underlay-overscan-x: clamp(3.5rem, 20vw, 6.5rem);
    --hero-underlay-overscan-y: clamp(7rem, 24vh, 11rem);
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
    align-items: stretch;
    align-content: stretch;
    justify-items: center;
    min-height: 140svh;
    min-height: 140dvh;
    padding: calc(max(1.4rem, env(safe-area-inset-top)) + var(--hero-underlay-overscan-y))
      calc(max(1rem, env(safe-area-inset-right)) + var(--hero-underlay-overscan-x))
      calc(max(2.25rem, env(safe-area-inset-bottom)) + var(--hero-underlay-overscan-y))
      calc(max(1rem, env(safe-area-inset-left)) + var(--hero-underlay-overscan-x));
    gap: 0;
  }

  .intro-title {
    /* 手機窄寬度會讓第一行自動折行，保留足夠行高避免字框互相覆蓋。 */
    width: min(100%, 20rem);
    font-size: clamp(1.65rem, 7.2vw, 2.4rem);
    line-height: 1.14;
    letter-spacing: -0.025em;
  }

  .intro-meta p {
    font-size: 0.78rem;
    line-height: 1.7;
  }

  .intro-meta .intro-meta__lead {
    font-size: 0.88rem;
  }

  .intro-logo-rig {
    width: min(54vw, 240px);
  }

  .intro-copy,
  .intro-meta {
    width: min(100%, 34rem);
  }

  .intro-copy {
    align-self: start;
    justify-self: center;
    max-width: min(100%, 19rem);
    padding-top: clamp(1.2rem, 6vh, 3.5rem);
    text-align: center;
  }

  .intro-meta {
    align-self: end;
    justify-self: center;
    max-width: min(100%, 18.5rem);
    padding-bottom: clamp(5.5rem, 12vh, 8rem);
    text-align: center;
  }

  .intro-meta__label {
    width: 100%;
    padding-bottom: 0.55rem;
  }

  .band-logo-stage {
    top: 40%;
  }

  .band-logo-rig {
    width: min(48vw, 200px);
    transform: scale(1.06);
  }

  .scroll-cue {
    top: calc(50% - var(--hero-logo-dna-lift, 0vh) - clamp(5rem, 11vh, 7rem));
    gap: 0.55rem;
  }

  .scroll-cue__line {
    height: clamp(2.4rem, 8vh, 4rem);
  }

  .scroll-cue__text {
    font-size: clamp(0.7rem, 2.6vw, 0.9rem);
    letter-spacing: 0.24em;
  }

  .gallery-projector {
    left: 50%;
    top: 31%;
    width: min(92vw, 34rem);
    transform: translate(-50%, -50%) perspective(900px) rotateY(-3deg) rotateX(1deg);
  }

  .gallery-screen {
    padding: clamp(0.3rem, 1.6vw, 0.55rem);
  }

  .gallery-copy {
    left: max(1rem, env(safe-area-inset-left));
    right: max(1rem, env(safe-area-inset-right));
    bottom: max(1rem, env(safe-area-inset-bottom));
    width: auto;
    max-width: none;
    padding: 0.85rem 0.9rem;
    background: linear-gradient(180deg, rgba(5, 7, 8, 0), rgba(5, 7, 8, 0.84) 24%);
  }

  .gallery-kicker {
    margin-bottom: 0.55rem;
    font-size: 0.66rem;
    letter-spacing: 0.16em;
  }

  .gallery-copy h3 {
    margin-bottom: 0.45rem;
    font-size: clamp(1rem, 5vw, 1.35rem);
  }

  .gallery-meta {
    margin-bottom: 0.45rem;
    font-size: 0.7rem;
    line-height: 1.45;
  }

  .gallery-desc {
    display: -webkit-box;
    max-width: 42rem;
    margin-bottom: 0.65rem;
    overflow: hidden;
    font-size: 0.74rem;
    line-height: 1.48;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .gallery-close {
    min-height: 2.75rem;
    font-size: 0.72rem;
  }

  .gallery-transition-canvas {
    animation-duration: 0.68s;
  }

  /* 手機直接從置中位置進場，避免先從上方偏位再回到螢幕中心。 */
  .gallery-enter-active .gallery-projector {
    animation-name: galleryScreenInMobile;
  }

  .gallery-enter-active,
  .gallery-leave-active {
    transition-duration: 0.34s;
  }

  @keyframes galleryScreenInMobile {
    from {
      opacity: 0;
      transform: translate(-50%, -50%) perspective(900px) rotateY(-3deg) rotateX(1deg) scale(0.86);
    }

    to {
      opacity: 1;
      transform: translate(-50%, -50%) perspective(900px) rotateY(-3deg) rotateX(1deg) scale(1);
    }
  }
}
</style>
