<script setup>
import { useCopyFeedback } from '~/composables/useCopyFeedback'
const beginCopy = useCopyFeedback()
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { serializeJsonLd } from '~/utils/structured-data'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { formatAnimalSex } from '~/utils/incubation-sex'
import { sanitizeCompareIds } from '~/utils/shop-catalog'
import { getAnimalInquiryLink } from '~/utils/animal-inquiry'
import { FEATURED_ANIMAL_PRICE_TEXT, isFeaturedAnimal } from '~/utils/featured-animal'
import { auctionState } from '~/utils/auction-presentation'

const store = useMainStore()
const route = useRoute()
const router = useRouter()
const track = useAnalytics()
const { catalogReturn, returnToCatalog } = useCatalogReturn()

// 清空比較並回選購（合併為方法，避免行內多語句被 prettier 拆掉分號而解析失敗）
const clearAndGoShop = () => {
  store.clearCompare()
  returnToCatalog()
}
onMounted(() => {
  store.restoreCompare()
  retryInventory()
})

const cmpUrl = 'https://www.genckobreeding.com/compare'
const cmpImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
const cmpPublisher = {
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

const cmpHowToLd = {
  '@type': 'HowTo',
  '@id': `${cmpUrl}#howto`,
  name: '如何使用 Gencko 個體比較工具',
  description: '3 步驟並排比較多隻在售守宮的基因、性別、價格與其他細節，幫助你快速做出選購決策。',
  image: cmpImg,
  step: [
    {
      '@type': 'HowToStep',
      position: 1,
      name: '在商城選擇個體',
      text: '到選購守宮頁面，點擊卡片下方的「加入比較」按鈕，最多可選擇 3 隻。'
    },
    {
      '@type': 'HowToStep',
      position: 2,
      name: '進入比較頁',
      text: '選擇完成後點擊浮動按鈕進入 /compare，系統會以並排表格列出所有屬性。'
    },
    {
      '@type': 'HowToStep',
      position: 3,
      name: '比對基因與價格',
      text: '頁面會自動標示「共有基因」與「獨有基因」，並列出性別、孵化日、狀態與價格，協助快速判讀差異。'
    }
  ]
}

const cmpBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    {
      '@type': 'ListItem',
      position: 2,
      name: SITE_NAV_LABELS['/shop'],
      item: 'https://www.genckobreeding.com/shop'
    },
    { '@type': 'ListItem', position: 3, name: '個體比較', item: cmpUrl }
  ]
}

const cmpWebPageLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': cmpUrl,
  url: cmpUrl,
  name: '守宮個體並排比較工具',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: cmpImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['.page-title']
  },
  publisher: cmpPublisher,
  mainEntity: {
    '@type': ['WebApplication', 'SoftwareApplication'],
    '@id': `${cmpUrl}#app`,
    name: 'Gencko 守宮個體比較工具',
    url: cmpUrl,
    applicationCategory: 'UtilityApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript',
    inLanguage: 'zh-TW',
    description: '並排比較多隻守宮個體的基因、性別、孵化日、狀態與價格，最多 3 隻同時對照。',
    featureList: [
      '最多 3 隻並排比較',
      '共有 / 獨有基因自動標示',
      '可分享比較結果 URL（含 ?ids= 參數）',
      '本地儲存比較清單'
    ]
  },
  hasPart: [cmpHowToLd]
}

useHead({
  title: '守宮個體並排比較｜基因 × 性別 × 價格 一次看',
  meta: [
    {
      name: 'description',
      content:
        'Gencko 線上個體比較工具：最多 3 隻守宮並排對照，自動標示共有與獨有基因、性別、孵化日、狀態與價格，幫助你快速判讀差異做出選購決策。'
    },
    { name: 'robots', content: 'noindex, follow' },
    { name: 'keywords', content: '守宮比較, 豹紋守宮比較, 基因比對, 守宮選購, 個體並排' },
    // Open Graph
    { property: 'og:title', content: '守宮個體並排比較｜基因 × 性別 × 價格 一次看' },
    {
      property: 'og:description',
      content: '最多 3 隻守宮並排對照，自動標示共有與獨有基因，幫助快速判讀差異。'
    },
    { property: 'og:image', content: cmpImg },
    { property: 'og:image:alt', content: '守宮個體比較工具 - Gencko Breeding Studio' },
    { property: 'og:url', content: cmpUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '守宮個體並排比較｜基因 × 性別 × 價格 一次看' },
    {
      name: 'twitter:description',
      content: '最多 3 隻守宮並排對照，自動標示共有與獨有基因，幫助快速判讀差異。'
    },
    { name: 'twitter:image', content: cmpImg }
  ],
  link: [{ rel: 'canonical', href: cmpUrl }],
  script: [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(cmpWebPageLd) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(cmpBreadcrumbLd) }
  ]
})

