<script setup lang="ts">
definePageMeta({
  layout: false,
  validate: () => import.meta.dev,
})
useSeoMeta({ title: 'Gencko Studio 首頁展覽型原型', robots: 'noindex, nofollow' })

const variants = ['滿版', '展牆', '展櫃']
const route = useRoute()
const current = ref(Math.max(0, ['1', '2', '3'].indexOf(String(route.query.v))))
const picker = ref<HTMLElement>()
const indicator = ref<HTMLElement>()
const ready = ref(false)
let frame = 0

function moveHighlight() {
  const button = picker.value?.children[current.value + 1] as HTMLElement | undefined
  if (!button || !indicator.value) return
  indicator.value.style.width = button.offsetWidth + 'px'
  indicator.value.style.transform = `translateX(${button.offsetLeft}px)`
}

function select(index: number) {
  current.value = index
  moveHighlight()
  const url = new URL(window.location.href)
  url.searchParams.set('v', String(index + 1))
  history.replaceState(history.state, '', url)
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  if (event.metaKey || event.ctrlKey || event.altKey || target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
  const number = Number(event.key)
  if (number >= 1 && number <= variants.length) select(number - 1)
  else if (event.key === 'ArrowRight') select((current.value + 1) % variants.length)
  else if (event.key === 'ArrowLeft') select((current.value - 1 + variants.length) % variants.length)
}

onMounted(() => {
  moveHighlight()
  frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { ready.value = true }) })
  window.addEventListener('resize', moveHighlight)
  document.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('resize', moveHighlight)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="exhibit-preview">
    <header class="exhibit-header">
      <NuxtLink to="/home" class="wordmark">GENCKO STUDIO</NuxtLink>
      <nav aria-label="網站導覽">
        <NuxtLink to="/start-here">新手入門</NuxtLink>
        <NuxtLink to="/shop">商店</NuxtLink>
      </nav>
    </header>

    <main :key="current">
      <section class="exhibit" :class="'exhibit--' + (current + 1)" aria-labelledby="exhibit-title">
        <figure class="exhibit-photo">
          <img src="/images/home-gecko.webp" alt="Gencko Studio 飼育的守宮" fetchpriority="high">
          <figcaption>GENCKO STUDIO <span>TAIWAN</span></figcaption>
        </figure>
        <div class="exhibit-copy">
          <p class="exhibit-species">LEOPARD GECKO · FAT-TAILED GECKO</p>
          <h1 id="exhibit-title">專業守宮繁育工作室，<br>嚴選穩定血系。</h1>
          <div class="exhibit-actions">
            <NuxtLink to="/shop" class="exhibit-primary btn-app btn-app--primary">購買個體 <span aria-hidden="true">↗</span></NuxtLink>
            <NuxtLink class="ui-press ui-compact" to="/merch">設備配置建議（規劃中）</NuxtLink>
          </div>
        </div>
      </section>

      <nav class="exhibit-continuation" aria-label="探索 Gencko">
        <NuxtLink to="/start-here">第一次養守宮 <span aria-hidden="true">↗</span></NuxtLink>
        <NuxtLink to="/care">查飼養照護 <span aria-hidden="true">↗</span></NuxtLink>
        <NuxtLink to="/">觀看品牌動畫 <span aria-hidden="true">↗</span></NuxtLink>
      </nav>
    </main>

    <nav ref="picker" class="proto-picker" aria-label="Prototype variants" :data-ready="ready ? '' : undefined">
      <span ref="indicator" class="proto-picker-highlight" aria-hidden="true"></span>
      <button v-for="(name, index) in variants" :key="name" class="proto-picker-item ui-press ui-compact"
        :data-active="index === current ? '' : undefined" :aria-current="index === current ? 'true' : undefined"
        @click="select(index)">{{ name }}</button>
    </nav>
  </div>
</template>

