<script setup>
import { useMainStore } from '~/stores/useMainStore'
import { computed, onMounted } from 'vue'
import { useHead, clearError } from '#imports'

const store = useMainStore()
onMounted(() => store.initTheme())

const props = defineProps({
  error: { type: Object, required: true }
})

const statusCode = computed(() => Number(props.error?.statusCode) || 500)
const is404 = computed(() => statusCode.value === 404)

const headline = computed(() => (is404.value ? '找不到此頁面' : '出了一點狀況'))
const subtitle = computed(() =>
  is404.value
    ? '這個網址可能已變更，或內容已下架。請確認網址，或從下方選擇想去的地方。'
    : '目前無法載入這個頁面。請稍後再試，或從下方選擇其他頁面。'
)

useHead({
  title: computed(() => `${statusCode.value} · ${headline.value}`),
  meta: [
    { name: 'robots', content: 'noindex' },
    { name: 'description', content: () => subtitle.value }
  ]
})

const destinations = [
  { title: '找在售個體', label: '商城', photo: 'home-gecko', path: '/shop' },
  { title: '閱讀飼養文章', label: '知識庫', photo: 'care/habitat-overview', path: '/articles' },
  { title: '玩基因計算機', label: '選育工具', photo: 'guide/leopard-gecko', path: '/calculator' }
]
</script>
<template>
  <main class="err-page" aria-labelledby="recovery-heading">
    <header>
      <strong>GENCKO</strong>
      <span>守宮數位育種工作室</span>
    </header>
    <section class="err-hero">
      <div class="err-code">{{ statusCode }}</div>
      <div>
        <h1 class="err-title" id="recovery-heading">{{ headline }}</h1>
        <p>{{ subtitle }}</p>
        <div class="err-actions">
          <a
            v-if="!is404"
            href=""
            class="btn-app btn-app--secondary btn-app--md btn-app--pill err-retry"
          >
            重新載入
          </a>
          <form action="/home" @submit.prevent="clearError({ redirect: '/home' })">
            <button type="submit" class="btn-app btn-app--primary btn-app--md btn-app--pill">
              回到首頁
            </button>
          </form>
        </div>
      </div>
    </section>
    <nav aria-label="其他目的地">
      <a
        v-for="item in destinations"
        :key="item.path"
        :href="item.path"
        class="ui-card ui-press destination"
        :aria-label="item.title"
        @click.exact.prevent="clearError({ redirect: item.path })"
      >
        <img :src="'/images/' + item.photo + '.webp'" alt="" />
        <span>
          <small>{{ item.label }}</small>
          {{ item.title }}
        </span>
        <svg
          viewBox="0 0 24 24"
          width="22"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path d="M5 19 19 5M5 5h14v14" />
        </svg>
      </a>
    </nav>
    <footer v-if="is404">
      <span>還是找不到想看的內容？</span>
      <a
        href="https://line.me/R/ti/p/@219abdzn"
        target="_blank"
        rel="noopener noreferrer"
        class="btn-app btn-app--text"
      >
        用 LINE 聯絡 Gencko ↗
      </a>
    </footer>
  </main>
</template>
<style scoped>
/* 復原頁沒有全站導覽，僅保留裝置安全區。 */
:global(body:has(.err-page)) {
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: 0;
}
.err-page {
  min-height: calc(100svh - env(safe-area-inset-top, 0px));
  box-sizing: border-box;
  overflow-wrap: anywhere;
  padding: 0 max(4vw, (100% - 1240px) / 2) 20px;
  color: var(--txt);
  background: var(--paper);
  --paper: #0d0c0b;
  --tile: #1d1b19;
}
:global(html.day-mode .err-page) {
  --paper: white;
  --tile: #f5f4f2;
}
header,
footer {
  display: flex;
  align-items: center;
  gap: 16px;
  color: var(--txt-muted);
  font-size: 14px;
}
header {
  min-height: 64px;
  border-bottom: 1px solid var(--bd);
}
header strong {
  letter-spacing: 0.16em;
  font-size: 21px;
  color: var(--pri);
}
.err-hero {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 6fr);
  align-items: center;
  gap: clamp(24px, 4vw, 60px);
  padding: clamp(24px, 3vw, 44px) 0;
}
.err-code {
  font:
    1000 clamp(100px, 16vw, 216px)/0.84 Arial,
    sans-serif;
  letter-spacing: -0.07em;
  text-align: center;
  padding-right: 0.07em;
  background: var(--pri) url('/images/guide/hero-gecko.webp') center 42% / cover;
  background-clip: text;
  color: transparent;
}
.err-title {
  font: 900 var(--site-page-title-size, clamp(1.5rem, 3vw, 2.3rem))/1.12 var(--font-heading-zh);
  margin: 0;
}
p {
  max-width: 32em;
  color: var(--txt-muted);
  margin: 10px 0 18px;
  line-height: 1.65;
  text-wrap: pretty;
}
.err-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.err-page :is(a, button) {
  scroll-margin-block: 10px;
}
nav {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}
.destination {
  text-decoration: none;
  display: grid;
  grid-template-columns: 30% minmax(0, 1fr) auto;
  align-items: center;
  gap: clamp(10px, 1vw, 16px);
  padding: 0 14px 0 0;
  border: 0;
  border-radius: 20px;
  overflow: hidden;
  background: var(--tile);
  color: inherit;
  text-align: left;
  font: 700 clamp(16px, 1.35vw, 22px)/1.45 var(--font-body-zh);
  cursor: pointer;
}
img {
  width: 100%;
  height: clamp(96px, 9vw, 136px);
  object-fit: cover;
}
small {
  display: block;
  font-size: 13px;
  color: var(--txt-muted);
  font-weight: 500;
  margin-bottom: 5px;
}
svg {
  color: var(--pri);
}
footer {
  margin-top: 18px;
  border-top: 1px solid var(--bd);
  padding-top: 10px;
  justify-content: space-between;
}
@media (max-width: 940px) {
  .destination {
    grid-template-columns: 1fr auto;
    gap: 10px;
    padding: 0 12px 12px;
    border-radius: 14px;
    font-size: 16px;
  }
  img {
    grid-column: 1 / -1;
    width: calc(100% + 24px);
    max-width: none;
    margin-inline: -12px;
    height: 96px;
  }
}
@media (max-width: 700px) {
  .err-page {
    padding: 0 16px calc(12px + env(safe-area-inset-bottom, 0px));
  }
  header {
    min-height: 48px;
    font-size: 12px;
    justify-content: space-between;
    gap: 6px;
  }
  header strong {
    font-size: 18px;
  }
  .err-hero {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px 14px;
    padding: 16px 0;
  }
  .err-hero > div:last-child {
    display: contents;
  }
  .err-code {
    font-size: clamp(50px, 15vw, 80px);
  }
  p,
  .err-actions {
    grid-column: 1 / -1;
  }
  p {
    margin: 0;
    font-size: 15px;
  }
  nav {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .destination {
    grid-template-columns: 26% minmax(0, 1fr) auto;
    gap: 12px;
    padding: 0 12px 0 0;
  }
  img {
    grid-column: auto;
    width: 100%;
    margin: 0;
    height: clamp(64px, 18vw, 88px);
  }
  small {
    margin-bottom: 1px;
  }
  footer {
    flex-wrap: wrap;
    gap: 0;
    margin-top: 12px;
    padding-top: 8px;
    font-size: 13px;
  }
}
@media (forced-colors: active) {
  .err-code {
    color: CanvasText;
  }
}
</style>