// 🌟 加入 (store.compareList || []) 保護
const ids = computed(() => {
  if (route.query.ids !== undefined) return sanitizeCompareIds(String(route.query.ids).split(','))
  return sanitizeCompareIds(store.compareList || [])
})

// 🌟 加入 (store.inv || []) 保護
const items = computed(() =>
  ids.value.map((id) => (store.inv || []).find((i) => i.ID === id)).filter(Boolean)
)

const missingIds = computed(() => ids.value.filter((id) => !items.value.some((i) => i.ID === id)))
const inventoryReady = ref(false)
const retryInventory = async () => {
  inventoryReady.value = false
  try {
    await store.refreshInventory()
    void store.loadAuctions()
  } finally {
    inventoryReady.value = true
  }
}
const failedPhotos = ref(new Set())
const failPhoto = (id) => {
  failedPhotos.value = new Set([...failedPhotos.value, id])
}
const retryPhoto = (id) => {
  const next = new Set(failedPhotos.value)
  next.delete(id)
  failedPhotos.value = next
}
const copyStatus = ref('')
const manualShareUrl = ref('')
const copyCompareLink = async () => {
  const url = new URL('/compare', window.location.origin)
  url.searchParams.set('ids', ids.value.join(','))
  manualShareUrl.value = ''
  const feedback = beginCopy()
  const selection = ids.value.join(',')
  copyStatus.value = ''
  try {
    await navigator.clipboard.writeText(url.href)
    if (!feedback.current() || selection !== ids.value.join(',')) return
    track('compare_share', { surface: 'compare' })
    feedback.success()
    copyStatus.value = '比較連結已複製'
  } catch {
    if (!feedback.current() || selection !== ids.value.join(',')) return
    manualShareUrl.value = url.href
    copyStatus.value = '請選取下方連結手動複製。'
  }
}
const geneDescription = (g) => {
  const owners = allGenes.value.find((gene) => gene.gene === g)?.owners || 0
  return items.value.length < 2 ? g : `${g}（${owners}/${items.value.length} 隻）`
}
const allGenes = computed(() => {
  const sets = items.value.map((i) => new Set(Array.isArray(i.Genes) ? i.Genes : []))
  const allSet = new Set(sets.flatMap((s) => [...s]))
  return [...allSet]
    .map((g) => ({
      gene: g,
      shared: sets.length > 1 && sets.every((s) => s.has(g)),
      owners: items.value.filter((_, idx) => sets[idx].has(g)).length
    }))
    .sort((a, b) => b.owners - a.owners)
})

const fmtSex = (i) => formatAnimalSex(i, { fallback: '-' })

const fmtStatus = (i) => {
  if (!i) return '-'
  if (i.Status === 'ForSale') return '上架中'
  if (i.Status === 'Auction') return hasActiveAuction(i.ID) ? '競標中' : '場次待確認'
  if (i.Status === 'Sold') return '已售出'
  return { Reserved: '已預訂', SelfKeep: '自留種群', Hidden: '未開放' }[i.Status] || '狀態待確認'
}

const fmtPrice = (i) => {
  if (!i) return '-'
  if (isFeaturedAnimal(i)) return FEATURED_ANIMAL_PRICE_TEXT
  if (i.Status === 'Sold')
    return i.ListingPrice == null || i.ListingPrice === '' ? '售價未登錄' : `NT$ ${i.ListingPrice}`
  if (store.isExhibitionMode) return store.exhibitionNote
  if (i.ListingPrice) return `NT$ ${i.ListingPrice}`
  return '-'
}
const onlyDifferences = ref(false)
const comparisonValue = (item, field) => {
  if (field === 'Genes') return [...new Set(item.Genes || [])].sort().join('\u001f')
  if (field === 'Sex') return fmtSex(item)
  if (field === 'Price') return fmtPrice(item)
  if (field === 'Status') return fmtStatus(item)
  return item[field] || '未登錄'
}
const rowDiffers = (field) =>
  new Set(items.value.map((item) => comparisonValue(item, field))).size > 1
