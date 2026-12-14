<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MOBILE_NAV_ITEMS, getNavigationGroup, isNavigationLinkActive } from '~/utils/site-navigation'
import { useVerticalSpring } from '~/composables/useVerticalSpring'
import { useMainStore } from '~/stores/useMainStore'
import { useMediaQuery } from '@vueuse/core'

const route = useRoute()
const router = useRouter()
const store = useMainStore()
const mobile = useMediaQuery('(max-width: 767px)')
const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const panel = ref(null)
const gesture = useVerticalSpring((position) => {
  if (panel.value) panel.value.style.transform = `translate3d(0, ${position}px, 0)`
})
let drag = null
const releaseStyle = () => {
  panel.value?.style.removeProperty('transform')
  panel.value?.style.removeProperty('translate')
  panel.value?.style.removeProperty('transition-property')
}
const resetDrag = () => {
  drag = null
  gesture.stop()
  gesture.track(0)
  releaseStyle()
}
const startDrag = (event) => {
  if (!event.isPrimary || event.button !== 0 || !sheetOpen.value) return
  const position = gesture.stop()
  if (reduceMotion.value) {
    drag = { id: event.pointerId, y: event.clientY, baseline: 0, samples: [[event.timeStamp, event.clientY]] }
    event.currentTarget.setPointerCapture(event.pointerId)
    return
  }
  const visual = getComputedStyle(panel.value).translate
  const baseline = panel.value.style.transform ? position : Number.parseFloat(visual.split(' ')[1]) || 0
  panel.value.style.transitionProperty = 'opacity'
  panel.value.style.translate = 'none'
  gesture.track(baseline)
  drag = { id: event.pointerId, y: event.clientY, baseline, samples: [[event.timeStamp, event.clientY]] }
  event.currentTarget.setPointerCapture(event.pointerId)
}
const moveDrag = (event) => {
  if (drag?.id !== event.pointerId) return
  const offset = drag.baseline + event.clientY - drag.y
  if (!reduceMotion.value) gesture.track(offset < 0 ? offset * 0.2 : offset)
  drag.samples = drag.samples.filter(([time]) => event.timeStamp - time <= 100)
  drag.samples.push([event.timeStamp, event.clientY])
}
const endDrag = (event, cancelled = false) => {
  if (drag?.id !== event.pointerId) return
  const distance = event.clientY - drag.y
  const [time, y] = drag.samples.find(([time]) => event.timeStamp - time <= 100) ?? [event.timeStamp, event.clientY]
  const elapsed = event.timeStamp - time
  const velocity = !cancelled && elapsed > 0 ? (event.clientY - y) / elapsed : 0
  drag = null
  const dismiss = !cancelled && distance >= 24 && distance + velocity * 120 >= 96
  if (reduceMotion.value) {
    resetDrag()
    if (dismiss) void closeSheet()
  } else {
    gesture.settle(dismiss ? (panel.value?.offsetHeight ?? 0) + 24 : 0, velocity, () => {
      if (dismiss) void closeSheet()
      else releaseStyle()
    })
  }
}
const navItems = MOBILE_NAV_ITEMS
const sheetOpen = ref(false)
const activeSheet = ref(null)
const closeButton = ref(null)
const sheet = useNativeModal(() => sheetOpen.value)
const triggerRefs = new Map()
let ownsHistoryEntry = false
let historyPop = null
const activeGroup = computed(() => getNavigationGroup(route.path))
const currentItem = computed(() => navItems.find((item) => item.key === activeSheet.value))

const isActive = (key) =>
  activeGroup.value === key ||
  (key === 'more' && (activeGroup.value === 'brand' || activeGroup.value === 'profile'))

const setTriggerRef = (key, el) => {
  if (el) triggerRefs.set(key, el)
}

const openSheet = async (key, fromHistory = false) => {
  resetDrag()
  activeSheet.value = key
  if (!sheetOpen.value && !fromHistory && !historyPop) {
    window.history.pushState({ ...window.history.state, genckoNavigationSheet: key }, '')
  }
  ownsHistoryEntry = true
  sheetOpen.value = true
  await nextTick()
  if (sheetOpen.value && activeSheet.value === key) closeButton.value?.focus({ preventScroll: true })
}

const closeSheet = async ({ restoreFocus = true, consumeHistory = true } = {}) => {
  if (!sheetOpen.value) return historyPop
  const previousKey = activeSheet.value
  sheetOpen.value = false
  drag = null
  gesture.stop()
  if (consumeHistory && ownsHistoryEntry && window.history.state?.genckoNavigationSheet) {
    historyPop = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true })
    )
    window.history.back()
    await historyPop
    historyPop = null
    if (sheetOpen.value && activeSheet.value) {
      window.history.pushState({ ...window.history.state, genckoNavigationSheet: activeSheet.value }, '')
    }
  }
  if (sheetOpen.value) return
  ownsHistoryEntry = false
  if (restoreFocus) {
    await nextTick()
    if (sheetOpen.value) return
    triggerRefs.get(previousKey)?.focus({ preventScroll: true })
  }
}

