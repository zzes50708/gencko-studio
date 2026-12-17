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
        <form action="/home" @submit.prevent="clearError({ redirect: '/home' })">
          <button type="submit" class="btn-app btn-app--primary btn-app--md btn-app--pill">
            回到首頁
          </button>
        </form>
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
.err-page {
  min-height: calc(100svh - 64px);
  padding: 0 clamp(18px, 5vw, 100px) 24px;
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
  min-height: 76px;
  border-bottom: 1px solid var(--bd);
}
header strong {
  letter-spacing: 0.16em;
  font-size: 21px;
  color: var(--pri);
}
.err-hero {
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  align-items: center;
  gap: 5vw;
  padding: clamp(44px, 6vw, 105px) 0;
}
.err-code {
  font:
    1000 clamp(110px, 20vw, 410px)/0.84 Arial,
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
  margin: 8px 0;
}
p {
  max-width: 28em;
  color: var(--txt-muted);
  margin: 14px 0 24px;
  line-height: 1.8;
}
nav {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}
.destination {
  text-decoration: none;
  display: grid;
  grid-template-columns: 30% 1fr auto;
  align-items: center;
  gap: 1.4vw;
  padding: 0 1.6vw 0 0;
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
  height: clamp(106px, 10vw, 195px);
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
  margin-top: 24px;
  border-top: 1px solid var(--bd);
  padding-top: 14px;
  justify-content: space-between;
}
@media (max-width: 940px) {
  nav {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .destination {
    grid-template-columns: 92px 1fr auto;
    gap: 18px;
    padding-right: 20px;
    border-radius: 14px;
  }
  img {
    height: 80px;
  }
}
@media (max-width: 680px) {
  header {
    min-height: 58px;
    font-size: 12px;
    justify-content: space-between;
  }
  .err-hero {
    grid-template-columns: 1fr;
    text-align: center;
    gap: 18px;
    padding: 26px 0;
  }
  .err-code {
    font-size: 35vw;
  }
  p {
    margin: 10px auto 16px;
    font-size: 14px;
    text-wrap: pretty;
  }
  footer {
    flex-wrap: wrap;
    gap: 0;
    margin-top: 18px;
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
