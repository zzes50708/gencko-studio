<script setup lang="ts">
import { useHead } from '#imports'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import HomeDnaMark from '~/components/home/HomeDnaMark.vue'
const hero3dEnabled = ref(false)
const heroAvailabilityChecked = ref(false)
const heroSceneReady = ref(false)

function showStaticHero() {
  heroSceneReady.value = false
  hero3dEnabled.value = false
}

const route = useRoute()

let prevScrollRestoration: ScrollRestoration | '' = ''
let prevHtmlOverflow = ''
let prevBodyOverflow = ''
let prevHtmlHeight = ''
let prevBodyHeight = ''
let prevHtmlOverscroll = ''
let prevBodyOverscroll = ''
let prevScrollbarWidthVar = ''
let resetScrollFrame = 0
let resetScrollTimers: number[] = []
let resetScrollUntil = 0
let heroDocumentStateRestored = false

const HERO_FORCE_START_EVENT = 'hero-lab:force-start'
const HERO_MANUAL_SCRUB_EVENT = 'hero-lab:manual-scrub'

function resetScrollTop(notifyScene = false) {
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  if (notifyScene) window.dispatchEvent(new CustomEvent(HERO_FORCE_START_EVENT))
}

function clearScheduledScrollResets() {
  resetScrollUntil = 0
  if (resetScrollFrame) {
    window.cancelAnimationFrame(resetScrollFrame)
    resetScrollFrame = 0
  }
  for (const timer of resetScrollTimers) window.clearTimeout(timer)
  resetScrollTimers = []
}

function scheduleInitialScrollReset() {
  clearScheduledScrollResets()
  resetScrollUntil = performance.now() + 240
  resetScrollTop(true)

  let frames = 0
  const clampForInitialFrames = () => {
    if (performance.now() > resetScrollUntil) {
      resetScrollFrame = 0
      return
    }
    resetScrollTop()
    frames += 1
    if (frames < 4) {
      resetScrollFrame = window.requestAnimationFrame(clampForInitialFrames)
    } else {
      resetScrollFrame = 0
    }
  }
  resetScrollFrame = window.requestAnimationFrame(clampForInitialFrames)

  // Chrome 可能在 layout / bfcache / 圖片解碼後才套回前次 scroll，這裡補延遲夾制。
  for (const delay of [60, 140, 230]) {
    resetScrollTimers.push(window.setTimeout(resetScrollTop, delay))
  }
}

function onHeroPageShow(event: PageTransitionEvent) {
  // Mount already establishes the initial position. A late normal pageshow
  // must not overwrite a visitor's scroll or keyboard progress.
  if (event.persisted) scheduleInitialScrollReset()
}

function supportsHeroWebGL() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false

  try {
    const context = document.createElement('canvas').getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
}

useHead(() => {
  const isCanonicalRoute = route.path === '/'
  const canonicalUrl = 'https://www.genckobreeding.com/'
  return {
    title: isCanonicalRoute ? 'Gencko Studio' : 'Hero Lab',
    titleTemplate: isCanonicalRoute ? '%s' : '%s | Gencko Studio',
    meta: [
      { property: 'og:url', content: canonicalUrl },
      ...(!isCanonicalRoute ? [{ name: 'robots', content: 'noindex, follow' }] : [])
    ],
    link: [{ rel: 'canonical', href: canonicalUrl }],
    noscript: [
      {
        innerHTML:
          '<style>.hero-composite--pending .hero-mobile-fallback{display:grid!important}</style>'
      }
    ]
  }
})