<style scoped>
.exhibit-preview {
  --ink: #151510;
  --paper: #eee9dc;
  --olive: #323a25;
  background: var(--paper);
  color: var(--ink);
  min-height: 100svh;
  padding-bottom: 72px;
}
.exhibit-preview a:not(.btn-app) {
  display: inline-flex;
  align-items: center;
  gap: .7rem;
  min-height: 44px;
  color: inherit;
  text-decoration: none;
}
.exhibit-preview a:focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
.exhibit-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 62px;
  padding: 0 clamp(16px, 5vw, 76px);
  background: var(--ink);
  color: var(--paper);
}
.exhibit-header nav { display: flex; gap: clamp(12px, 3vw, 36px); }
.wordmark { letter-spacing: .12em; font-weight: 800; }
.exhibit { position: relative; }
.exhibit-photo { margin: 0; min-width: 0; }
.exhibit-photo img { display: block; width: 100%; height: 100%; object-fit: cover; }
.exhibit-photo figcaption {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  font-size: .72rem;
  letter-spacing: .14em;
}
.exhibit-copy { padding: clamp(22px, 5vw, 80px); position: relative; }
.exhibit-copy h1 {
  color: inherit;
  font-size: clamp(1.75rem, 4vw, 4.4rem);
  line-height: 1.22;
  letter-spacing: -.045em;
  margin: 0 0 1.6rem;
}
.exhibit-species { font-size: .72rem; letter-spacing: .13em; margin: 0 0 1rem; }
.exhibit-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 20px; }
.exhibit--1 { display: grid; align-items: end; min-height: min(76svh, 780px); color: #fff; background: #25251c; }
.exhibit--1 .exhibit-photo { position: absolute; inset: 0; }
.exhibit--1 .exhibit-photo::after { content: ''; position: absolute; inset: 0; background: linear-gradient(0deg, #13160ff5 0%, #13160f70 52%, transparent 82%); }
.exhibit--1 figcaption { position: absolute; inset: 12px clamp(22px, 5vw, 80px) auto; z-index: 1; text-shadow: 0 1px 5px #000; }
.exhibit--2 { max-width: 1140px; margin: auto; padding: clamp(16px, 4vw, 56px); }
.exhibit--2 img { aspect-ratio: 2.25; height: auto; }
.exhibit--2 figcaption { border-bottom: 1px solid #8f897a; }
.exhibit--2 .exhibit-copy { padding: 24px 0 0; }
.exhibit--2 h1 { font-size: clamp(1.75rem, 3.2vw, 3.5rem); }
.exhibit--3 {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  align-items: center;
  min-height: min(72svh, 750px);
  padding: clamp(16px, 4vw, 64px);
  background: var(--olive);
  color: var(--paper);
}
.exhibit--3 .exhibit-photo { grid-column: 2; grid-row: 1; border: 1px solid #a9a88e; padding: 12px; }
.exhibit--3 .exhibit-photo img { aspect-ratio: 1.25; height: auto; }
.exhibit--3 .exhibit-copy { grid-column: 1; grid-row: 1; padding-left: 0; }
.exhibit-continuation {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 28px;
  padding: 14px clamp(16px, 5vw, 76px);
  border-top: 1px solid #c3beaf;
}
@media (max-width: 767px) {
  .exhibit--1 { min-height: max(510px, 72svh); }
  .exhibit--2 img { aspect-ratio: 1.35; }
  .exhibit--3 { grid-template-columns: 1fr; }
  .exhibit--3 .exhibit-photo, .exhibit--3 .exhibit-copy { grid-area: auto; }
  .exhibit--3 .exhibit-copy { padding: 22px 0 10px; }
}

.proto-picker {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483647;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 999px;
  background: rgba(10, 10, 10, 0.82);
  -webkit-backdrop-filter: blur(12px) saturate(1.4);
  backdrop-filter: blur(12px) saturate(1.4);
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.08) inset,
    0 8px 24px rgba(0, 0, 0, 0.24),
    0 2px 6px rgba(0, 0, 0, 0.12);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1;
  -webkit-font-smoothing: antialiased;
  user-select: none;
  -webkit-user-select: none;
}

.proto-picker-highlight {
  position: absolute;
  top: 4px;
  left: 0;
  height: 28px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
}

/* The slide is enabled only after first paint (data-ready), so load doesn't animate. */
.proto-picker[data-ready] .proto-picker-highlight {
  transition:
    transform 250ms cubic-bezier(0.23, 1, 0.32, 1),
    width 250ms cubic-bezier(0.23, 1, 0.32, 1);
}

@media (prefers-reduced-motion: reduce) {
  .proto-picker[data-ready] .proto-picker-highlight { transition: none; }
}

.proto-picker-item {
  position: relative; /* sits above the highlight */
  display: flex;
  align-items: center;
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(255, 255, 255, 0.55);
  font: inherit;
  cursor: pointer;
  transition:
    color 150ms ease-out,
    transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
}

@media (hover: hover) and (pointer: fine) {
  .proto-picker-item:hover {
    color: rgba(255, 255, 255, 0.85);
  }
}



.proto-picker-item:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.4);
  outline-offset: 2px;
}

.proto-picker-item[data-active] {
  color: #fff;
}

.proto-picker-divider {
  width: 1px;
  height: 16px;
  margin: 0 4px;
  background: rgba(255, 255, 255, 0.12);
}

.proto-picker-replay {
  padding: 0 10px;
  font-size: 14px;
}

.proto-picker[data-position="top"] {
  bottom: auto;
  top: 24px;
}

</style>