const navigateFromSheet = async (to) => {
  await closeSheet({ restoreFocus: false })
  await router.push(to)
}

const handlePopState = (event) => {
  if (historyPop) return
  const key = event.state?.genckoNavigationSheet
  if (key && mobile.value && navItems.some((item) => item.key === key)) {
    openSheet(key, true)
  } else if (sheetOpen.value) {
    closeSheet({ consumeHistory: false })
  }
}

watch(
  () => route.path,
  () => {
    if (sheetOpen.value) closeSheet({ restoreFocus: false, consumeHistory: false })
  }
)
watch(mobile, (enabled) => {
  if (!enabled && sheetOpen.value) closeSheet({ restoreFocus: false })
})
onMounted(() => window.addEventListener('popstate', handlePopState))
onUnmounted(() => window.removeEventListener('popstate', handlePopState))
</script>

<template>
  <div>
    <nav class="bottom-nav" aria-label="手機底部導覽">
      <template v-for="item in navItems" :key="item.key">
        <NuxtLink
          no-prefetch
          v-if="item.key === 'home'"
          :to="item.to"
          class="nav-item"
          :class="{ active: isActive(item.key) }"
          :aria-current="isActive(item.key) ? 'page' : undefined"
        >
          <span class="label">{{ item.label }}</span>
        </NuxtLink>
        <button
          v-else
          :ref="(el) => setTriggerRef(item.key, el)"
          type="button"
          class="nav-item nav-item-btn"
          :class="{ active: isActive(item.key) }"
          :aria-expanded="sheetOpen && activeSheet === item.key"
          aria-controls="mobile-navigation-sheet"
          @click="openSheet(item.key)"
        >
          <span class="label">
            {{ item.label }}
            <span class="sheet-caret" aria-hidden="true">▾</span>
          </span>
        </button>
      </template>
    </nav>

    <Teleport to="body">
      <dialog
        ref="sheet"
        id="mobile-navigation-sheet"
        class="navigation-dialog"
        :aria-label="currentItem ? currentItem.label + '導覽選單' : '導覽選單'"
        @cancel.prevent="closeSheet()"
        @click.self="closeSheet()"
      >
        <section v-if="currentItem" ref="panel" class="sheet" :inert="!sheetOpen">
          <div class="sheet-drag-area" aria-hidden="true"
            @pointerdown="startDrag"
            @pointermove="moveDrag"
            @pointerup="endDrag($event)"
            @pointercancel="endDrag($event, true)"
            @lostpointercapture="endDrag($event, true)"
          ><div class="sheet-handle" /></div>
          <div class="sheet-header">
            <div class="sheet-title">{{ currentItem.label }}</div>
            <button ref="closeButton" type="button" class="sheet-close" @click="closeSheet()">
              關閉
            </button>
          </div>

          <div class="sheet-body">
            <div v-if="activeSheet === 'more'" class="mobile-settings">
              <button type="button" class="sheet-item" @click="store.toggleTheme">
                {{ store.isDayMode ? '切換深色' : '切換亮色' }}
              </button>
              <button
                v-if="store.canInstall"
                type="button"
                class="sheet-item"
                @click="store.installApp"
              >
                安裝 App
              </button>
            </div>
            <section
              v-for="section in currentItem.sections"
              :key="section.label"
              class="sheet-section"
            >
              <h2 class="sheet-section-title">{{ section.label }}</h2>
              <div class="sheet-list">
                <NuxtLink
                  no-prefetch
                  v-for="link in section.links"
                  :key="link.to"
                  :to="link.to"
                  :aria-current="isNavigationLinkActive(route.path, link.to) ? 'page' : undefined"
                  class="sheet-item"
                  @click.prevent="navigateFromSheet(link.to)"
                >
                  {{ link.label }}
                  <span aria-hidden="true">→</span>
                </NuxtLink>
              </div>
            </section>
          </div>
        </section>
      </dialog>
    </Teleport>
  </div>
</template>

<style scoped>
.bottom-nav,
.sheet-overlay,
.sheet {
  display: none;
}

