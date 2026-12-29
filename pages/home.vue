<script setup>
import { onBeforeRouteLeave } from 'vue-router'
import EditionSurface from '~/components/home/EditionSurface.vue'
// 原本首頁內容已搬到 /home（保留舊首頁供導覽使用）
import {
  useInterval,
  useMediaQuery,
  useSwipe,
  useDocumentVisibility,
  useElementVisibility,
  useFocusWithin
} from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useHead, useAsyncData } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl, getImageSrcset } from '~/utils/image'
import StudioCover from '~/components/home/StudioCover.vue'
import HomeBrandBridge from '~/components/home/HomeBrandBridge.vue'
import HomeToolShowcase from '~/components/home/HomeToolShowcase.vue'
import { auctionState } from '~/utils/auction-presentation'
import { recentArticles } from '~/utils/recent-articles'
import { getBreadcrumb, getBreadcrumbForPath, getWebPage, GECKO_TAXONS } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { seoDate } from '~/utils/seo-head'

const store = useMainStore()
// 與文章列表共用已公開摘要及載入狀態，SSR 即提供可閱讀、可點擊的文章。
const client = useSupabaseClient()
const [featured] = await Promise.all([
  useAsyncData(
    'home-featured',
    async (_, { signal }) => {
      if (store.inventoryLoaded) return []
      const { data, error } = await client
        .from('site_public_animals')
        .select('id,species,morph,image_url,created_at')
        .eq('is_hot', true)
        .eq('status', 'ForSale')
        .order('created_at', { ascending: false })
        .order('id')
        .limit(40)
        .abortSignal(signal)
      if (error) throw error
      return data.map((row) => ({
        ID: row.id,
        Species: row.species,
        Morph: row.morph,
        ImageURL: row.image_url
      }))
    },
    { lazy: true, timeout: 2500 }
  ),
  useAsyncData(
    'published-articles-ready',
    async () => {
      await store.loadArticles()
      return true
    },
    { lazy: true }
  )
])

useHead({
  title: 'GENCKO專業守宮選育工作室｜豹紋、肥尾守宮選購與新手飼養輔助',
  meta: [
    {
      name: 'description',
      content:
        'Gencko Studio 專注於豹紋守宮選育、提供基因計算機工具、全台特寵醫院地圖，以及豐富的飼養知識專欄。新手入門首選的爬蟲與守宮平台。'
    },
    {
      name: 'keywords',
      content: '守宮,豹紋守宮,肥尾守宮,守宮選育,守宮選購,守宮飼養,基因計算機,特寵醫院'
    },
    { property: 'og:title', content: '專業豹紋守宮選育工作室 | Gencko Studio' },
    { property: 'og:description', content: '提供專業守宮選育、基因計算工具與特寵醫療地圖。' },
    { property: 'og:url', content: 'https://www.genckobreeding.com/home' },
    {
      property: 'og:image',
      content:
        'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
    }
  ],
  link: [{ rel: 'canonical', href: 'https://www.genckobreeding.com/home' }]
})

// 透過 Pinia Store 取得資料
const loading = computed(() => store.loading)
const hotList = computed(() =>
  store.inventoryLoaded
    ? store.hotList.filter((item) => item.Status === 'ForSale')
    : featured.data.value || []
)
const articlesList = computed(() => recentArticles(store.articlesList))
const publishedArticles = computed(() => articlesList.value.filter((a) => a.Status === 'Published'))
useHead(() => ({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(getBreadcrumb(getBreadcrumbForPath('/home')))
    },
    {
      key: 'home-page-schema',
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(
        getWebPage({
          url: 'https://www.genckobreeding.com/home',
          name: 'Gencko 守宮選育與飼養知識首頁',
          about: GECKO_TAXONS,
          mainEntity: {
            '@type': 'ItemList',
            name: '最新文章',
            numberOfItems: Math.min(4, publishedArticles.value.length),
            itemListElement: publishedArticles.value.slice(0, 4).map((article, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              item: {
                '@type': 'BlogPosting',
                headline: article.Title,
                url: `https://www.genckobreeding.com/articles/${encodeURIComponent(article.ID)}`,
                datePublished: seoDate(article.PublishDate),
                description: article.Summary || undefined
              }
            }))
          }
        })
      )
    }
  ]
}))
const auctionList = computed(() => store.auctionList)
const auctionTick = useInterval(1000)

