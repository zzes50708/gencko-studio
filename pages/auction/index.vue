<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { useHead, useAsyncData, useSupabaseClient } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { formatAuctionSex } from '~/utils/incubation-sex'
import {
  auctionState,
  auctionCountdown,
  hasBuyNowPrice,
  summarizeAuctionBids,
  readAuctionBids,
  readAuctionCatalog,
  isAuctionListed
} from '~/utils/auction-presentation'

const store = useMainStore()
const supabase = useSupabaseClient()

// SSR：抓取進行中的競標（給 schema 用）
const { data: ssrAuctions } = await useAsyncData('auction-list-seo-v1', async () => {
  try {
    const data = await readAuctionCatalog(
      supabase,
      Date.now(),
      'id, morph, gender, start_price, buy_now_price, start_time, end_time, images, note, status'
    )
    // 過濾掉已結束的（schema 只放進行中以維持品質）
    const nowMs = Date.now()
    return data
      .filter((a) => auctionState(a, nowMs).status === 'active')
      .map((a) => ({
        id: a.id,
        morph: a.morph,
        gender: formatAuctionSex(a.gender),
        start_price: a.start_price,
        buy_now_price: a.buy_now_price,
        end_time: a.end_time,
        images: a.images || [],
        note: a.note || ''
      }))
  } catch (e) {
    console.error('[auction-list SSR] fetch failed:', e?.message)
    return []
  }
})

const auctionUrl = 'https://www.genckobreeding.com/auction'
const auctionImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
const auctionSeller = {
  '@type': 'Organization',
  name: 'Gencko Breeding Studio',
  alternateName: ['Gencko Studio'],
  url: 'https://www.genckobreeding.com',
  logo: 'https://cdn.jsdelivr.net/gh/zzes50708/gencko-assets@main/img/11.png',
  sameAs: [
    'https://www.instagram.com/gencko_breeding',
    'https://www.facebook.com/profile.php?id=61579393505049',
    'https://line.me/R/ti/p/@219abdzn'
  ]
}

const auctionItemListLd = computed(() => {
  const list = ssrAuctions.value || []
  if (!list.length) return null
  return {
    '@type': 'ItemList',
    '@id': `${auctionUrl}#list`,
    name: 'Gencko 進行中的守宮競標',
    numberOfItems: list.length,
    itemListElement: list.map((a, idx) => {
      const itemUrl = `https://www.genckobreeding.com/auction/${a.id}`
      return {
        '@type': 'ListItem',
        position: idx + 1,
        url: itemUrl,
        item: {
          '@type': 'WebPage',
          '@id': itemUrl,
          name: a.morph,
          url: itemUrl,
          image: a.images && a.images.length ? getCleanUrl(a.images[0]) : auctionImg,
          description: `${a.morph}${a.gender && a.gender !== '未定' ? '（' + a.gender + '）' : ''} 線上競標進行中`
        }
      }
    })
  }
})

const auctionBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/auction'], item: auctionUrl }
  ]
}

const auctionWebPageLd = computed(() => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  '@id': auctionUrl,
  url: auctionUrl,
  name: 'Gencko 線上守宮競標｜限時拍賣專區',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: auctionImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['.page-title', '.morph-name']
  },
  publisher: auctionSeller,
  about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
  ...(auctionItemListLd.value ? { mainEntity: auctionItemListLd.value } : {})
}))