@media (max-width: 767px) {
  .bottom-nav {
    display: flex;
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    z-index: 9999;
    height: calc(58px + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--card-bg);
    border-top: 1px solid var(--bd);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
  }

  .nav-item {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    min-height: 48px;
    padding: 0 4px;
    color: var(--txt);
    opacity: 1;
    text-decoration: none;
    transition:
      color 180ms ease,
      opacity 180ms ease,
      background 180ms ease;
  }

  .nav-item-btn {
    border: 0;
    background: transparent;
  }

  .nav-item.active {
    color: var(--pri);
    opacity: 1;
    background: color-mix(in srgb, var(--pri) 8%, transparent);
  }

  .nav-item:focus-visible,
  .sheet-close:focus-visible,
  .sheet-item:focus-visible,
  .sheet-overlay:focus-visible {
    outline: 2px solid var(--pri);
    outline-offset: -3px;
  }

  .label {
    font-size: 0.78rem;
    font-weight: 800;
    white-space: nowrap;
  }

  .sheet-caret {
    display: inline-block;
    font-size: 0.68rem;
    opacity: 0.55;
    transform: translateY(-1px);
  }

  .sheet-overlay {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 10000;
    width: 100%;
    border: 0;
    background: rgba(10, 12, 12, 0.62);
  }

  .sheet {
    display: block;
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    z-index: 10001;
    max-height: min(78dvh, 620px);
    overflow-y: auto;
    padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    color: var(--txt);
    background: var(--card-bg-solid);
    border: 1px solid var(--bd);
    border-bottom: 0;
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -24px 70px rgba(0, 0, 0, 0.28);
  }

  .sheet-handle {
    width: 44px;
    height: 4px;
    margin: 10px auto 4px;
    border-radius: 999px;
    background: var(--bd);
  }

  .sheet-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 16px 10px;
  }

  .sheet-title {
    font-size: 1.1rem;
    font-weight: 900;
  }

  .sheet-close {
    min-height: 44px;
    padding: 7px 13px;
    color: var(--txt);
    font-weight: 800;
    border: 1px solid var(--bd);
    border-radius: 999px;
    background: transparent;
  }

  .sheet-body {
    display: grid;
    gap: 20px;
    padding: 4px 12px 10px;
  }

  .sheet-section-title {
    margin: 0 4px 8px;
    color: var(--txt-muted);
    font-size: 0.76rem;
    font-weight: 900;
    letter-spacing: 0.12em;
  }

  .sheet-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .sheet-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 48px;
    padding: 11px 13px;
    color: var(--txt);
    font-weight: 850;
    text-decoration: none;
    border: 1px solid var(--bd);
    border-radius: 12px;
    background: rgba(128, 128, 128, 0.06);
  }

  .sheet-item:active {
    color: var(--pri);
    border-color: var(--pri);
  }
}

@media (max-width: 767px) {
  .bottom-nav {
    height: calc(62px + env(safe-area-inset-bottom, 0px));
    background: color-mix(in srgb, var(--card-bg-solid) 96%, transparent);
    border-top-color: var(--bd);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }

  .nav-item {
    color: var(--txt-muted);
  }

  .nav-item.active {
    color: var(--txt);
    background: transparent;
  }

  .nav-item.active::before {
    content: '';
    position: absolute;
    top: 0;
    width: 24px;
    height: 1px;
    background: var(--pri);
  }

  .label {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.04em;
  }

  .sheet {
    padding-inline: 8px;
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -8px 24px rgb(18 14 9 / 12%);
  }

  .sheet-title {
    font-family: 'Noto Serif TC', 'Songti TC', serif;
    font-weight: 600;
  }

  .sheet-close,
  .sheet-item {
    border-radius: 2px;
  }

  .sheet-item {
    background: transparent;
    font-size: 0.82rem;
    font-weight: 600;
  }
}
@media (max-width: 767px) {
  .nav-item {
    position: relative;
  }
  .label {
    font-size: 0.75rem;
  }
  .sheet {
    max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 16px);
    overscroll-behavior: contain;
  }
  .sheet-header {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--card-bg-solid);
  }
  .mobile-settings {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .sheet-item[aria-current='page'] {
    color: var(--pri);
    border-color: var(--pri);
    background: color-mix(in srgb, var(--pri) 8%, transparent);
  }
}
.navigation-dialog {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
}
.navigation-dialog::backdrop {
  background: rgba(10, 12, 12, 0.62);
}
.navigation-dialog[open] {
  display: block;
}
.sheet-drag-area {
  display: grid;
  place-items: center;
  min-height: 32px;
  touch-action: none;
}
.sheet-drag-area .sheet-handle { margin: 0; }
@supports (transition-behavior: allow-discrete) and (overlay: auto) {
  .navigation-dialog {
    transition: display var(--motion-duration-fast) allow-discrete,
      overlay var(--motion-duration-fast) allow-discrete;
  }
  .navigation-dialog:not([open]) { pointer-events: none; }
  .navigation-dialog::backdrop {
    opacity: 0;
    transition: opacity var(--motion-duration-fast) var(--motion-ease-out);
  }
  .navigation-dialog[open]::backdrop {
    opacity: 1;
    transition-duration: var(--motion-duration-ui);
  }
  .navigation-dialog > .sheet {
    opacity: 0;
    translate: 0 12px;
    transition: opacity var(--motion-duration-fast) var(--motion-ease-out),
      translate var(--motion-duration-fast) var(--motion-ease-out);
  }
  .navigation-dialog[open] > .sheet {
    opacity: 1;
    translate: none;
    transition-duration: var(--motion-duration-ui);
  }
  @starting-style {
    .navigation-dialog[open]::backdrop { opacity: 0; }
    .navigation-dialog[open] > .sheet { opacity: 0; translate: 0 12px; }
  }
}
@media (prefers-reduced-motion: reduce) {
  .navigation-dialog, .navigation-dialog::backdrop, .navigation-dialog > .sheet {
    transition: none;
  }
  .navigation-dialog > .sheet { translate: none; }
}
</style>