onMounted(() => {
  heroDocumentStateRestored = false
  prevScrollRestoration = window.history.scrollRestoration
  window.history.scrollRestoration = 'manual'

  prevHtmlOverflow = document.documentElement.style.overflow
  prevBodyOverflow = document.body.style.overflow
  prevHtmlHeight = document.documentElement.style.height
  prevBodyHeight = document.body.style.height
  prevHtmlOverscroll = document.documentElement.style.overscrollBehavior
  prevBodyOverscroll = document.body.style.overscrollBehavior
  prevScrollbarWidthVar = document.documentElement.style.getPropertyValue(
    '--hero-native-scrollbar-width'
  )

  document.body.classList.add('hero-lab-active')
  document.documentElement.classList.add('hero-lab-active-root')
  document.documentElement.style.overflow = 'auto'
  document.body.style.overflow = 'auto'
  document.documentElement.style.height = 'auto'
  document.body.style.height = 'auto'
  document.documentElement.style.overscrollBehavior = 'none'
  document.body.style.overscrollBehavior = 'none'
  const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth)
  document.documentElement.style.setProperty('--hero-native-scrollbar-width', `${scrollbarWidth}px`)
  hero3dEnabled.value = supportsHeroWebGL()
  heroAvailabilityChecked.value = true
  scheduleInitialScrollReset()
  window.addEventListener('pageshow', onHeroPageShow)
  window.addEventListener(HERO_MANUAL_SCRUB_EVENT, clearScheduledScrollResets)
})

function restoreHeroDocumentState() {
  if (heroDocumentStateRestored) return
  heroDocumentStateRestored = true

  clearScheduledScrollResets()
  window.removeEventListener('pageshow', onHeroPageShow)
  window.removeEventListener(HERO_MANUAL_SCRUB_EVENT, clearScheduledScrollResets)
  if (prevScrollRestoration) window.history.scrollRestoration = prevScrollRestoration
  document.body.classList.remove('hero-lab-active')
  document.documentElement.classList.remove('hero-lab-active-root')
  document.documentElement.style.overflow = prevHtmlOverflow
  document.body.style.overflow = prevBodyOverflow
  document.documentElement.style.height = prevHtmlHeight
  document.body.style.height = prevBodyHeight
  document.documentElement.style.overscrollBehavior = prevHtmlOverscroll
  document.body.style.overscrollBehavior = prevBodyOverscroll
  document.documentElement.style.setProperty('--hero-native-scrollbar-width', prevScrollbarWidthVar)
}

// 先於 Nuxt 頁面轉場清理，避免固定滿版場景的滾動鎖定殘留到下一頁。
onBeforeRouteLeave(() => {
  restoreHeroDocumentState()
})

onBeforeUnmount(() => {
  restoreHeroDocumentState()
})
</script>

<template>
  <div class="hero-lab full-bleed">
    <div class="sr-only">
      <h1>Gencko Studio 守宮選育工作室</h1>
      <p>豹紋守宮與肥尾守宮選購、基因工具、飼養知識與特寵醫院查詢。</p>
    </div>
    <HeroDnaGecko
      :hero3d-enabled="hero3dEnabled"
      :availability-checked="heroAvailabilityChecked"
      :scene-ready="heroSceneReady"
      @scene-ready="heroSceneReady = true"
      @scene-unavailable="showStaticHero"
    />
  </div>
  <div v-if="heroSceneReady" class="hero-lab-brand" aria-label="Gencko 科學選育工作室">
    <HomeDnaMark />
    <div>
      <span>GENCKO STUDIO</span>
      <small>BREED · SELECT · CARE</small>
    </div>
  </div>
  <NuxtLink
    v-if="heroSceneReady"
    no-prefetch
    to="/home"
    class="hero-lab-home-link btn-app btn-app--primary btn-app--sm btn-app--pill"
    aria-label="前往首頁"
  >
    首頁
  </NuxtLink>
  <nav v-if="heroSceneReady" class="hero-lab-quick-links" aria-label="主要服務">
    <NuxtLink no-prefetch to="/shop">選購守宮</NuxtLink>
    <NuxtLink no-prefetch to="/start-here">新手準備</NuxtLink>
    <NuxtLink no-prefetch to="/buying-guide">購買與售後</NuxtLink>
  </nav>
  <div v-if="hero3dEnabled" class="hero-lab-scroll-space" aria-hidden="true" />
</template>

<style scoped>
.hero-lab-quick-links {
  position: fixed;
  z-index: 3600;
  inset: auto 16px max(16px, env(safe-area-inset-bottom));
  display: flex;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}