useHead({
  titleTemplate: '%s',
  title: '線上守宮競標｜限時拍賣專區 | Gencko Breeding Studio',
  meta: [
    {
      name: 'description',
      content:
        'Gencko Studio 線上守宮競標專區：豹紋守宮與肥尾守宮限時競標，含起標價、直購價、即時出價與倒數計時。結標前3分鐘出價自動延長，避免最後一秒搶標。'
    },
    { name: 'keywords', content: '守宮競標, 豹紋守宮拍賣, 線上拍賣, 守宮出價, Gencko Studio 競標' },
    // Open Graph
    { property: 'og:title', content: '線上守宮競標｜限時拍賣專區 - Gencko Breeding Studio' },
    {
      property: 'og:description',
      content:
        '豹紋守宮與肥尾守宮限時拍賣，含起標價、直購價、即時出價與倒數計時。結標前3分鐘出價自動延長。'
    },
    { property: 'og:image', content: auctionImg },
    { property: 'og:image:alt', content: 'Gencko 線上守宮競標' },
    { property: 'og:url', content: auctionUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '線上守宮競標｜限時拍賣專區 - Gencko Breeding Studio' },
    {
      name: 'twitter:description',
      content:
        '豹紋守宮與肥尾守宮限時拍賣，含起標價、直購價、即時出價與倒數計時。結標前3分鐘出價自動延長。'
    },
    { name: 'twitter:image', content: auctionImg }
  ],
  link: [{ rel: 'canonical', href: auctionUrl }],
  script: computed(() => [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(auctionWebPageLd.value) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(auctionBreadcrumbLd) }
  ])
})

const loading = computed(() => store.auctionLoading)
const displayAuctions = computed(() =>
  (store.recentAuctionList || store.auctionList || [])
    .filter((a) => isAuctionListed(a, now.value))
    .sort((a, b) => {
      const aActive = auctionState(a, now.value).status === 'active'
      const bActive = auctionState(b, now.value).status === 'active'
      return (
        Number(bActive) - Number(aActive) ||
        (aActive
          ? Date.parse(a.end_time) - Date.parse(b.end_time)
          : Date.parse(b.end_time) - Date.parse(a.end_time))
      )
    })
)

const now = ref(store.auctionNow())
let timer = null
let refreshTimer = null
let summaryController = null
let disposed = false
let refreshing = false
let refreshPending = false
let auctionListChannel = null
const bidSummaries = ref({})
const summaryError = ref(false)
const summaryReady = ref(false)
const failedPhotos = ref(new Set())
const markPhotoFailed = (id) => {
  failedPhotos.value = new Set([...failedPhotos.value, id])
}
const loadSummary = async () => {
  if (disposed) return
  summaryController?.abort()
  const controller = new AbortController()
  summaryController = controller
  try {
    const rows = await readAuctionBids(
      supabase,
      displayAuctions.value.map((a) => a.id),
      'id, auction_id, amount',
      controller.signal
    )
    if (controller.signal.aborted) return
    bidSummaries.value = summarizeAuctionBids(rows)
    summaryReady.value = true
    summaryError.value = false
  } catch {
    if (!controller.signal.aborted) summaryError.value = true
  }
}
const refreshAuctions = async () => {
  if (disposed) return
  if (refreshing) {
    refreshPending = true
    return
  }
  refreshing = true
  try {
    do {
      refreshPending = false
      await store.loadAuctions()
      now.value = store.auctionNow()
      // 切頁後不再延續舊頁的摘要更新。
      if (!disposed) await loadSummary()
    } while (refreshPending && !disposed)
  } finally {
    refreshing = false
  }
}
const resumeRefresh = () => {
  if (!document.hidden) void refreshAuctions()
}
watch(
  () => displayAuctions.value.map((a) => a.id).join(','),
  () => {
    if (import.meta.client) void loadSummary()
  },
  { immediate: true }
)

onMounted(() => {
  void refreshAuctions()
  auctionListChannel = supabase
    .channel('auction-list-live')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'auction_bids' },
      resumeRefresh
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'auctions' }, resumeRefresh)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') resumeRefresh()
    })
  refreshTimer = setInterval(resumeRefresh, 15000)
  document.addEventListener('visibilitychange', resumeRefresh)
  window.addEventListener('online', resumeRefresh)
  timer = setInterval(() => {
    now.value = store.auctionNow()
  }, 1000)
})

onBeforeRouteLeave(() => {
  // 路由轉場尚未卸載元件時，也要立即停止舊頁的後續更新。
  disposed = true
  summaryController?.abort()
})

onUnmounted(() => {
  disposed = true
  if (timer) clearInterval(timer)
  clearInterval(refreshTimer)
  summaryController?.abort()
  document.removeEventListener('visibilitychange', resumeRefresh)
  window.removeEventListener('online', resumeRefresh)
  if (auctionListChannel) void supabase.removeChannel(auctionListChannel)
})