const fields = {
  Species: '物種',
  Sex: '性別',
  Birthday: '出生日期',
  Genes: '基因',
  Status: '狀態',
  Price: '售價'
}
const differences = computed(() => Object.keys(fields).filter(rowDiffers))
const hasDifferences = computed(() => differences.value.length > 0)
const previews = computed(() =>
  (store.inv || []).filter((item) => item.Status === 'ForSale' && item.ImageURL).slice(0, 3)
)
watch(
  () => items.value.length,
  (count) => {
    if (count < 2) onlyDifferences.value = false
  }
)

// 🌟 加入 (store.auctionList || []) 保護
const hasActiveAuction = (id) =>
  (store.auctionList || []).some((a) => a.animal_id === id && auctionState(a).status === 'active')

const getAuctionLink = (id) => {
  const auction = (store.auctionList || []).find(
    (a) => a.animal_id === id && auctionState(a).status === 'active'
  )
  return auction ? `/auction/${auction.id}` : '/auction'
}

const comparisonTable = ref(null)
const emptyComparison = ref(null)
const missingComparison = ref(null)
const removeItem = async (id) => {
  const index = items.value.findIndex((item) => item.ID === id)
  const remaining = ids.value.filter((value) => value !== id)
  store.compareList = (store.compareList || []).filter((value) => value !== id)
  if (route.query.ids !== undefined)
    await router.replace({ query: { ...route.query, ids: remaining.join(',') } })
  await nextTick()
  const buttons = comparisonTable.value?.querySelectorAll('.remove-btn')
  const next =
    buttons?.[Math.min(Math.max(index, 0), buttons.length - 1)] ??
    missingComparison.value?.querySelector('button') ??
    emptyComparison.value?.querySelector('a')
  next?.focus()
}
</script>