const hasActiveAuction = computed(() => {
  if (!auctionList.value || auctionList.value.length === 0) return false
  void auctionTick.value
  return auctionList.value.some((a) => auctionState(a, store.auctionNow()).status === 'active')
})

const fmtDate = (d) => {
  try {
    return new Date(d).toISOString().split('T')[0]
  } catch (e) {
    return ''
  }
}

// 每次只渲染當頁個體，庫存更新時回到有效頁碼。
const spread = ref(0)
const perPage = 5
const total = computed(() => Math.ceil(hotList.value.length / perPage))
watch(total, (n) => {
  spread.value = Math.max(0, Math.min(n - 1, spread.value))
})
const pageItems = (page) => hotList.value.slice(page * perPage, (page + 1) * perPage)
const specimens = computed(() => pageItems(spread.value))
const photoSizes = '(max-width: 767px) 46vw, 20vw'
const photoUrl = (item, index) => getCleanUrl(item.ImageURL, index === 0 ? 900 : 540)

const gallery = ref(null)
// 首次渲染與伺服器一致，掛載後再依裝置偏好切換播放控制。
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
function revealEntry(event) {
  const entry = event.target.closest('a, button')
  if (entry?.matches(':focus-visible')) {
    entry.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const turn = ref(1)
function flip(step) {
  if (total.value < 2) return
  turn.value = step
  spread.value = (spread.value + total.value + step) % total.value
}
const { isSwiping, lengthX, direction } = useSwipe(gallery, {
  threshold: 36,
  onSwipeEnd(event, side) {
    if (event.type === 'touchcancel') return
    if (side === 'left' || side === 'right') flip(side === 'left' ? 1 : -1)
  }
})
const drag = computed(() =>
  !reducedMotion.value &&
  isSwiping.value &&
  ['left', 'right'].includes(direction.value) &&
  total.value > 1
    ? Math.min(54, Math.max(-54, -lengthX.value * 0.32))
    : 0
)

// 只在相簿可見且無人操作時播放，每次換頁都重新計時。
const inView = useElementVisibility(gallery)
const visibility = useDocumentVisibility()
const { focused } = useFocusWithin(gallery)
const canHover = useMediaQuery('(min-width: 768px) and (hover: hover) and (pointer: fine)')
const hovering = ref(false)
const touching = ref(false)
const paused = ref(false)
const nuxtApp = useNuxtApp()

// 只在離開的這筆首頁紀錄保留位置，不把個體或文章資料寫進網址。
onBeforeRouteLeave((to, from) => {
  const entry = window.history.state
  if (entry?.current !== from.fullPath || from.hash) return
  const homeView = { y: window.scrollY, page: spread.value, paused: paused.value }
  try {
    window.history.replaceState({ ...entry, homeView }, '')
  } catch {
    // 瀏覽器限制歷史寫入時仍可正常換頁。
  }
})

onMounted(async () => {
  const entry = window.history.state
  const view = entry?.homeView
  if (nuxtApp.isHydrating || !entry?.forward || !Number.isFinite(view?.y)) return
  spread.value = Math.max(0, Math.min(total.value - 1, view.page))
  paused.value = view.paused
  await nextTick()
  if (window.history.state?.position === entry.position) {
    window.scrollTo({ top: view.y, behavior: 'instant' })
  }
})

const autoPlay = computed(
  () =>
    total.value > 1 &&
    !reducedMotion.value &&
    !paused.value &&
    inView.value &&
    visibility.value === 'visible' &&
    !focused.value &&
    !(canHover.value && hovering.value) &&
    !touching.value &&
    !isSwiping.value
)
// 只預取下一組，使用和商品卡相同的尺寸選擇，避免切換時重新下載。
const upcoming = computed(() =>
  autoPlay.value
    ? pageItems((spread.value + 1) % total.value)
        .map(photoUrl)
        .filter(Boolean)
    : []
)
watch([autoPlay, spread], ([active], _, cleanup) => {
  if (!active) return
  const timer = setTimeout(() => flip(1), 5000)
  cleanup(() => clearTimeout(timer))
})
watch(gallery, () => {
  hovering.value = false
  touching.value = false
})
</script>
<template>
  <EditionSurface class="studio-edition" @focusin="revealEntry">
    <StockUpdate />
    <StudioCover :has-active-auction="hasActiveAuction" />
    <section class="collection" aria-roledescription="輪播" aria-labelledby="hot-picks-title">
      <header class="chapter">
        <h2 id="hot-picks-title">熱門精選</h2>
        <div v-if="total > 1 && !store.dataError" class="pager">
          <button
            v-if="!mounted || !reducedMotion"
            type="button"
            class="btn-app btn-app--secondary btn-app--icon"
            :aria-pressed="paused"
            :aria-label="paused ? '繼續自動輪播' : '暫停自動輪播'"
            :title="paused ? '繼續自動輪播' : '暫停自動輪播'"
            @click="paused = !paused"
          >
            <svg viewBox="0 0 24 24" width="18" aria-hidden="true">
              <path v-if="paused" d="M7 4L19 12L7 20Z" />
              <path v-else d="M8 5V19M16 5V19" stroke-width="3" />
            </svg>
          </button>
          <button
            class="btn-app btn-app--secondary btn-app--icon"
            aria-label="上一組個體"
            @click="flip(-1)"
          >
            <svg viewBox="0 0 24 24" width="20" aria-hidden="true">
              <path d="M15 5L8 12L15 19" />
            </svg>
          </button>
          <span :aria-live="autoPlay ? 'off' : 'polite'" class="ui-number">
            {{ spread + 1 }} / {{ total }}
          </span>
          <button
            class="btn-app btn-app--secondary btn-app--icon"
            aria-label="下一組個體"
            @click="flip(1)"
          >
            <svg viewBox="0 0 24 24" width="20" aria-hidden="true">
              <path d="M9 5L16 12L9 19" />
            </svg>
          </button>
        </div>
        <NuxtLink no-prefetch to="/shop" class="btn-app btn-app--text">
          查看商店
          <span aria-hidden="true">↗</span>
        </NuxtLink>
      </header>
      <div
        v-if="!store.inventoryLoaded && !store.dataError && !hotList.length"
        role="status"
        class="exhibit"
        aria-label="正在載入精選個體"
      >
        <div v-for="n in perPage" :key="n" class="specimen placeholder" aria-hidden="true"></div>
      </div>
      <div v-else-if="store.dataError" role="alert" class="wait">
        熱門個體暫時無法載入。
        <button
          class="btn-app btn-app--secondary"
          :disabled="loading"
          @click="store.ensureInventoryLoaded()"
        >
          重新載入
        </button>
      </div>
      <div
        v-else-if="specimens.length"
        ref="gallery"
        @pointerenter="hovering = $event.pointerType === 'mouse'"
        @pointerleave="hovering = false"
        @touchstart.passive="touching = true"
        @touchend.passive="touching = false"
        @touchcancel.passive="touching = false"
        class="gallery"
        :style="{ '--direction': turn, '--drag': drag + 'px' }"
        :class="{ 'is-dragging': drag }"
      >
        <Transition name="leaf" @before-leave="(el) => el.setAttribute('inert', '')">
          <div :key="spread" class="exhibit" :class="'count-' + specimens.length">
            <NuxtLink
              v-for="(item, index) in specimens"
              :key="item.ID"
              :to="item.ID ? '/product/' + item.ID : '/shop'"
              no-prefetch
              class="specimen ui-card"
            >
              <ArticleImage
                class="plate"
                :fetchpriority="index === 0 ? 'high' : 'auto'"
                :src="photoUrl(item, index)"
                :sizes="photoSizes"
                :alt="item.Morph || item.Species || '守宮'"
                empty-text="尚未提供個體照片"
                loading="eager"
              />
              <div class="caption">
                <span>{{ item.Species }}　{{ item.ID }}</span>
                <h3>{{ item.Morph }}</h3>
              </div>
            </NuxtLink>
          </div>
        </Transition>
        <div hidden aria-hidden="true">
          <img
            v-for="url in upcoming"
            :key="url"
            :src="url"
            :srcset="getImageSrcset(url)"
            :sizes="photoSizes"
            fetchpriority="low"
            alt=""
          />
        </div>
      </div>
      <p v-else>暫無熱門精選商品</p>
    </section>
    <HomeBrandBridge />
    <HomeToolShowcase />
    <section class="journal" aria-labelledby="latest-articles-title">
      <header class="chapter">
        <h2 id="latest-articles-title">最新文章</h2>
        <NuxtLink
          no-prefetch
          to="/articles"
          class="btn-app btn-app--text"
          aria-label="閱讀更多文章"
        >
          查看全部文章 ↗
        </NuxtLink>
      </header>
      <div v-if="store.articlesLoading && !articlesList.length" role="status">正在載入文章</div>
      <div v-else-if="store.articlesError" role="alert">
        {{ store.articlesError }}
        <button
          type="button"
          class="btn-app btn-app--secondary"
          :disabled="store.articlesLoading"
          @click="store.loadArticles()"
        >
          重新載入文章
        </button>
      </div>
      <p v-else-if="!articlesList.length">目前沒有已發布的文章</p>
      <div v-else class="stories section-arrival">
        <NuxtLink
          no-prefetch
          v-for="(article, index) in articlesList.slice(0, 4)"
          :key="article.ID"
          :to="'/articles/' + article.ID"
          class="story ui-card"
        >
          <ArticleImage
            class="story-photo"
            :src="getCleanUrl(article.ImageURL, index ? 400 : 960)"
            :alt="article.Title"
            :sizes="index ? '160px' : '(max-width: 767px) 96vw, 48vw'"
          />
          <div>
            <div class="meta">
              <strong>{{ article.Category }}</strong>
              <time :datetime="seoDate(article.PublishDate)">
                {{ fmtDate(article.PublishDate) }}
              </time>
              <b v-if="article.Status === 'Draft'">草稿預覽</b>
            </div>
            <h3>{{ article.Title }}</h3>
            <p>{{ article.Summary }}</p>
          </div>
        </NuxtLink>
      </div>
    </section>
    <section class="handoff section-arrival" aria-label="品牌與購買">
      <div>
        <h2>從挑選到接回</h2>
        <p>確認交接方式與售後期限，接回後可用個體編號查詢紀錄。</p>
        <NuxtLink no-prefetch to="/buying-guide" class="btn-app btn-app--primary">
          查看購買流程
        </NuxtLink>
        <NuxtLink no-prefetch to="/" class="btn-app btn-app--text">品牌動畫 ↗</NuxtLink>
      </div>
      <NuxtLink no-prefetch class="certificate ui-card" to="/certificates">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <path d="M13 48V6h37v25M21 17h21M21 25h15M13 48h14M35 45l-3 14 9-5 8 5-3-14" />
          <circle cx="41" cy="37" r="10" />
          <path d="m37 37 3 3 5-6" />
        </svg>
        <div>
          <small>Gencko Studio</small>
          <h3>查詢個體證書</h3>
        </div>
        <span aria-hidden="true">↗</span>
      </NuxtLink>
    </section>
    <NuxtLink no-prefetch class="btn-app btn-app--text" to="/merch">
      工作室服務・設備配置預覽（規劃中） ↗
    </NuxtLink>
  </EditionSurface>
</template>
<style scoped>
#main-content .studio-edition.site-document-page {
  padding-block: 0 !important;
  --space: var(--site-section-space);
  color: var(--txt);
}
/* 只調整資訊首頁，保留共用封面與其他路由的原始版面。 */
.studio-edition :deep(:is(a, button)) {
  scroll-margin-block: 88px calc(var(--mobile-nav-height, 0px) + 12px);
}
.studio-edition :deep(.studio-cover) {
  padding-top: var(--site-page-top-space);
}
.studio-edition :deep(.studio-intro) {
  padding-block: var(--site-stack-gap);
}
.studio-edition :deep(.studio-intro p) {
  margin-bottom: var(--space);
}
.studio-edition :deep(.studio-links) {
  margin-top: var(--space);
  padding-block: var(--site-section-pad);
  row-gap: var(--site-stack-gap);
}
.studio-edition :deep(.fan .print:focus-visible) {
  z-index: 4;
  outline: 3px solid var(--pri);
  outline-offset: 3px;
}
.studio-edition :deep(.instruments) {
  gap: var(--site-grid-gap);
}
.studio-edition :deep(.instrument) {
  padding: var(--site-card-pad);
}
.studio-edition :deep(.workbench h2) {
  margin-bottom: var(--site-stack-gap);
}
.studio-edition :deep(.decision p) {
  margin-block: var(--site-stack-gap) var(--space);
}
.studio-edition :deep(.taxon) {
  padding: var(--site-card-pad);
}
@media (min-width: 1001px) {
  .studio-edition :deep(.fan) {
    width: 90%;
    justify-self: center;
  }
}
@media (max-width: 767px) {
  .studio-edition :deep(:is(a, button)) {
    scroll-margin-top: 12px;
  }
  #main-content .studio-edition :deep(.studio-intro h1) {
    margin-block: var(--site-stack-gap) !important;
  }
}
.studio-edition a:not(.btn-app) {
  text-decoration: none;
  color: inherit;
}
.studio-edition :focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 3px;
}
#main-content .studio-edition :is(.collection, .journal, .handoff) {
  margin-block: 0 !important;
  padding-block: var(--space) !important;
}
.chapter,
.pager,
.meta,
.certificate {
  display: flex;
  align-items: center;
  gap: 12px;
}
.chapter {
  margin-bottom: var(--site-stack-gap);
}
.chapter h2,
.handoff h2 {
  margin: 0 auto 0 0;
  font: 800 clamp(1.6rem, 2.6vw, 3.5rem)/1.25 var(--font-heading-zh);
}
.pager svg,
.certificate svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.pager button {
  min-width: 44px;
  min-height: 44px;
}
.pager span {
  white-space: nowrap;
  font-weight: 700;
}