.hero-lab-quick-links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid #ffffff50;
  background: #101216e8;
  color: #fff;
  text-decoration: none;
}
.hero-lab-quick-links a:focus-visible {
  outline: 3px solid #ffb278;
  outline-offset: 3px;
}
.hero-lab-brand {
  position: fixed;
  z-index: 3500;
  top: max(18px, env(safe-area-inset-top));
  left: max(24px, env(safe-area-inset-left));
  display: flex;
  align-items: center;
  gap: 10px;
  color: #f4f1e9;
  padding: 8px 10px;
  border: 1px solid #ffffff24;
  background: #1d2026ed;
  pointer-events: none;
}
.hero-lab-brand svg {
  width: 20px;
  height: 40px;
  color: #f0a180;
}
.hero-lab-brand span {
  display: block;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.18em;
}
.hero-lab-brand small {
  display: block;
  margin-top: 5px;
  color: #d2ccc3;
  font-size: 0.52rem;
  letter-spacing: 0.14em;
}
@media (max-width: 767px) {
  .hero-lab-brand {
    top: max(12px, env(safe-area-inset-top));
    left: 14px;
    gap: 6px;
  }
  .hero-lab-brand span {
    font-size: 0.6rem;
  }
  .hero-lab-brand small {
    font-size: 0.48rem;
  }
  .hero-lab-brand svg {
    width: 16px;
    height: 32px;
  }
}
.hero-lab {
  position: fixed;
  inset: 0 var(--hero-native-scrollbar-width, 0px) 0 0;
  z-index: 3000;
  width: auto;
  height: 100vh;
  height: 100svh;
  height: 100dvh;
  background: #07080a;
  overflow: hidden;
  /* 手機：固定覆蓋層預設會把觸控拖曳吃掉、頁面捲不動。明確允許垂直平移(捲動)，點按仍可用。 */
  touch-action: pan-y;
}

.full-bleed {
  width: 100%;
  margin-left: 0;
  margin-right: 0;
}

.hero-lab-home-link {
  position: fixed;
  top: max(18px, calc(env(safe-area-inset-top) + 8px));
  right: max(24px, calc(env(safe-area-inset-right) + 12px));
  z-index: 3600;
  min-height: var(--control-min-height);
  text-decoration: none;
}

.hero-lab-home-link:focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 3px;
}

.hero-lab-scroll-space {
  /* 拉長原生捲動旅程，讓同一格滾輪帶來更細的場景位移。 */
  /* 頁面總長：改短讓真機觸控能輕鬆滑到終章結尾（3000vh 太長、根本滑不到底）。 */
  height: 1500vh;
  height: 1500svh;
  height: 1500dvh;
  pointer-events: none;
}

@media (max-width: 767px), (hover: none), (pointer: coarse) {
  .hero-lab-quick-links {
    display: none;
  }

  .hero-lab {
    height: 100svh;
    height: 100dvh;
  }

  /* 手機保留原生觸控動畫旅程，使用較短的捲動長度。 */
  .hero-lab-scroll-space {
    height: 1100svh;
  }

  .hero-lab-home-link {
    top: max(12px, calc(env(safe-area-inset-top) + 8px));
    right: max(12px, calc(env(safe-area-inset-right) + 8px));
  }
}

:global(html.hero-lab-active-root),
:global(body.hero-lab-active) {
  scrollbar-width: none;
  -ms-overflow-style: none;
}

:global(html.hero-lab-active-root::-webkit-scrollbar),
:global(body.hero-lab-active::-webkit-scrollbar) {
  width: 0;
  height: 0;
  display: none;
}

:global(body.hero-lab-active footer),
:global(body.hero-lab-active .marquee-container),
:global(body.hero-lab-active .sticky-nav),
:global(body.hero-lab-active .reading-progress-bar) {
  display: none !important;
}

:global(body.hero-lab-active::before) {
  content: none !important;
  background: none !important;
}

@media (prefers-reduced-motion: reduce) {
  .hero-lab-home-link {
    transition: none;
  }
}
/* 根路由與替代入口共用相同、可清楚辨識的首頁按鈕。 */
.hero-lab-home-link {
  border-radius: 2px;
  border: 1px solid var(--pri);
  min-height: 44px;
  background: var(--pri);
  color: #fff;
  box-shadow: none;
  white-space: nowrap;
  font-family: var(--font-body-zh);
}
.hero-lab-home-link:hover {
  background: var(--pri);
  color: #fff;
}
@media (min-width: 768px) {
  :global(body.hero-lab-active .bottom-nav) {
    display: none !important;
  }
}
@media (max-width: 767px) {
  .hero-lab-home-link {
    display: none;
  }
}
</style>