const getAuctionStatus = (item) => auctionState(item, now.value)

const isEndingSoon = (item) => {
  if (!item) return false
  if (getAuctionStatus(item).status !== 'active') return false
  const diff = new Date(item.end_time).getTime() - now.value
  return diff > 0 && diff <= 180000 // 3 分鐘內
}

const getCountdownText = (item) => auctionCountdown(item, now.value)

const formatPrice = (value, fallback) => {
  if (value === null || value === undefined || value === '') return fallback
  const amount = Number(value)
  if (!Number.isFinite(amount)) return fallback
  return `NT$ ${amount.toLocaleString('zh-TW')}`
}

const tabs = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '競標中' },
  { id: 'scheduled', label: '待開標' },
  { id: 'ended', label: '已結標' }
]
const phase = ref('all')
const lotsFor = (key) =>
  key === 'all'
    ? displayAuctions.value
    : displayAuctions.value.filter((item) => getAuctionStatus(item).status === key)
const visibleLots = computed(() => lotsFor(phase.value))
const alternatives = computed(() =>
  (store.inv || []).filter((i) => i.Status === 'ForSale' && i.ImageURL).slice(0, 4)
)
onMounted(() => {
  if (!displayAuctions.value.length) void store.ensureInventoryLoaded()
})
</script>