.gallery {
  position: relative;
  touch-action: pan-y pinch-zoom;
  isolation: isolate;
}
.exhibit {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--site-grid-gap);
  translate: var(--drag) 0;
}
.specimen {
  overflow: hidden;
  min-width: 0;
  align-self: stretch;
}
.plate,
.story-photo {
  display: block;
  width: 100%;
  object-fit: cover;
}
.plate {
  aspect-ratio: 1;
  height: auto;
  object-position: center;
}
.caption {
  padding: var(--site-card-pad);
  overflow-wrap: anywhere;
}
.caption span {
  font-size: 0.8rem;
  color: var(--txt-muted);
}
.caption h3 {
  font: 700 clamp(1.03rem, 1.3vw, 1.7rem)/1.35 var(--font-body-zh);
  margin: 5px 0 0;
}
.leaf-leave-active {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  .gallery:not(.is-dragging) .exhibit {
    transition: translate var(--ui-settle) var(--ui-spring);
  }
  .gallery .exhibit.leaf-enter-active,
  .gallery .exhibit.leaf-leave-active {
    transition:
      transform var(--motion-duration-scene) var(--motion-ease-out),
      opacity var(--motion-duration-ui) var(--motion-ease-out);
  }
  .leaf-enter-from {
    opacity: 0;
    transform: translateX(calc(var(--direction) * 8%)) scale(0.982);
  }
  .leaf-leave-to {
    opacity: 0;
    transform: translateX(calc(var(--direction) * -8%)) scale(0.982);
  }
}
.placeholder {
  aspect-ratio: 4 / 5;
  background: color-mix(in srgb, var(--txt) 6%, transparent);
}
.wait {
  padding: 32px 0;
}
</style>
<style scoped>
.stories {
  display: grid;
  grid-template-columns: 1.08fr 1fr;
  gap: var(--site-grid-gap);
}
.story {
  display: grid;
  grid-template-columns: 26% 1fr;
  gap: var(--site-grid-gap);
  align-items: center;
  padding: var(--site-section-pad);
  min-width: 0;
}
.story:first-child {
  grid-row: span 3;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--site-stack-gap);
  padding: 0 0 var(--site-card-pad);
  overflow: hidden;
}
.story:first-child > div:last-child {
  padding-inline: var(--site-card-pad);
}
.story-photo {
  border-radius: 10px;
  aspect-ratio: 1.45;
  height: auto;
}
.story:first-child .story-photo {
  aspect-ratio: 2;
  flex: 1;
  min-height: 0;
  max-height: 31vw;
  border-radius: 0;
}
.meta {
  font-size: 0.83rem;
  flex-wrap: wrap;
  color: var(--txt-muted);
  gap: 5px 12px;
}
.meta strong {
  color: var(--lens-ink);
}
.story h3 {
  font: 700 clamp(1.1rem, 1.45vw, 2rem)/1.4 var(--font-heading-zh);
  margin: 6px 0;
  text-wrap: pretty;
}
.story:first-child h3 {
  font-size: clamp(1.4rem, 2.1vw, 2.8rem);
}
.story p,
.handoff p {
  margin: 0;
  color: var(--txt-muted);
  line-height: 1.65;
}
.story p {
  font-size: 0.94rem;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
<style scoped>
.handoff {
  margin-inline: calc(-1 * var(--site-content-gutter));
  padding-inline: var(--site-content-gutter);
  background: var(--lens-well);
  display: grid;
  grid-template-columns: 1fr 42%;
  gap: var(--site-grid-gap);
  align-items: center;
}
.handoff p {
  margin: 6px 0 10px;
}
.handoff .btn-app + .btn-app {
  margin-left: 12px;
}
.studio-edition .certificate:not(.btn-app) {
  background: var(--card-bg-solid);
  border-radius: 14px;
  overflow: hidden;
  gap: 20px;
  color: var(--txt);
  padding: var(--site-card-pad);
  border: 1px solid var(--bd);
  border-left: 8px solid var(--pri);
}
.certificate svg {
  width: clamp(46px, 5vw, 84px);
  color: var(--lens-ink);
}
.certificate h3 {
  font: 700 clamp(1.25rem, 1.9vw, 2.3rem)/1.4 var(--font-heading-zh);
  margin: 4px 0 0;
}
.certificate span {
  margin-left: auto;
  font-size: 1.8rem;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .story:hover h3 {
    color: var(--lens-ink);
  }
  @media (prefers-reduced-motion: no-preference) {
    .plate,
    .story-photo {
      transition: transform var(--ui-settle) var(--ui-spring);
    }
    .specimen:hover .plate,
    .story:hover .story-photo {
      transform: scale(1.04);
    }
  }
}
@media (max-width: 767px) {
  .chapter {
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: var(--site-stack-gap);
  }
  .chapter h2 {
    font-size: 1.35rem;
  }
  .chapter .btn-app--text {
    padding-inline: 4px;
    font-size: 0.86rem;
  }
  .pager {
    gap: 4px;
    font-size: 0.8rem;
  }
  .exhibit {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .exhibit .specimen:first-child:nth-last-child(odd),
  .exhibit.count-4 .specimen:is(:first-child, :last-child) {
    grid-column: span 2;
    display: grid;
    grid-template-columns: 48% 1fr;
    align-items: center;
  }
  .caption {
    padding: 8px;
  }
  .caption span {
    font-size: 0.75rem;
  }
  .caption h3 {
    font-size: 0.92rem;
  }
  .stories,
  .handoff {
    grid-template-columns: minmax(0, 1fr);
  }
  .story:first-child .story-photo {
    max-height: none;
    aspect-ratio: 1.8;
  }
  .story:first-child {
    margin-bottom: 0;
  }
  .story {
    padding: 9px;
    gap: 9px;
    grid-template-columns: 29% 1fr;
  }
  .story:not(:first-child) .story-photo {
    aspect-ratio: 1;
  }
  .story:not(:first-child) h3 {
    font-size: 1rem;
  }
  .story:not(:first-child) p {
    font-size: 0.84rem;
  }
  .meta {
    font-size: 0.75rem;
  }
}
@media (max-width: 389px) {
  .collection .chapter {
    display: grid;
    grid-template-columns: 1fr auto;
  }
  .collection .pager {
    grid-row: 2;
    grid-column: 1/-1;
    justify-self: stretch;
    justify-content: space-between;
    gap: 8px;
  }
}
</style>