<template>
  <div class="site-document-page compare-page" data-phase3-surface="compare">
    <header class="compare-header">
      <div class="compare-header__copy">
        <p class="compare-eyebrow">GENCKO　/　COMPARE</p>
        <h1 class="page-title">個體比較</h1>
      </div>
      <div v-if="ids.length > 0" class="compare-header__actions">
        <span class="compare-count">已選擇 {{ ids.length }} / 3 隻</span>
        <NuxtLink
          no-prefetch
          :to="catalogReturn"
          class="btn-app btn-app--ghost btn-app--sm back-btn"
          @click.capture="returnToCatalog"
        >
          返回商城
        </NuxtLink>
        <button
          v-if="ids.length > 0"
          type="button"
          class="btn-app btn-app--secondary btn-app--sm clear-all-btn"
          @click="clearAndGoShop()"
        >
          清空並重選
        </button>
      </div>
    </header>

    <p v-if="!inventoryReady && !items.length" role="status">載入比較資料中…</p>
    <p v-if="store.dataError" role="alert">
      資料載入失敗，請重試。
      <button class="btn-app btn-app--secondary" type="button" @click="retryInventory">
        重試資料
      </button>
    </p>
    <div
      v-if="inventoryReady && !store.dataError && missingIds.length"
      class="missing-items"
      ref="missingComparison"
      role="status"
    >
      <p>以下個體無法取得，可能已下架：</p>
      <div v-for="id in missingIds" :key="id">
        {{ id }}
        <button
          type="button"
          class="btn-app btn-app--ghost btn-app--sm"
          @click="removeItem(id)"
          :aria-label="`移除失效個體 ${id}`"
        >
          移除
        </button>
      </div>
      <button class="btn-app btn-app--secondary" type="button" @click="retryInventory">
        重新查詢
      </button>
    </div>
    <section
      v-if="inventoryReady && !store.dataError && ids.length === 0"
      class="empty-compare"
      ref="emptyComparison"
      aria-labelledby="empty-title"
    >
      <div>
        <h2 id="empty-title">尚未選擇任何個體</h2>
        <p>回到商城加入最多三隻個體，就能在這裡直接比較基因與價格。</p>
        <NuxtLink
          no-prefetch
          :to="catalogReturn"
          class="btn-app btn-app--primary btn-app--md"
          @click.capture="returnToCatalog"
        >
          前往選購 ↗
        </NuxtLink>
      </div>
      <div class="empty-photos" aria-hidden="true">
        <ArticleImage
          v-for="item in previews"
          :key="item.ID"
          :src="getCleanUrl(item.ImageURL, 400)"
          alt=""
          sizes="220px"
        />
      </div>
    </section>

    <template v-if="items.length">
      <div class="compare-toolbar">
        <div class="summary" v-if="items.length > 1">
          <strong>{{ differences.length }} / 6 項不同</strong>
          <div class="scale" aria-hidden="true">
            <i v-for="(label, key) in fields" :key="key" :class="{ lit: rowDiffers(key) }"></i>
          </div>
        </div>
        <button
          type="button"
          class="btn-app btn-app--ghost btn-app--sm compare-differences"
          :aria-pressed="onlyDifferences"
          :disabled="items.length < 2"
          @click="onlyDifferences = !onlyDifferences"
        >
          只看差異
        </button>
        <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="copyCompareLink">
          複製比較連結
        </button>
        <p v-if="copyStatus" role="status">{{ copyStatus }}</p>
        <input
          v-if="manualShareUrl"
          :value="manualShareUrl"
          readonly
          aria-label="手動複製比較連結"
          @focus="$event.target.select()"
        />
      </div>

      <p v-if="items.length === 1" class="compare-scroll-hint">加入第二隻，即可比較基因差異</p>
      <p v-if="onlyDifferences && !hasDifferences" class="compare-match-status" role="status">
        比較欄位皆相同。
      </p>
      <section
        ref="comparisonTable"
        class="compare-scroll"
        role="region"
        aria-label="個體比較表"
        tabindex="0"
      >
        <table
          class="compare-table"
          :style="{ '--columns': items.length }"
          :class="`cols-${items.length}`"
        >
          <caption class="sr-only">
            所選守宮個體的物種、性別、出生日期、基因、狀態與售價比較
          </caption>
          <thead>
            <tr>
              <th scope="col" class="row-label row-label--corner"><span>比較欄位</span></th>
              <th v-for="item in items" :key="item.ID" scope="col" class="item-heading">
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--xs remove-btn"
                  @click="removeItem(item.ID)"
                  :aria-label="`移除 ${item.Morph} 比較項目`"
                >
                  <span aria-hidden="true">✕</span>
                </button>
                <NuxtLink
                  no-prefetch
                  :to="`/product/${item.ID}`"
                  class="item-link"
                  :aria-label="`查看 ${item.Morph} 詳細資料`"
                >
                  <img
                    v-if="item.ImageURL && !failedPhotos.has(item.ID)"
                    @error="failPhoto(item.ID)"
                    :src="getCleanUrl(item.ImageURL, 900)"
                    :alt="item.Morph"
                    class="compare-img"
                    loading="lazy"
                    decoding="async"
                  />
                  <div v-else class="compare-img-placeholder">
                    {{ failedPhotos.has(item.ID) ? '照片載入失敗' : '無圖片' }}
                  </div>
                  <span class="item-morph">{{ item.Morph }}</span>
                  <span class="item-id">{{ item.ID }}　↗</span>
                </NuxtLink>
                <button
                  class="ui-press ui-compact"
                  v-if="failedPhotos.has(item.ID)"
                  type="button"
                  @click="retryPhoto(item.ID)"
                >
                  重試照片
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr class="column-key">
              <td v-for="item in items" :key="item.ID">{{ item.ID }}</td>
            </tr>
            <tr v-show="!onlyDifferences || rowDiffers('Status')">
              <th scope="row" class="row-label" :class="{ different: rowDiffers('Status') }">
                狀態
              </th>
              <td v-for="item in items" :key="item.ID">
                <span
                  class="status-badge"
                  :class="{
                    's-for-sale': item.Status === 'ForSale',
                    's-auction': item.Status === 'Auction' && hasActiveAuction(item.ID),
                    's-sold': item.Status === 'Sold'
                  }"
                >
                  {{ fmtStatus(item) }}
                </span>
              </td>
            </tr>
            <tr class="compare-price-row" v-show="!onlyDifferences || rowDiffers('Price')">
              <th scope="row" class="row-label" :class="{ different: rowDiffers('Price') }">
                售價
              </th>
              <td v-for="item in items" :key="item.ID" class="price-cell">
                {{ fmtPrice(item) }}
              </td>
            </tr>
            <tr v-show="!onlyDifferences || rowDiffers('Species')">
              <th scope="row" class="row-label" :class="{ different: rowDiffers('Species') }">
                物種
              </th>
              <td v-for="item in items" :key="item.ID">{{ item.Species || '未登錄' }}</td>
            </tr>
            <tr v-show="!onlyDifferences || rowDiffers('Sex')">
              <th scope="row" class="row-label" :class="{ different: rowDiffers('Sex') }">性別</th>
              <td v-for="item in items" :key="item.ID">{{ fmtSex(item) }}</td>
            </tr>
            <tr v-show="!onlyDifferences || rowDiffers('Birthday')">
              <th scope="row" class="row-label" :class="{ different: rowDiffers('Birthday') }">
                出生日期
              </th>
              <td v-for="item in items" :key="item.ID" class="numeric-cell">
                {{ item.Birthday || '未登錄' }}
              </td>
            </tr>
            <tr v-show="!onlyDifferences || rowDiffers('Genes')">
              <th scope="row" class="row-label" :class="{ different: rowDiffers('Genes') }">
                基因
              </th>
              <td v-for="item in items" :key="item.ID">
                <div class="gene-cell">
                  <span
                    v-for="g in Array.isArray(item.Genes) ? item.Genes : []"
                    :key="g"
                    class="gene-tag"
                    :class="{
                      shared: allGenes.find((gene) => gene.gene === g)?.shared,
                      unique:
                        items.length > 1 && allGenes.find((gene) => gene.gene === g)?.owners === 1
                    }"
                  >
                    {{ geneDescription(g) }}
                  </span>
                  <span v-if="!item.Genes || item.Genes.length === 0" class="empty-value">
                    未登錄
                  </span>
                </div>
              </td>
            </tr>
            <tr class="action-row">
              <th scope="row" class="row-label">下一步</th>
              <td v-for="item in items" :key="item.ID">
                <div class="action-stack">
                  <NuxtLink
                    no-prefetch
                    v-if="item.Status === 'ForSale'"
                    :href="
                      getAnimalInquiryLink(store.lineLink, item, {
                        hidePrice: store.isExhibitionMode
                      })
                    "
                    target="_blank"
                    class="btn-app btn-app--primary btn-app--sm btn-action"
                    rel="noopener noreferrer"
                  >
                    私訊購買
                  </NuxtLink>
                  <NuxtLink
                    no-prefetch
                    v-else-if="item.Status === 'Auction' && hasActiveAuction(item.ID)"
                    :to="getAuctionLink(item.ID)"
                    class="btn-app btn-app--primary btn-app--sm btn-action btn-auction"
                  >
                    前往競標
                  </NuxtLink>
                  <NuxtLink
                    no-prefetch
                    :to="`/product/${item.ID}`"
                    class="btn-app btn-app--secondary btn-app--sm btn-action btn-detail"
                  >
                    查看詳頁
                  </NuxtLink>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <div v-if="items.length > 1" class="gene-legend" aria-label="基因標記說明">
        <span>
          <i class="legend-dot shared" aria-hidden="true"></i>
          所有個體共有
        </span>
        <span>
          <i class="legend-dot unique" aria-hidden="true"></i>
          單一個體獨有
        </span>
      </div>
      <section
        class="genome"
        v-if="items.length > 1 && allGenes.length && (!onlyDifferences || rowDiffers('Genes'))"
      >
        <div class="genome-heading">
          <div>
            <p class="compare-eyebrow">GENE OVERLAP</p>
            <h2>基因分布</h2>
          </div>
          <p>依已登錄的基因標籤比對，橘點代表有此紀錄。</p>
        </div>
        <div class="matrix" role="table" aria-label="基因分布" :style="{ '--n': items.length }">
          <div class="matrix-row" role="row">
            <strong role="columnheader">基因名稱</strong>
            <strong role="columnheader" v-for="item in items" :key="item.ID">{{ item.ID }}</strong>
          </div>
          <div
            v-for="entry in allGenes.filter((e) => !onlyDifferences || !e.shared)"
            :key="entry.gene"
            class="matrix-row"
            role="row"
          >
            <span role="rowheader">{{ entry.gene }}</span>
            <span role="cell" v-for="item in items" :key="item.ID">
              <i :class="{ lit: item.Genes?.includes(entry.gene) }"></i>
              <span class="sr-only">
                {{ item.Genes?.includes(entry.gene) ? '有紀錄' : '未登錄' }}
              </span>
            </span>
          </div>
        </div>
      </section>
      <div class="compare-end">
        <span>想再看看其他個體？</span>
        <NuxtLink
          no-prefetch
          :to="catalogReturn"
          @click.capture="returnToCatalog"
          class="btn-app btn-app--secondary"
        >
          返回個體清單 ↗
        </NuxtLink>
      </div>
    </template>
  </div>