<template>
  <div class="site-document-page auction-page">
    <div class="auction-container">
      <header class="market-heading">
        <div>
          <p class="eyebrow">GENCKO　/　AUCTIONS</p>
          <h1>線上競標</h1>
        </div>
        <a href="#auction-guide" class="btn-app btn-app--secondary">競標須知 ↓</a>
      </header>
      <div v-if="displayAuctions.length" class="phases">
        <div
          class="ui-segments"
          role="group"
          aria-label="依場次狀態篩選"
          :style="{
            '--segments': tabs.length,
            '--selected': tabs.findIndex((t) => t.id === phase)
          }"
        >
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            :aria-pressed="phase === tab.id"
            @click="phase = tab.id"
          >
            {{ tab.label }}
            <span>{{ lotsFor(tab.id).length }}</span>
          </button>
        </div>
        <span class="rule">結標前 3 分鐘出價自動延長，結標場次保留 48 小時。</span>
      </div>

      <section class="auction-catalog-stage" aria-labelledby="auction-live-catalog-title">
        <h2 id="auction-live-catalog-title" class="sr-only">競標場次與結標結果</h2>
        <p v-if="store.auctionError" role="alert" class="auction-read-error">
          {{ store.auctionError }}
          <button class="btn-app btn-app--secondary" type="button" @click="refreshAuctions">
            重試
          </button>
        </p>
        <p v-if="summaryError && displayAuctions.length" role="status">
          出價摘要暫時無法更新。
          <button class="btn-app btn-app--secondary" type="button" @click="loadSummary">
            重試
          </button>
        </p>
        <div v-if="loading && displayAuctions.length === 0" class="auction-grid" aria-busy="true">
          <div v-for="n in 6" :key="n" class="auction-card auction-card--loading">
            <SkeletonCard :square="true" />
          </div>
        </div>

        <div v-else-if="visibleLots.length" class="auction-grid">
          <NuxtLink
            v-for="item in visibleLots"
            :key="item.id"
            no-prefetch
            :to="`/auction/${item.id}`"
            class="auction-card interactive-card ui-card"
            :aria-label="`查看 ${item.morph} 競標詳情`"
          >
            <div class="card-img-box">
              <div class="auction-photo-window">
                <span
                  v-if="failedPhotos.has(item.id) || !item.images?.length"
                  class="auction-photo-fallback"
                >
                  {{ failedPhotos.has(item.id) ? '照片載入失敗，進入詳情重試' : '尚無照片' }}
                </span>
                <img
                  v-else
                  @error="markPhotoFailed(item.id)"
                  :src="
                    item.images && item.images.length
                      ? getCleanUrl(item.images[0], 800)
                      : 'https://cdn.jsdelivr.net/gh/zzes50708/gencko-assets@main/img/placeholder.jpg'
                  "
                  :alt="item.morph"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <ClientOnly>
                <div
                  class="status-badge"
                  role="status"
                  :aria-label="`競標狀態：${getAuctionStatus(item).text}`"
                  :class="getAuctionStatus(item).class"
                >
                  {{ getAuctionStatus(item).text }}
                </div>
                <template #fallback>
                  <div class="status-badge badge-active" role="status">計算中</div>
                </template>
              </ClientOnly>
            </div>
            <div class="card-info">
              <div class="lot-title">
                <h3 class="morph-name">{{ item.morph }}</h3>
                <span class="gender-tag" v-if="item.gender && item.gender !== '未定'">
                  {{ formatAuctionSex(item.gender) }}
                </span>
              </div>
              <p class="morph-desc" v-if="item.note">
                {{ item.note.substring(0, 20) }}{{ item.note.length > 20 ? '...' : '' }}
              </p>
              <div class="lot-prices">
                <div class="price-col">
                  <span class="price-label">
                    {{ getAuctionStatus(item).status === 'ended' ? '結標最高價' : '起標價' }}
                  </span>
                  <strong class="price-val">
                    {{
                      getAuctionStatus(item).status === 'ended'
                        ? !summaryReady || summaryError
                          ? '結果待確認'
                          : bidSummaries[item.id]?.count
                            ? formatPrice(bidSummaries[item.id].highest, '—')
                            : '無人出價'
                        : formatPrice(item.start_price, '尚未設定')
                    }}
                  </strong>
                </div>
                <div
                  v-if="hasBuyNowPrice(item) && getAuctionStatus(item).status === 'active'"
                  class="price-divider"
                ></div>
                <div
                  v-if="hasBuyNowPrice(item) && getAuctionStatus(item).status === 'active'"
                  class="price-col"
                >
                  <span class="price-label">直購價</span>
                  <strong class="price-val">
                    {{ formatPrice(item.buy_now_price, '未提供直購') }}
                  </strong>
                </div>
              </div>

              <p
                v-if="summaryReady && !summaryError"
                :title="`${bidSummaries[item.id]?.count || 0} 次出價；最高 ${formatPrice(bidSummaries[item.id]?.highest, '—')}`"
                class="bid-summary"
              >
                {{ bidSummaries[item.id]?.count || 0 }} 次出價
                <span v-if="bidSummaries[item.id]?.count">
                  · 最高 {{ formatPrice(bidSummaries[item.id].highest, '—') }}
                </span>
              </p>
              <ClientOnly>
                <div
                  class="countdown"
                  :role="getAuctionStatus(item).status === 'ended' ? 'status' : 'timer'"
                  :aria-label="
                    getAuctionStatus(item).status === 'scheduled'
                      ? '距離開標時間'
                      : getAuctionStatus(item).status === 'active'
                        ? '競標剩餘時間'
                        : '場次保留期限'
                  "
                  :class="{ 'ending-soon': isEndingSoon(item) }"
                >
                  <span v-if="getAuctionStatus(item).status !== 'scheduled'">
                    {{
                      getAuctionStatus(item).status === 'ended'
                        ? '保留至'
                        : getAuctionStatus(item).status === 'active'
                          ? '剩餘'
                          : '狀態'
                    }}
                  </span>
                  <strong>
                    {{
                      getAuctionStatus(item).status === 'ended'
                        ? new Date(Date.parse(item.end_time) + 48 * 3600000).toLocaleString(
                            'zh-TW',
                            {
                              timeZone: 'Asia/Taipei',
                              month: '2-digit',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: false
                            }
                          )
                        : getCountdownText(item)
                    }}
                  </strong>
                </div>
                <template #fallback>
                  <div class="countdown" role="timer" aria-label="競標剩餘時間">
                    <span>剩餘</span>
                    <strong>時間計算中</strong>
                  </div>
                </template>
              </ClientOnly>
              <span class="lot-link">
                查看場次
                <span aria-hidden="true">↗</span>
              </span>
            </div>
          </NuxtLink>
        </div>

        <div v-else-if="displayAuctions.length" class="empty-state" role="status">
          <h3>目前沒有「{{ tabs.find((t) => t.id === phase)?.label }}」場次</h3>
          <button class="btn-app btn-app--secondary" type="button" @click="phase = 'all'">
            查看所有場次
          </button>
        </div>
        <div v-else-if="!store.auctionError" class="empty-state">
          <div>
            <p class="eyebrow">場次公告</p>
            <h3>目前沒有進行中的競標</h3>
            <p>你可以先瀏覽商城，或查看下方的競標須知。</p>
          </div>
          <NuxtLink no-prefetch to="/shop" class="btn-app btn-app--primary btn-app--md">
            瀏覽在售個體 ↗
          </NuxtLink>
        </div>
      </section>
      <section
        v-if="!loading && !store.auctionError && !displayAuctions.length && alternatives.length"
        class="showcase"
      >
        <div class="section-heading">
          <h2>商城在售個體</h2>
          <NuxtLink class="btn-app btn-app--ghost btn-app--sm" no-prefetch to="/shop/all">
            全部個體 ↗
          </NuxtLink>
        </div>
        <div class="store-grid">
          <NuxtLink
            v-for="item in alternatives"
            :key="item.ID"
            :to="'/product/' + item.ID"
            no-prefetch
            class="store-item ui-card"
          >
            <ArticleImage
              :src="getCleanUrl(item.ImageURL, 800)"
              :alt="item.Morph"
              sizes="(max-width:767px) 45vw,24vw"
            />
            <small>{{ item.ID }}</small>
            <h3>
              {{ item.Morph }}
              <span>↗</span>
            </h3>
          </NuxtLink>
        </div>
      </section>
      <section id="auction-guide" class="guide">
        <div class="section-heading">
          <h2>競標須知</h2>
          <NuxtLink class="btn-app btn-app--ghost btn-app--sm" no-prefetch to="/buying-guide">
            購買指南 ↗
          </NuxtLink>
        </div>
        <ol>
          <li>
            <strong>登入與確認</strong>
            <p>使用 LINE 登入，出價前先確認個體資料、運送方式與最低增額。</p>
          </li>
          <li>
            <strong>留意倒數</strong>
            <p>結標前 3 分鐘內有人出價，場次會自動延長。請以場次頁的最新倒數為準。</p>
          </li>
          <li>
            <strong>查看結標結果</strong>
            <p>結標場次保留 48 小時。請使用出價時的帳號登入，依場次指示聯繫工作室。</p>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>