</template>

<style scoped>
.compare-page {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --accent: color-mix(in srgb, var(--pri) 10%, var(--bg-dark));
  color: var(--txt);
  padding-block: clamp(18px, 2vw, 40px) 36px;
  min-width: 0;
}
.compare-header,
.compare-header__actions,
.compare-toolbar,
.gene-legend,
.gene-legend span,
.summary,
.compare-end,
.genome-heading,
.action-stack,
.empty-compare {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.compare-header,
.compare-end,
.genome-heading,
.empty-compare {
  justify-content: space-between;
}
.compare-eyebrow {
  font: 700 12px/1.5 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.15em;
  margin: 0 0 6px;
}
#main-content .compare-header .page-title {
  margin: 0 !important;
  border: none;
  padding: 0;
}
.compare-count,
.genome-heading > p,
.compare-scroll-hint,
.empty-compare p {
  font-size: 14px;
  color: var(--txt-muted);
}
.compare-toolbar,
.empty-compare,
.compare-end,
.compare-match-status {
  padding: 8px 14px;
  background: var(--soft);
  border-radius: 20px;
  margin-block: 10px;
}
.compare-toolbar p {
  margin: 0;
}
.compare-toolbar input {
  max-width: 100%;
}
.compare-toolbar > .btn-app:last-of-type {
  margin-left: auto;
}
.summary {
  font-size: 16px;
}
.scale {
  display: flex;
  gap: 4px;
}
.scale i {
  width: 12px;
  height: 18px;
  border-radius: 4px;
  background: var(--bd);
}
.scale .lit,
.matrix .lit {
  background: var(--pri);
}
.gene-legend {
  font-size: 13px;
  color: var(--txt-muted);
}
.gene-legend span {
  gap: 6px;
}
.legend-dot,
.matrix i {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--bd);
}
.legend-dot.shared {
  background: var(--pri);
}
.legend-dot.unique {
  background: var(--txt-muted);
}
.column-key {
  display: none;
}
.gene-legend {
  margin-top: 10px;
}
.gene-tag,
.missing-items,
.matrix-row > * {
  max-width: 100%;
  overflow-wrap: anywhere;
}
#main-content .compare-page .compare-table tbody .compare-price-row > :is(th, td) {
  background: var(--accent);
  font-variant-numeric: tabular-nums;
}
#main-content .compare-page .compare-table tbody th.different {
  color: var(--pri);
}
.compare-differences[aria-pressed='true'] {
  color: var(--pri);
  box-shadow: inset 0 0 0 1px var(--pri);
}
#main-content .compare-page .compare-scroll {
  overflow-x: auto;
  border: 0;
  box-shadow: none;
  border-radius: 0;
  max-width: 100%;
  scrollbar-width: thin;
}
.compare-table {
  width: 100%;
  table-layout: fixed;
  border-spacing: 0;
  border-collapse: separate;
  text-align: left;
  font-size: 16px;
}
.row-label {
  width: clamp(108px, 10vw, 180px);
  text-align: left;
  font-size: 14px;
  color: var(--txt-muted);
  padding-left: 14px;
}
.row-label--corner {
  vertical-align: bottom;
  padding-bottom: 24px;
}
.different:before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--pri);
  margin-right: 7px;
  vertical-align: middle;
}
#main-content .compare-table .item-heading {
  position: relative;
  vertical-align: top;
  text-align: left;
  padding: 0 12px 8px;
  background: none;
}
.item-link {
  display: grid;
  gap: 6px;
  text-decoration: none;
  color: inherit;
  overflow-wrap: anywhere;
}
.compare-img,
.compare-img-placeholder {
  width: 100%;
  height: clamp(170px, 27vh, 340px);
  display: block;
  object-fit: contain;
  background: var(--soft);
  border-radius: 20px;
  margin-bottom: 0;
}
.compare-img-placeholder {
  display: grid;
  place-items: center;
  color: var(--txt-muted);
}
.item-morph {
  font: 700 clamp(18px, 1.35vw, 26px)/1.35 var(--font-heading-zh);
}
.item-id {
  font: 600 13px/1.5 var(--font-body-zh);
  letter-spacing: 0.07em;
  color: var(--txt-muted);
}
.item-heading .remove-btn {
  position: absolute;
  right: 22px;
  top: 10px;
  z-index: 1;
  background: var(--card-bg-solid);
  width: 44px;
  height: 44px;
  border-radius: 50%;
}
#main-content .compare-page .compare-table tbody :is(td, th) {
  border-top: 1px solid var(--bd);
  padding: 8px 12px;
  overflow-wrap: anywhere;
  text-align: left;
  background: var(--bg-dark);
  vertical-align: middle;
}
.gene-cell {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.gene-tag,
.status-badge {
  border-radius: 10px;
  padding: 6px 10px;
  font-size: 14px;
  background: var(--soft);
  display: inline-flex;
  align-items: center;
}
.gene-tag.shared {
  background: var(--accent);
  color: var(--pri);
}
.gene-tag.unique:before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--txt-muted);
  margin-right: 6px;
  flex: none;
}
.status-badge.s-sold,
.status-badge.s-auction {
  background: var(--txt);
  color: var(--bg-dark);
  box-shadow: none;
  border: none;
}
.status-badge {
  white-space: normal;
  overflow-wrap: anywhere;
  justify-content: center;
}
.s-for-sale {
  color: var(--ok-text);
}
.price-cell {
  font-size: clamp(18px, 1.55vw, 26px);
}
.action-stack {
  gap: 8px;
}
.action-stack .btn-app {
  flex: 1;
  min-height: 44px;
}
.genome {
  margin-top: 16px;
  border-top: 1px solid var(--bd);
  padding-top: 14px;
}
.genome-heading h2,
.empty-compare h2 {
  margin: 0;
  font: 700 clamp(24px, 2vw, 38px)/1.35 var(--font-heading-zh);
}
.matrix {
  margin-top: 16px;
  background: var(--soft);
  padding: 6px 20px;
  border-radius: 20px;
}
.matrix-row {
  display: grid;
  grid-template-columns: clamp(108px, 10vw, 180px) repeat(var(--n), minmax(0, 1fr));
  align-items: center;
  padding: 9px 0;
  gap: 6px;
  overflow-wrap: anywhere;
}
.matrix-row + .matrix-row {
  border-top: 1px solid var(--bd);
}
.matrix-row > :not(:first-child) {
  text-align: center;
}
.matrix-row strong {
  font-size: 14px;
}
.matrix i {
  width: 14px;
  height: 14px;
}
.compare-end {
  margin-bottom: 0;
}
.empty-compare {
  padding: clamp(16px, 3vw, 36px);
  gap: 24px;
}
.empty-photos {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  width: 50%;
}
.empty-photos :deep(img) {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 16px;
}
.compare-table.cols-1 .item-link {
  max-width: 360px;
}
.cols-1 .item-heading .remove-btn {
  left: min(315px, 80%);
}
.cols-1 .action-stack {
  max-width: 360px;
}
.cols-2 .item-link {
  max-width: 460px;
  margin-inline: auto;
}
.cols-2 .item-heading .remove-btn {
  right: max(22px, calc(50% - 220px));
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  #main-content .compare-page .compare-table tbody tr:hover > :is(td, th) {
    background: var(--soft);
  }
  .item-link:hover .item-morph {
    color: var(--pri);
  }
  @media (prefers-reduced-motion: no-preference) {
    .compare-img {
      transition: scale var(--ui-settle) var(--ui-spring);
    }
    .item-link:hover .compare-img {
      scale: 1.018;
    }
  }
}
</style>
<style scoped>
@media (max-width: 950px) {
  .compare-header__actions {
    gap: 8px;
  }
  .action-stack {
    flex-direction: column;
    align-items: stretch;
  }
  .empty-photos {
    width: 100%;
  }
}
@media (max-width: 767px) {
  .compare-header__actions {
    width: 100%;
    justify-content: space-between;
  }
  .compare-count {
    font-size: 13px;
  }
  .compare-toolbar {
    gap: 4px;
    padding-inline: 6px;
    justify-content: space-between;
  }
  .summary {
    font-size: 13px;
    flex-direction: column;
    gap: 3px;
  }
  .scale i {
    width: 9px;
    height: 5px;
  }
  .compare-toolbar > .btn-app:last-of-type {
    margin: 0;
  }
  .compare-toolbar .btn-app,
  .compare-header__actions .btn-app {
    padding-inline: 8px;
    min-height: 44px;
    font-size: 13px;
  }
  .compare-toolbar :is(input, p) {
    width: 100%;
  }
  #main-content .compare-page .compare-scroll {
    overflow: visible;
  }
  .compare-table,
  .compare-table thead,
  .compare-table tbody {
    display: block;
  }
  .compare-table {
    font-size: 14px;
  }
  .compare-table tr {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
  }
  .compare-table .row-label--corner,
  .item-id {
    display: none;
  }
  .compare-table .row-label {
    width: auto;
    grid-column: 1 / -1;
    font-size: 13px;
  }
  #main-content .compare-page .compare-table tbody th.row-label {
    padding: 5px 3px 0;
  }
  #main-content .compare-page .compare-table tbody tr > td {
    padding: 4px 3px 7px;
    border-top: 0;
    text-align: center;
    min-width: 0;
  }
  #main-content .compare-page .compare-table tbody td + td {
    border-left: 1px solid var(--bd);
  }
  #main-content .compare-page .compare-table .item-heading {
    padding: 0 3px 4px;
    text-align: center;
  }
  .compare-table .column-key {
    position: sticky;
    top: env(safe-area-inset-top, 0px);
    z-index: 3;
  }
  #main-content .compare-page .compare-table tbody .column-key td {
    font: 700 12px/1.5 var(--font-body-zh);
    background: var(--bg-dark);
    color: var(--txt);
    padding: 6px 1px;
    border-bottom: 2px solid var(--pri);
  }
  .compare-img,
  .compare-img-placeholder {
    border-radius: 10px;
    height: min(31vw, 178px);
  }
  .cols-1 .item-link {
    margin: auto;
  }
  .compare-table .item-heading .remove-btn {
    position: static;
    display: flex;
    margin: 0 auto;
    min-width: 44px;
  }
  .item-link {
    gap: 4px;
  }
  .item-morph {
    font-size: 15px;
  }
  .item-morph::after {
    content: ' ↗';
    color: var(--pri);
  }
  .gene-cell {
    justify-content: center;
  }
  .gene-tag,
  .status-badge {
    font-size: 13px;
    padding: 4px;
  }
  .gene-tag.unique:before {
    width: 4px;
    height: 4px;
    margin-right: 2px;
  }
  .price-cell {
    font-size: 15px;
  }
  .action-stack .btn-app {
    padding-inline: 2px;
    font-size: 13px;
    white-space: normal;
    min-width: 0;
  }
  .gene-legend {
    gap: 8px;
    flex-wrap: wrap;
  }
  .matrix {
    padding: 4px 10px;
  }
  .matrix-row {
    grid-template-columns: 80px repeat(var(--n), minmax(0, 1fr));
    font-size: 14px;
  }
  .matrix-row strong {
    font-size: 12px;
    letter-spacing: -0.03em;
  }
  .genome-heading {
    gap: 6px;
  }
  .genome-heading > p {
    margin: 0;
  }
  .compare-end {
    padding: 14px;
    font-size: 14px;
  }
  .empty-compare {
    padding: 18px;
  }
}
</style>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .matrix-row,
  .item-link {
    animation: appear var(--motion-duration-ui) var(--motion-ease-out);
  }
  @keyframes appear {
    from {
      opacity: 0.5;
      translate: 0 4px;
    }
  }
}
</style>