<style scoped>
.auction-page {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  color: var(--txt);
  padding-block: clamp(18px, 2.2vw, 42px) 40px;
}
.market-heading,
.section-heading,
.phases,
.empty-state,
.lot-title,
.lot-prices,
.countdown,
.store-item h3,
.lot-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.eyebrow {
  font: 700 12px/1.5 var(--font-body-zh);
  letter-spacing: 0.14em;
  color: var(--pri);
  margin: 0 0 6px;
}
#main-content .market-heading h1 {
  margin: 0 !important;
}
.phases,
.empty-state {
  margin: 20px 0;
  flex-wrap: wrap;
}
.phases .ui-segments {
  font-size: 15px;
}
.ui-segments span,
.rule,
.store-item small,
.empty-state p:not(.eyebrow),
.guide p,
.bid-summary,
.morph-desc,
.price-label,
.gender-tag {
  font-size: 14px;
  color: var(--txt-muted);
}
.empty-state {
  background: var(--soft);
  border-radius: 22px;
  padding: clamp(22px, 3vw, 60px);
}
.empty-state h3,
.section-heading h2 {
  font: 700 clamp(23px, 2vw, 38px)/1.4 var(--font-heading-zh);
  margin: 0;
}
.empty-state p:last-child,
.guide p {
  margin: 8px 0 0;
  line-height: 1.7;
}
.auction-grid,
.store-grid,
.guide ol {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px 18px;
}
.auction-card,
.store-item {
  color: inherit;
  text-decoration: none;
  min-width: 0;
  overflow-wrap: anywhere;
}
.auction-card {
  display: flex;
  flex-direction: column;
}
.card-img-box {
  position: relative;
}
.auction-photo-window,
.store-item :deep(img) {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: contain;
  overflow: hidden;
  border-radius: 18px;
  background: var(--soft);
}
.auction-photo-window img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.auction-photo-fallback {
  display: grid;
  place-items: center;
  height: 100%;
  font-size: 14px;
}
.auction-card .status-badge {
  width: fit-content;
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 6px 12px;
  background: var(--card-bg-solid);
  color: var(--txt);
  border-radius: 40px;
  font-size: 14px;
  font-weight: 650;
}
.badge-active:before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 8px;
  background: var(--pri);
  border-radius: 50%;
  margin-right: 7px;
}
.card-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  padding: 16px;
  gap: 10px;
}
.morph-name,
.store-item h3 {
  font: 700 clamp(18px, 1.4vw, 26px)/1.4 var(--font-body-zh);
  margin: 0;
}
.gender-tag {
  flex: none;
  max-width: 45%;
}
.morph-desc,
.bid-summary {
  margin: 0;
}
.lot-prices {
  border-top: 1px solid var(--bd);
  margin-top: auto;
  justify-content: flex-start;
  gap: 18px;
  padding-top: 12px;
  flex-wrap: wrap;
}
.price-col {
  display: grid;
  gap: 3px;
}
.price-divider {
  height: 32px;
  width: 1px;
  background: var(--bd);
}
.price-val,
.countdown strong {
  font-size: clamp(17px, 1.4vw, 24px);
  font-variant-numeric: tabular-nums;
}
.countdown {
  background: var(--soft);
  padding: 12px;
  border-radius: 12px;
  font-size: 14px;
  flex-wrap: wrap;
}
.countdown strong {
  color: var(--pri);
}
.ending-soon {
  box-shadow: inset 0 0 0 1px var(--pri);
}
.lot-link {
  font-size: 14px;
  font-weight: 600;
}
.lot-link span,
.store-item h3 span {
  color: var(--pri);
  font-size: 20px;
}
.showcase,
.guide {
  margin-top: clamp(26px, 3vw, 54px);
  scroll-margin-top: 96px;
}
.section-heading {
  margin-bottom: 16px;
}
.store-item small {
  display: block;
  margin: 12px 0 4px;
}
.guide ol {
  padding: 0;
  list-style: none;
  margin: 0;
  grid-template-columns: repeat(3, 1fr);
  counter-reset: step;
}
.guide li {
  background: var(--soft);
  border-radius: 20px;
  padding: clamp(18px, 1.8vw, 36px);
  font-size: 18px;
}
.guide li:before {
  counter-increment: step;
  content: counter(step, decimal-leading-zero);
  color: var(--pri);
  font-size: 15px;
  font-weight: 700;
  margin-right: 12px;
}
@media (prefers-reduced-motion: no-preference) {
  .auction-photo-window img,
  .store-item :deep(img) {
    transition: scale var(--ui-settle) var(--ui-spring);
  }
  .card-info {
    animation: enter var(--motion-duration-ui) var(--motion-ease-out);
  }
  @keyframes enter {
    from {
      opacity: 0.45;
      translate: 0 5px;
    }
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .auction-card:hover img,
  .store-item:hover :deep(img) {
    scale: 1.035;
  }
}
@media (max-width: 1160px) {
  .auction-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .auction-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 767px) {
  .store-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 12px;
  }
  .guide ol,
  .auction-grid {
    grid-template-columns: 1fr;
    gap: 14px;
  }
  .phases .ui-segments {
    width: 100%;
    font-size: 13px;
  }
  .phases button {
    padding-inline: 1px;
  }
  .ui-segments span,
  .rule {
    font-size: 12px;
  }
  .store-item h3 {
    font-size: 16px;
  }
  .store-item h3 span {
    display: none;
  }
  .market-heading .btn-app {
    font-size: 14px;
  }
  .empty-state {
    gap: 18px;
  }
  .card-info {
    gap: 8px;
  }
  .lot-prices {
    justify-content: space-between;
  }
  .countdown strong {
    font-size: 20px;
  }
}
</style>
