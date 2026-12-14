<script setup>
import { getBreadcrumb, getBreadcrumbForPath, TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead, useAsyncData, useSupabaseClient, useState } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { GENES_DB } from '~/utils/genes-db'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { ORG_AT_ID } from '~/utils/site-constants'
import { catalogFallbackHtml } from '~/utils/catalog-fallback'
import { selectCatalogSnapshot } from '~/utils/catalog-availability'
import { readWithAnimalGallery } from '~/utils/animal-gallery.mjs'
import { publicAnimalPrice } from '~/utils/featured-animal'
import { SHOP_CATEGORY_LABELS } from '~/utils/shop-category-labels'
import CatalogSpecimenCard from '~/components/CatalogSpecimenCard.vue'
import {
  buildShopCategories,
  matchesShopCategory,
  isSharedShopCategory
} from '~/utils/shop-categories'
import { useIntersectionObserver, useMediaQuery } from '@vueuse/core'
import {
  createShopFilters,
  cloneShopFilters,
  filterShopItems,
  getPriceRangeError,
  getShopGeneCategories,
  retainSpeciesGenes
} from '~/utils/shop-catalog'
import { getWishlistInquiryLink } from '~/utils/animal-inquiry'

const store = useMainStore()
const track = useAnalytics()
const publishedRead = useShopCollections()
const route = useRoute()
const router = useRouter()
const supabase = useSupabaseClient()

// SSR：抓取在售個體（給 schema 用，UI 仍使用 store.inv）
const { data: ssrForSale, error: ssrCatalogError } = await useAsyncData(
  'shop-forsale-seo-v1',
  async () => {
    try {
      const { data, error } = import.meta.server
        ? { data: await $fetch('/api/public-page-data/catalog', { retry: 0 }), error: null }
        : await readWithAnimalGallery(
            (fields) => supabase.from('site_public_animals').select(fields).eq('status', 'ForSale'),
            'id, species, morph, genes, gender_type, gender_value, listing_price, image_url, status, tags'
          )
      if (error) throw error
      if (!Array.isArray(data)) throw new Error('Invalid public catalog response')
      return data.map((a) => ({
        ID: a.id,
        Species: a.species,
        Morph: a.morph,
        Genes: Array.isArray(a.genes) ? a.genes : [],
        GenderType: a.gender_type,
        GenderValue: a.gender_value,
        ListingPrice: publicAnimalPrice(a),
        Tags: a.tags,
        ImageURL: a.image_url,
        Images: a.images,
        Status: a.status
      }))
    } catch (e) {
      console.error('[shop SSR] fetch failed:', e?.message)
      throw new Error('商品目錄暫時無法載入')
    }
  }
)
const published = await publishedRead

const hasCatalogSpecies = (value) => typeof value === 'string' && Object.hasOwn(GENES_DB, value)
const sp = ref(hasCatalogSpecies(route.query.sp) ? route.query.sp : '豹紋守宮')
const catalogGroup = ref(typeof route.query.group === 'string' ? route.query.group : '')
const sharedCategory = computed(() => isSharedShopCategory(catalogGroup.value))
const catalogSpecies = computed(() => (sharedCategory.value ? ['豹紋守宮', '肥尾守宮'] : sp.value))
const catalogGeneCategories = computed(() => getShopGeneCategories(catalogSpecies.value, GENES_DB))
const catalogSpeciesLabel = computed(() => (sharedCategory.value ? '豹紋守宮・肥尾守宮' : sp.value))
const catalogFallback = computed(() =>
  catalogFallbackHtml(
    (ssrForSale.value || []).filter((item) =>
      matchesShopCategory(item, sp.value, catalogGroup.value, published.document.value.groups)
    ),
    catalogSpecies.value,
    !ssrCatalogError.value
  )
)
const categoryMenu = computed(() =>
  buildShopCategories(
    store.inv || [],
    sp.value,
    published.document.value.groups,
    published.document.value.covers
  )
)
const activeCategory = computed(() => categoryMenu.value.find((c) => c.id === catalogGroup.value))
const kw = ref('')
const fil = ref(createShopFilters())
const desktopFiltersExpanded = useState('shop-filter-expanded-v2', () => false)
const sortOrder = ref('price_desc')
const failedSelectionPhotos = ref(new Set())
const showOnlyFav = useState('shop-only-favorites', () => false)
const showOnlyHistory = useState('shop-only-history', () => false)

const shopUrl = 'https://www.genckobreeding.com/shop/all'
const shopImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
const itemListSchema = computed(() => {
  // SSR 優先用 supabase 直撈結果，CSR/水合後 store.inv 可能更完整
  const inCategory = (item) =>
    (Array.isArray(catalogSpecies.value)
      ? catalogSpecies.value.includes(item.Species)
      : item.Species === sp.value) &&
    matchesShopCategory(item, sp.value, catalogGroup.value, published.document.value.groups)
  const ssrList = (ssrForSale.value || []).filter(inCategory)
  const csrList = (store.inv || []).filter((i) => i.Status === 'ForSale' && inCategory(i))
  // A successful current empty catalog must not revive an older SSR list.
  const forSaleItems = selectCatalogSnapshot(
    ssrList,
    Boolean(ssrCatalogError.value),
    csrList,
    store.inventoryLoaded,
    Boolean(store.dataError)
  )
  if (!forSaleItems?.length) return null
  return {
    '@type': 'ItemList',
    '@id': `${shopUrl}#list`,
    name: `${catalogSpeciesLabel.value} 在售個體列表`,
    description: `Gencko Breeding Studio 目前在售的 ${catalogSpeciesLabel.value} 個體（${forSaleItems.length} 隻）`,
    url: shopUrl,
    numberOfItems: forSaleItems.length,
    // The collection indexes product URLs; full Product metadata belongs to each detail page.
    itemListElement: forSaleItems.map((item, idx) => {
      const productUrl = `https://www.genckobreeding.com/product/${encodeURIComponent(item.ID)}`
      return {
        '@type': 'ListItem',
        position: idx + 1,
        name: item.Morph,
        url: productUrl,
        item: { '@id': `${productUrl}#product` }
      }
    })
  }
})

const shopBreadcrumbLd = getBreadcrumb(getBreadcrumbForPath('/shop/all'))

const shopWebPageLd = computed(() => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  '@id': shopUrl,
  url: shopUrl,
  name: `Gencko 守宮選購｜${catalogSpeciesLabel.value} 在售個體`,
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: shopImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['.shop-intro__title']
  },
  publisher: { '@id': ORG_AT_ID },
  about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
  ...(itemListSchema.value ? { mainEntity: itemListSchema.value } : {})
}))

useHead({
  titleTemplate: '%s',
  title: '線上選購守宮｜豹紋與肥尾守宮 | Gencko Breeding Studio',
  meta: [
    {
      name: 'description',
      content:
        'Gencko Studio 線上選購，提供優質豹紋守宮與肥尾守宮，可依基因品系、性別、價格篩選。每隻個體均有健康保證，支援私訊購買。'
    },
    {
      name: 'keywords',
      content: '豹紋守宮購買, 肥尾守宮購買, 守宮購買, 守宮價格, 守宮品系, Gencko Studio'
    },
    // Open Graph
    { property: 'og:title', content: '線上選購守宮｜豹紋與肥尾守宮 | Gencko Breeding Studio' },
    {
      property: 'og:description',
      content: '線上選購豹紋守宮與肥尾守宮，可依基因品系、性別、價格篩選，每隻個體均有健康保證。'
    },
    { property: 'og:image', content: shopImg },
    { property: 'og:image:alt', content: 'Gencko 守宮線上選購 豹紋守宮與肥尾守宮在售個體' },
    { property: 'og:url', content: shopUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '線上選購守宮｜豹紋與肥尾守宮 | Gencko Breeding Studio' },
    {
      name: 'twitter:description',
      content: '線上選購豹紋守宮與肥尾守宮，可依基因品系、性別、價格篩選，每隻個體均有健康保證。'
    },
    { name: 'twitter:image', content: shopImg }
  ],
  link: [{ rel: 'canonical', href: shopUrl }],
  script: computed(() => [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(shopWebPageLd.value) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(shopBreadcrumbLd) }
  ])
})

// Keep the SSR category menu collapsed on mobile before hydration.
const mobile = useMediaQuery('(max-width: 767px)', { ssrWidth: 390 })
const filterModal = useHistoryModal('shop-filters', () => mobile.value)
const showMobileFilter = filterModal.isOpen
const filterDialog = filterModal.dialog
const selectionModal = useHistoryModal('shop-selection')
const selectionDialog = selectionModal.dialog
const editingFilters = ref(cloneShopFilters(fil.value))
const hydrated = ref(false)
const priceError = computed(() => getPriceRangeError(editingFilters.value))
const wishlistLink = computed(() =>
  getWishlistInquiryLink(store.lineLink, store.wishlist || [], {
    items: store.inv,
    hidePrice: store.isExhibitionMode
  })
)
const compareItems = computed(() =>
  (store.compareList || []).map((id) => store.inv.find((item) => item.ID === id)).filter(Boolean)
)
const availableSpecies = computed(() => [
  ...new Set(store.inv.map((item) => item.Species).filter(Boolean))
])
const catalogOptions = (filters) => ({
  species: catalogSpecies.value,
  filters,
  keyword: kw.value,
  sort: sortOrder.value,
  favorites: store.wishlist || [],
  history: store.history || [],
  onlyFavorites: showOnlyFav.value,
  onlyHistory: showOnlyHistory.value,
  auctions: store.auctionList || []
})
const allMatches = computed(() =>
  filterShopItems(store.inv || [], catalogOptions(fil.value)).filter((item) =>
    matchesShopCategory(item, sp.value, catalogGroup.value, published.document.value.groups)
  )
)
useEmptySearchAnalytics(
  () =>
    hydrated.value &&
    store.inventoryLoaded &&
    !store.loading &&
    !store.dataError &&
    !!kw.value &&
    allMatches.value.length === 0,
  'shop'
)
const morphOptions = computed(() => {
  const counts = new Map()
  // 清單依目前物種與上架狀態產生，不受已選品系或其他條件縮限。
  for (const item of filterShopItems(store.inv || [], {
    species: catalogSpecies.value,
    filters: { ...createShopFilters(), stock: fil.value.stock, sold: fil.value.sold }
  })) {
    if (item.Morph) counts.set(item.Morph, (counts.get(item.Morph) || 0) + 1)
  }
  if (fil.value.morph && !counts.has(fil.value.morph)) counts.set(fil.value.morph, 0)
  return [...counts].sort(([a], [b]) => a.localeCompare(b, 'zh-Hant'))
})
const selectMorph = (morph) => {
  kw.value = ''
  fil.value = { ...fil.value, morph }
  editingFilters.value = cloneShopFilters(fil.value)
  store.displayLimit = 20
}
let restoringQuery = false
watch(
  catalogGroup,
  (group, previous) => {
    if (restoringQuery) return
    store.displayLimit = 20
    if (isSharedShopCategory(group) !== isSharedShopCategory(previous)) {
      fil.value = { ...fil.value, morph: '', genes: [] }
      editingFilters.value = cloneShopFilters(fil.value)
    }
  },
  { flush: 'sync' }
)
const shopList = computed(() => allMatches.value.slice(0, store.displayLimit))
const loadMoreTrigger = ref(null)
const showMoreItems = () => {
  if (store.displayLimit >= allMatches.value.length) return
  store.displayLimit = Math.min(store.displayLimit + 20, allMatches.value.length)
}
// 以商品清單尾端預載，避免把頁尾高度算進觸發距離；離開頁面時自動清理觀察器。
useIntersectionObserver(
  loadMoreTrigger,
  ([entry]) => {
    if (entry?.isIntersecting) showMoreItems()
  },
  { rootMargin: '0px 0px 800px 0px' }
)
const draftCount = computed(() =>
  priceError.value
    ? 0
    : filterShopItems(store.inv || [], catalogOptions(editingFilters.value)).filter((item) =>
        matchesShopCategory(item, sp.value, catalogGroup.value, published.document.value.groups)
      ).length
)
const selectedConditions = computed(() => {
  const filters = fil.value,
    conditions = []
  const add = (key, label, value = null) => conditions.push({ key, label, value })
  if (!filters.stock) add('stock', '不含上架中')
  if (filters.sold) add('sold', '包含已售出')
  if (filters.morph) add('morph', `品系：${filters.morph}`)
  if (kw.value) add('keyword', `關鍵字：${kw.value}`)
  if (filters.minP !== '') add('minP', `最低 $${filters.minP}`)
  if (filters.maxP !== '') add('maxP', `最高 $${filters.maxP}`)
  if (!filters.sexM) add('sexM', '不含已確認公')
  if (!filters.sexF) add('sexF', '不含已確認母')
  if (!filters.sexU) add('sexU', '不含未確認性別')
  if (filters.beginner) add('beginner', '新手推薦')
  filters.years.forEach((year) => add('years', `${year} 年`, year))
  filters.genes.forEach((gene) => add('genes', gene, gene))
  return conditions
})
const activeFilterCount = computed(() => selectedConditions.value.length)
const removeCondition = (condition) => {
  if (condition.key === 'keyword') {
    kw.value = ''
    store.displayLimit = 20
    return
  }
  const next = cloneShopFilters(fil.value)
  if (condition.value !== null)
    next[condition.key] = next[condition.key].filter((value) => value !== condition.value)
  else next[condition.key] = createShopFilters()[condition.key]
  fil.value = next
  editingFilters.value = cloneShopFilters(next)
  store.displayLimit = 20
}
const updateFilters = (next) => {
  editingFilters.value = next
  if (!showMobileFilter.value && !getPriceRangeError(next)) {
    fil.value = cloneShopFilters(next)
    store.displayLimit = 20
  }
}
const closeMobileFilter = () => filterModal.close()
const openMobileFilter = () => {
  editingFilters.value = cloneShopFilters(fil.value)
  filterModal.open()
}
watch(showMobileFilter, (open) => {
  if (open) editingFilters.value = cloneShopFilters(fil.value)
})
const applyMobileFilters = async () => {
  if (priceError.value) return
  const committed = cloneShopFilters(editingFilters.value)
  await closeMobileFilter()
  fil.value = committed
  store.displayLimit = 20
}
const clearDraft = () => {
  editingFilters.value = createShopFilters()
  filterResetVersion.value += 1
}
const filterResetVersion = ref(0)
const resetFilters = async () => {
  if (showMobileFilter.value) await closeMobileFilter()
  fil.value = createShopFilters()
  editingFilters.value = cloneShopFilters(fil.value)
  kw.value = ''
  filterResetVersion.value += 1
  sortOrder.value = 'price_desc'
  showOnlyFav.value = false
  showOnlyHistory.value = false
  store.displayLimit = 20
}
const selectSpecies = (species) => {
  sp.value = species
  catalogGroup.value = ''
  fil.value = { ...retainSpeciesGenes(fil.value, GENES_DB[species]), morph: '' }
  kw.value = ''
  editingFilters.value = cloneShopFilters(fil.value)
  store.displayLimit = 20
}
watch(availableSpecies, (list) => {
  if (
    !hasCatalogSpecies(route.query.sp) &&
    !sharedCategory.value &&
    list.length &&
    !list.includes(sp.value)
  )
    selectSpecies(list[0])
})
watch(mobile, async (enabled) => {
  if (!enabled && showMobileFilter.value) await closeMobileFilter()
  if (!enabled && selectionModal.isOpen.value) await selectionModal.close()
})
const restoreQuery = (q) => {
  restoringQuery = true
  catalogGroup.value = typeof q.group === 'string' ? q.group : ''
  sp.value = hasCatalogSpecies(q.sp) ? q.sp : '豹紋守宮'
  kw.value = typeof q.kw === 'string' ? q.kw : ''
  const filters = createShopFilters()
  for (const key of ['stock', 'sold', 'sexM', 'sexF', 'sexU', 'beginner'])
    if (q[key] !== undefined) filters[key] = q[key] === 'true'
  for (const key of ['minP', 'maxP', 'morph']) if (typeof q[key] === 'string') filters[key] = q[key]
  for (const key of ['years', 'genes'])
    if (q[key])
      filters[key] = Array.isArray(q[key]) ? q[key].filter(Boolean) : String(q[key]).split(',')
  editingFilters.value = retainSpeciesGenes(filters, catalogGeneCategories.value)
  if (!priceError.value) fil.value = cloneShopFilters(editingFilters.value)
  else {
    fil.value = { ...editingFilters.value, minP: '', maxP: '' }
    desktopFiltersExpanded.value = true
  }
  sortOrder.value = q.sort === 'price_asc' ? 'price_asc' : 'price_desc'
  restoringQuery = false
}
onMounted(() => {
  store.ensureInventoryLoaded()
  restoreQuery(route.query)
  hydrated.value = true
})
// Vue reuses this page for query-only navigation; back/forward must restore the controls too.
watch(
  () => route.query,
  (query) => {
    if (hydrated.value && route.path === '/shop/all') restoreQuery(query)
  }
)
watch(
  [sp, kw, fil, sortOrder, catalogGroup],
  () => {
    if (!hydrated.value) return
    const query = {}
    if (catalogGroup.value && catalogGroup.value !== 'all') query.group = catalogGroup.value
    if (sp.value !== '豹紋守宮' || hasCatalogSpecies(route.query.sp)) query.sp = sp.value
    if (kw.value) query.kw = kw.value
    const defaults = createShopFilters()
    for (const key of ['stock', 'sold', 'sexM', 'sexF', 'sexU', 'beginner'])
      if (fil.value[key] !== defaults[key]) query[key] = String(fil.value[key])
    for (const key of ['minP', 'maxP', 'morph'])
      if (fil.value[key] !== '') query[key] = String(fil.value[key])
    for (const key of ['years', 'genes'])
      if (fil.value[key].length) query[key] = fil.value[key].join(',')
    if (sortOrder.value !== 'price_desc') query.sort = sortOrder.value
    const target = { path: '/shop/all', query, hash: route.hash }
    if (route.path === target.path && router.resolve(target).fullPath !== route.fullPath)
      router.replace(target).catch(() => {})
  },
  { deep: true }
)
const toggleWishlist = (id) => {
  const removing = store.wishlist.includes(id)
  store.wishlist = store.wishlist.includes(id)
    ? store.wishlist.filter((value) => value !== id)
    : [...store.wishlist, id]
  track(removing ? 'favorite_remove' : 'favorite_add', { item_id: id, surface: 'shop' })
  try {
    localStorage.setItem('gencko_wishlist', JSON.stringify(store.wishlist))
  } catch {
    /* 隱私模式仍可在本次瀏覽使用收藏。 */
  }
}
const retryData = () => store.loadDataFromAPI()
const goCompare = async () => {
  if (selectionModal.isOpen.value) await selectionModal.close()
  router.push({ path: '/compare', query: { ids: store.compareList.join(',') } })
}
const showFavorites = async () => {
  await selectionModal.close()
  showOnlyFav.value = true
}
</script>
<template>
  <div
    class="site-document-page shop-root-container catalog-page"
    data-scroll-page="/shop/all"
    :data-scroll-ready="!store.loading"
  >
    <div class="shop-page-wrapper">
      <div class="common-document-meta" aria-label="選購目錄說明">
        <span>SELECTED GECKOS</span>
        <span>VIEW / COMPARE / INQUIRE</span>
      </div>
      <nav class="catalog-breadcrumb" aria-label="選購導覽">
        <NuxtLink no-prefetch to="/shop">{{ SITE_NAV_LABELS['/shop'] }}</NuxtLink>
        <span aria-hidden="true">/</span>
        <span>{{ activeCategory?.label || '全部個體' }}</span>
      </nav>
      <header class="shop-intro">
        <div>
          <p class="shop-intro__eyebrow">AVAILABLE GECKOS</p>
          <h1 class="shop-intro__title">{{ activeCategory?.label || '全部個體' }}</h1>
        </div>
      </header>
      <div class="catalog-layout">
        <details class="catalog-sidebar" :open="!mobile">
          <summary>品系分類</summary>
          <p class="catalog-sidebar-intro">依選育路線快速瀏覽</p>
          <nav class="catalog-category-nav" aria-label="選育路線">
            <button
              v-for="category in categoryMenu"
              :key="category.id"
              type="button"
              :aria-current="(catalogGroup || 'all') === category.id ? 'page' : undefined"
              @click="catalogGroup = category.id === 'all' ? '' : category.id"
            >
              <span class="catalog-category-label">
                {{ category.id === 'featured' ? SHOP_CATEGORY_LABELS.featured : category.label }}
                <small v-if="category.id === 'featured'" class="catalog-category-subtitle">
                  {{ category.label }}
                </small>
              </span>
              <span class="catalog-category-count">{{ category.count }}</span>
            </button>
          </nav>
        </details>
        <div class="catalog-results">
          <p class="shop-photo-notice">
            <span class="notice-icon">PHOTO NOTE</span>
            守宮發色以當下狀態為主；線上照片無法隨時更新，購買前歡迎私訊索取最新影片。
          </p>
          <section class="shop-catalog-stage" aria-label="守宮清單">
            <div class="catalog-toolbar">
              <span v-if="sharedCategory" class="catalog-shared-species">豹紋守宮・肥尾守宮</span>
              <div v-else class="species-tabs-row">
                <button
                  v-for="species in ['豹紋守宮', '肥尾守宮']"
                  :key="species"
                  type="button"
                  :aria-pressed="sp === species"
                  :class="{ active: sp === species }"
                  @click="selectSpecies(species)"
                >
                  {{ species }}
                </button>
              </div>
              <div class="search-filter-row">
                <select
                  class="catalog-search"
                  :value="fil.morph"
                  @change="selectMorph($event.target.value)"
                  aria-label="精確搜尋品系"
                  :disabled="store.loading && !store.inv.length"
                >
                  <option value="">精確搜尋品系（全部）</option>
                  <option v-for="[morph, count] in morphOptions" :key="morph" :value="morph">
                    {{ morph }}（{{ count }} 隻）
                  </option>
                </select>
                <button
                  v-if="mobile"
                  type="button"
                  aria-label="篩選"
                  :aria-expanded="showMobileFilter"
                  @click="openMobileFilter"
                >
                  篩選
                  <span v-if="activeFilterCount">（{{ activeFilterCount }}）</span>
                </button>
                <button
                  v-else
                  type="button"
                  :aria-expanded="desktopFiltersExpanded"
                  aria-controls="desktop-shop-filters"
                  @click="desktopFiltersExpanded = !desktopFiltersExpanded"
                >
                  {{ desktopFiltersExpanded ? '收起篩選' : '展開篩選' }}
                  <span v-if="activeFilterCount">（{{ activeFilterCount }}）</span>
                </button>
              </div>
              <div v-if="fil.morph" class="catalog-selection">
                <span>{{ fil.morph }}</span>
                <button type="button" aria-label="清除品系篩選" @click="selectMorph('')">
                  清除品系
                </button>
              </div>
              <div class="catalog-options">
                <select v-model="sortOrder" aria-label="排序方式">
                  <option value="price_desc">價格高至低</option>
                  <option value="price_asc">價格低至高</option>
                </select>
                <button
                  type="button"
                  :aria-pressed="showOnlyHistory"
                  @click="showOnlyHistory = !showOnlyHistory"
                >
                  歷史紀錄
                </button>
                <button
                  type="button"
                  :aria-pressed="showOnlyFav"
                  @click="showOnlyFav = !showOnlyFav"
                >
                  只看收藏
                </button>
              </div>
            </div>
            <section
              v-if="!mobile && desktopFiltersExpanded"
              id="desktop-shop-filters"
              class="desktop-shop-filters"
              aria-label="設定篩選條件"
            >
              <ShopFilters
                :key="filterResetVersion"
                :model-value="editingFilters"
                :species="catalogSpecies"
                :inventory="store.inv"
                @update:model-value="updateFilters"
              />
              <button type="button" class="filter-reset" @click="resetFilters">重置全部篩選</button>
            </section>
            <div
              v-if="selectedConditions.length"
              class="selected-conditions"
              aria-label="已套用條件"
            >
              <button
                v-for="condition in selectedConditions"
                :key="condition.key + condition.label"
                type="button"
                :aria-label="`移除條件：${condition.label}`"
                @click="removeCondition(condition)"
              >
                {{ condition.label }} ×
              </button>
              <button type="button" @click="resetFilters">清除全部</button>
            </div>
            <div class="catalog-summary" aria-live="polite">
              <span>{{ catalogSpeciesLabel }}</span>
              <span>共 {{ allMatches.length }} 隻・已顯示 {{ shopList.length }} 隻</span>
            </div>
            <noscript v-if="catalogFallback" v-html="catalogFallback" />
            <div
              v-if="
                (!store.inventoryLoaded || store.loading) && !shopList.length && !store.dataError
              "
              class="grid photo-grid"
            >
              <SkeletonCard v-for="n in 8" :key="n" variant="catalog" square />
            </div>
            <div v-else-if="store.dataError" class="shop-empty-state">
              <h2>商品資料載入失敗</h2>
              <p>請檢查網路連線後再試一次。</p>
              <button type="button" @click="retryData">重新載入</button>
            </div>
            <div v-else-if="!shopList.length" class="shop-empty-state">
              <h2>目前沒有符合條件的商品</h2>
              <p>請調整或清除篩選條件後再試一次。</p>
              <button type="button" @click="resetFilters">重置篩選</button>
            </div>
            <div v-else class="grid photo-grid">
              <CatalogSpecimenCard
                v-for="(item, index) in shopList"
                :key="item.ID"
                class="catalog-specimen"
                :item="item"
                :index="index"
                :show-species="sharedCategory"
                :is-wishlisted="store.wishlist.includes(item.ID)"
                :is-compared="store.compareList.includes(item.ID)"
                :compare-disabled="
                  store.compareList.length >= 3 && !store.compareList.includes(item.ID)
                "
                :has-auction="store.auctionList.some((auction) => auction.animal_id === item.ID)"
                :on-toggle-wishlist="toggleWishlist"
                :on-toggle-compare="store.toggleCompare"
              />
            </div>
            <div
              v-if="shopList.length && shopList.length < allMatches.length"
              :key="shopList.length"
              ref="loadMoreTrigger"
              class="shop-load-trigger"
              aria-hidden="true"
            />
            <button
              v-if="shopList.length < allMatches.length"
              class="load-more"
              type="button"
              @click="showMoreItems"
            >
              顯示更多個體（還有 {{ allMatches.length - shopList.length }} 隻）
            </button>
          </section>
        </div>
      </div>
    </div>
    <Teleport to="body">
      <dialog
        ref="filterDialog"
        class="shop-modal filter-dialog"
        aria-label="篩選條件"
        @cancel.prevent="closeMobileFilter"
        @click.self="closeMobileFilter"
      >
        <section v-if="showMobileFilter" class="filter-dialog-shell">
          <header class="filter-dialog-header">
            <h2>篩選條件</h2>
            <button type="button" autofocus @click="closeMobileFilter">關閉</button>
          </header>
          <div class="filter-dialog-body">
            <ShopFilters
              :key="filterResetVersion"
              :model-value="editingFilters"
              :species="catalogSpecies"
              :inventory="store.inv"
              @update:model-value="updateFilters"
            />
          </div>
          <footer class="filter-dialog-actions">
            <button type="button" @click="clearDraft">清除</button>
            <button
              type="button"
              class="primary"
              :disabled="!!priceError"
              @click="applyMobileFilters"
            >
              顯示 {{ draftCount }} 隻
            </button>
          </footer>
        </section>
      </dialog>
      <Transition name="selection-dock">
        <div
          v-if="store.compareList.length || store.wishlist.length"
          class="compare-bar"
          aria-label="收藏與比較工具列"
        >
          <div v-if="store.compareList.length" class="compare-bar-selection">
            <span class="compare-bar-label">已選比較 {{ store.compareList.length }} / 3</span>
            <span v-if="store.compareList.length === 3" class="compare-bar-limit">移除一隻可再加入</span>
            <div class="compare-bar-items">
              <div v-for="item in compareItems" :key="item.ID" class="compare-bar-item">
                <img
                  v-if="item.ImageURL && !failedSelectionPhotos.has(item.ID)"
                  :src="getCleanUrl(item.ImageURL, 96)"
                  :alt="''"
                  loading="lazy"
                  @error="failedSelectionPhotos.add(item.ID)"
                />
                <span>{{ item.ID }}</span>
                <button
                  type="button"
                  :aria-label="`移除 ${item.Morph} 比較項目`"
                  @click="store.toggleCompare(item.ID)"
                >
                  ×
                </button>
              </div>
            </div>
          </div>
          <a
            v-if="store.wishlist.length"
            :href="wishlistLink"
            target="_blank"
            rel="noopener noreferrer"
            class="wishlist-inquire"
          >
            詢問收藏（{{ store.wishlist.length }}）
          </a>
          <button v-if="store.compareList.length" type="button" class="primary" @click="goCompare">
            比較 {{ store.compareList.length }} 隻
          </button>
          <button v-if="store.compareList.length" type="button" @click="store.clearCompare">
            清空比較
          </button>
          <button type="button" @click="selectionModal.open()">管理</button>
        </div>
      </Transition>
      <dialog
        ref="selectionDialog"
        class="shop-modal selection-dialog"
        aria-label="管理收藏與比較"
        @cancel.prevent="selectionModal.close()"
        @click.self="selectionModal.close()"
      >
        <section v-if="selectionModal.isOpen.value" class="selection-shell">
          <header>
            <h2>收藏與比較</h2>
            <button type="button" autofocus @click="selectionModal.close()">關閉</button>
          </header>
          <div class="selection-body">
            <h3>比較（{{ store.compareList.length }} / 3）</h3>
            <div v-for="item in compareItems" :key="item.ID" class="selection-item">
              <span class="selection-photo" aria-hidden="true">
                <img
                  v-if="item.ImageURL && !failedSelectionPhotos.has(item.ID)"
                  :src="getCleanUrl(item.ImageURL, 160)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  @error="failedSelectionPhotos.add(item.ID)"
                />
                <span v-else>—</span>
              </span>
              <span class="selection-description">
                {{ item.Morph }}
                <small>{{ item.ID }}</small>
              </span>
              <button
                type="button"
                :aria-label="`移除 ${item.Morph} 比較項目`"
                @click="store.toggleCompare(item.ID)"
              >
                移除
              </button>
            </div>
            <p v-if="!compareItems.length">尚未加入比較，最多可選三隻。</p>
            <button v-if="compareItems.length" type="button" @click="store.clearCompare">
              清空比較
            </button>
            <h3>收藏（{{ store.wishlist.length }}）</h3>
            <p>收藏可保留喜歡的個體，再一次詢問工作室。</p>
            <button type="button" @click="showFavorites">查看收藏</button>
          </div>
        </section>
      </dialog>
    </Teleport>
  </div>
</template>
<style scoped>
.catalog-selection {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 8px 0 12px;
  border-inline-start: 2px solid var(--pri);
  background: var(--card-bg-solid);
  font-size: 0.85rem;
}
.catalog-selection span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.catalog-selection button {
  flex: none;
  min-height: 44px;
}
.shop-page-wrapper {
  width: 100%;
  margin: auto;
  padding-bottom: 100px;
}
.shop-intro {
  display: flex;
  justify-content: space-between;
  align-items: end;
  gap: 12px;
  border-bottom: 1px solid var(--bd);
  padding-bottom: 10px;
  margin-bottom: 8px;
}
.shop-intro__eyebrow {
  font-size: 11px;
  color: var(--pri);
  font-weight: 700;
  margin: 0 0 4px;
}
.shop-intro__title {
  margin: 0;
  font-family: var(--font-heading-zh), 'Noto Serif TC', serif;
}
.shop-photo-notice {
  font-size: 12px;
  color: var(--txt-muted);
  display: flex;
  gap: 12px;
  margin: 8px 0;
}
.notice-icon {
  white-space: nowrap;
  font-size: 10px;
  color: var(--pri);
  font-weight: 700;
}
.shop-catalog-stage {
  margin: 8px 0;
  padding: 8px 0;
}
.catalog-toolbar {
  display: grid;
  grid-template-columns: auto minmax(220px, 1fr) auto;
  gap: 10px;
  align-items: center;
}
.species-tabs-row {
  display: flex;
  gap: 0;
  border-bottom: 1px solid var(--bd);
}
.species-tabs-row button {
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  white-space: nowrap;
}
.species-tabs-row .active {
  color: var(--pri);
  border-bottom-color: var(--pri);
}
.search-filter-row {
  display: flex;
  gap: 8px;
  min-width: 0;
}
.catalog-search {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  max-width: 100%;
  text-overflow: ellipsis;
  padding: 6px 10px;
  border: 1px solid var(--bd);
  border-radius: 2px;
  background: var(--card-bg-solid);
  color: var(--txt);
  font-size: 16px;
}
.catalog-options {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.catalog-toolbar button,
.catalog-options select,
.filter-reset,
.shop-empty-state button,
.load-more {
  min-height: 40px;
  padding: 6px 10px;
  border: 1px solid var(--bd);
  border-radius: 2px;
  background: var(--card-bg-solid);
  color: var(--txt);
  font-size: 13px;
  cursor: pointer;
}
.catalog-toolbar button[aria-pressed='true'] {
  color: var(--pri);
  border-color: var(--pri);
}
.desktop-shop-filters {
  padding: 16px 0;
  border-block: 1px solid var(--bd);
  margin: 10px 0;
}
.filter-reset {
  margin-top: 10px;
}
.catalog-summary {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--txt-muted);
  margin: 10px 0;
}
.selected-conditions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.selected-conditions button {
  min-height: 32px;
  padding: 4px 8px;
  color: var(--pri);
  background: var(--card-bg-solid);
  border: 1px solid var(--bd);
  font-size: 12px;
  border-radius: 2px;
  cursor: pointer;
}
.grid.photo-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.load-more {
  display: block;
  margin: 16px auto;
}
.shop-empty-state {
  text-align: center;
  padding: 24px 12px;
}
.shop-empty-state h2 {
  font-size: 20px;
}
.shop-empty-state p {
  font-size: 14px;
}
.shop-modal {
  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  padding: 0;
  border: 0;
  margin: 0;
  background: transparent;
  color: var(--txt);
}
.shop-modal::backdrop {
  background: rgba(10, 12, 12, 0.55);
}
.filter-dialog-shell,
.selection-shell {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 90dvh;
  max-height: calc(100dvh - env(safe-area-inset-top, 0px));
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  background: var(--card-bg-solid);
  border-top: 1px solid var(--bd);
}
.filter-dialog-header,
.selection-shell > header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--bd);
}
.filter-dialog-header h2,
.selection-shell h2 {
  font-size: 18px;
  margin: 0;
}
.filter-dialog-body,
.selection-body {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px;
}
.filter-dialog-actions {
  display: flex;
  gap: 10px;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px));
  background: var(--card-bg-solid);
  border-top: 1px solid var(--bd);
}
.shop-modal button,
.compare-bar button,
.compare-bar a {
  min-height: 44px;
  border: 1px solid var(--bd);
  padding: 6px 12px;
  background: var(--card-bg-solid);
  color: var(--txt);
  border-radius: 2px;
  font-size: 13px;
  cursor: pointer;
  text-decoration: none;
}
.filter-dialog-actions button {
  flex: 1;
}
.filter-dialog-actions .primary {
  flex: 2;
}
.shop-modal .primary,
.compare-bar .primary,
.compare-bar .wishlist-inquire {
  background: var(--pri-btn);
  color: white;
  border-color: var(--pri-btn);
}
button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.compare-bar {
  position: fixed;
  bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px;
  max-width: calc(100% - 24px);
  background: var(--card-bg-solid);
  border: 1px solid var(--bd);
  z-index: 9999;
}
.selection-shell {
  height: auto;
  max-height: 80dvh;
  grid-template-rows: auto minmax(0, 1fr);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
.selection-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}
.selection-item small {
  display: block;
  color: var(--txt-muted);
  font-size: 12px;
}
.selection-description {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.selection-item > button {
  flex-shrink: 0;
}
.selection-photo {
  display: grid;
  place-items: center;
  flex: 0 0 52px;
  height: 52px;
  padding: 3px;
  border: 1px solid var(--bd);
  background: var(--card-bg);
}
.selection-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.shop-modal[open] :is(.filter-dialog-shell, .selection-shell) {
  animation: shop-panel-in 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.shop-modal[open] :is(.filter-dialog-body, .selection-body) {
  animation: shop-content-in 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes shop-panel-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes shop-content-in {
  from {
    transform: translateY(12px);
  }
  to {
    transform: translateY(0);
  }
}
.selection-dock-enter-active,
.selection-dock-leave-active {
  transition:
    opacity 180ms ease,
    translate 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.selection-dock-enter-from,
.selection-dock-leave-to {
  opacity: 0;
  translate: 0 8px;
}
.compare-bar :is(button, a) {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
.shop-modal button:focus-visible,
.compare-bar :is(button, a):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .shop-modal[open]
    :is(.filter-dialog-shell, .selection-shell, .filter-dialog-body, .selection-body) {
    animation: none;
  }
  .selection-dock-enter-active,
  .selection-dock-leave-active {
    transition: none;
  }
  .selection-dock-enter-from,
  .selection-dock-leave-to {
    translate: none;
  }
}
.selection-body h3 {
  font-size: 15px;
}
.selection-body p {
  font-size: 14px;
}
button:focus-visible,
input:focus-visible,
select:focus-visible,
a:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
@media (min-width: 1200px) {
  .grid.photo-grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
@media (max-width: 1099px) {
  .catalog-toolbar {
    grid-template-columns: 1fr 1fr;
  }
  .catalog-options {
    grid-column: 1/-1;
  }
}
@media (max-width: 767px) {
  .shop-intro {
    display: block;
  }
  .shop-photo-notice {
    font-size: 11px;
    gap: 8px;
  }
  .catalog-toolbar {
    grid-template-columns: 1fr;
    gap: 6px;
  }
  .species-tabs-row {
    justify-content: stretch;
  }
  .species-tabs-row button {
    flex: 1;
  }
  .catalog-options {
    flex-wrap: nowrap;
    justify-content: space-between;
  }
  .catalog-options button,
  .catalog-options select {
    padding: 5px 7px;
    font-size: 12px;
    min-width: 0;
  }
  .grid.photo-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }
  .compare-bar {
    bottom: calc(var(--mobile-nav-height, 62px) + 8px);
    width: max-content;
    padding: 6px;
    gap: 6px;
  }
  .compare-bar button,
  .compare-bar a {
    min-height: 44px;
    font-size: 12px;
    padding: 6px 8px;
  }
  .catalog-summary {
    font-size: 11px;
  }
  .shop-page-wrapper {
    padding-bottom: 140px;
  }
}
</style>

<style scoped>
.catalog-breadcrumb {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  font-size: 12px;
  color: var(--txt-muted);
  margin: 18px 0;
}
.catalog-breadcrumb a {
  color: inherit;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}
.catalog-layout {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 20px;
  margin-top: 8px;
}
.catalog-sidebar {
  min-width: 0;
  align-self: start;
  position: sticky;
  top: 90px;
}
.catalog-sidebar summary {
  display: none;
}
.catalog-category-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.catalog-category-nav button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
  padding: 10px 8px;
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--txt-muted);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.catalog-category-nav button .catalog-category-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
  white-space: nowrap;
}
.catalog-category-label {
  min-width: 0;
  overflow-wrap: normal;
  word-break: normal;
  line-height: 1.45;
}
.catalog-category-subtitle {
  display: block;
  font-size: 11px;
  font-weight: 400;
}
.catalog-category-nav button[aria-current] {
  background: var(--card-bg);
  color: var(--txt);
  font-weight: 700;
  box-shadow: inset 2px 0 var(--pri);
}
.catalog-results {
  min-width: 0;
}
.catalog-page .shop-photo-notice {
  margin-top: 0;
  font-size: 12px;
}
.catalog-page .catalog-toolbar {
  margin-top: 4px;
  gap: 6px;
}
.catalog-page .grid.photo-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 18px;
}
.catalog-page .catalog-sidebar-intro {
  margin: 4px 0 10px;
  color: var(--txt-muted);
  font-size: 12px;
}
.catalog-page .shop-intro {
  margin-bottom: 0;
}
.catalog-page .shop-intro__title {
  font-family: var(--font-heading-zh);
}
.catalog-page .catalog-summary {
  padding: 2px 0;
  margin: 4px 0 6px;
  line-height: 1.2;
}
.catalog-page .catalog-options {
  flex-wrap: wrap;
}
.catalog-shared-species {
  color: var(--txt-muted);
  font-size: 12px;
  line-height: 1.3;
}
@media (max-width: 1023px) {
  .catalog-layout {
    grid-template-columns: 150px minmax(0, 1fr);
    gap: 16px;
  }
  .catalog-page .grid.photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
}
@media (max-width: 767px) {
  .catalog-layout {
    display: block;
    margin-top: 6px;
  }
  .catalog-sidebar {
    position: static;
    margin-bottom: 6px;
    border-block: 1px solid var(--bd);
  }
  .catalog-sidebar summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    cursor: pointer;
    font-size: 14px;
  }
  .catalog-sidebar summary::after {
    content: '＋';
    color: var(--pri);
  }
  .catalog-sidebar[open] summary::after {
    content: '−';
  }
  .catalog-category-nav {
    padding-bottom: 8px;
  }
  .catalog-page .grid.photo-grid {
    gap: 12px;
  }
}
.catalog-sidebar :is(summary, button):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}

/* 選購頁採緊湊節奏，僅覆寫本頁的共用展示留白。 */
.catalog-page {
  --site-page-top-space: 10px;
  --site-page-meta-gap: 4px;
  --site-page-heading-height: 0px;
}
#main-content .site-document-page.catalog-page .common-document-meta {
  padding-bottom: 6px !important;
  line-height: 1.2 !important;
}
#main-content .site-document-page.catalog-page .shop-intro {
  padding-bottom: 6px !important;
  margin-bottom: 0 !important;
}
#main-content .site-document-page.catalog-page .shop-intro__title {
  margin-block: 3px !important;
}
#main-content .site-document-page.catalog-page .shop-catalog-stage {
  padding-block: 0 !important;
  margin-block: 4px !important;
}
#main-content .site-document-page.catalog-page .shop-photo-notice {
  margin-block: 2px 6px !important;
  padding-block: 0 !important;
  gap: 6px;
  line-height: 1.3;
}
.catalog-page .catalog-breadcrumb {
  margin: 2px 0;
  gap: 6px;
  line-height: 1.2;
}
.catalog-page .desktop-shop-filters {
  padding-block: 8px;
  margin-block: 4px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .catalog-page .catalog-breadcrumb a {
    min-height: 28px;
  }
  .catalog-page .catalog-toolbar :is(button, select, input) {
    min-height: 34px;
    padding-block: 4px;
    line-height: 1.2;
  }
}
@media (max-width: 767px), (hover: none), (pointer: coarse) {
  .catalog-page .catalog-toolbar :is(button, select, input),
  .catalog-page .catalog-breadcrumb a {
    min-height: 44px;
  }
}
@media (max-width: 767px) {
  .catalog-page .catalog-toolbar {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 4px;
  }
  .catalog-page .species-tabs-row button {
    padding-inline: 5px;
    font-size: 12px;
  }
  .catalog-page .search-filter-row {
    gap: 4px;
  }
  .catalog-page .search-filter-row button {
    flex-shrink: 0;
    padding-inline: 6px;
    font-size: 12px;
  }
  .catalog-page .catalog-options,
  .catalog-page .catalog-selection {
    grid-column: 1 / -1;
  }
}

/* 選購控制列沿用原生選單，保留鍵盤與觸控操作。 */
.catalog-page .catalog-toolbar :is(button, select) {
  border-color: var(--bd);
  border-radius: 5px;
  background-color: var(--card-bg-solid);
  color: var(--txt);
  font-family: var(--font-body-zh);
  box-shadow: none;
  transition:
    border-color 160ms ease,
    background-color 160ms ease;
}
.catalog-page .catalog-toolbar select {
  appearance: none;
  padding-inline: 11px 30px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23757575' stroke-width='1.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 9px center;
}
.catalog-page .catalog-search {
  font-size: 14px;
}
.catalog-page .species-tabs-row {
  border: 1px solid var(--bd);
  border-radius: 5px;
  padding: 2px;
  gap: 2px;
}
.catalog-page .species-tabs-row button {
  border-color: transparent;
  border-bottom-width: 1px;
}
.catalog-page .catalog-toolbar button[aria-pressed='true'],
.catalog-page .catalog-toolbar button[aria-expanded='true'] {
  background-color: color-mix(in srgb, var(--pri) 7%, var(--card-bg-solid));
  border-color: color-mix(in srgb, var(--pri) 38%, var(--bd));
  color: var(--pri);
}
.catalog-page .catalog-toolbar :is(button, select):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .catalog-page .catalog-toolbar :is(button, select):hover {
    border-color: var(--txt-muted);
  }
}
@media (max-width: 767px) {
  #main-content .site-document-page.catalog-page .common-document-meta,
  #main-content .site-document-page.catalog-page .shop-intro__eyebrow {
    display: none !important;
  }
  .catalog-page .catalog-breadcrumb > span {
    display: none;
  }
  .catalog-page .catalog-breadcrumb {
    margin-top: 0;
  }
  .catalog-page .catalog-options {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
  }
  .catalog-page .catalog-options select {
    min-width: 0;
    width: 100%;
  }
  .catalog-page .species-tabs-row {
    padding: 0;
  }
  .catalog-page .catalog-search {
    font-size: 16px;
  }
  .catalog-page .notice-icon {
    display: none;
  }
  .catalog-page .grid.photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 14px 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .catalog-page .catalog-toolbar :is(button, select) {
    transition: none;
  }
}
.catalog-page .compare-bar {
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  box-shadow: 0 10px 32px rgb(18 14 9 / 15%);
}
.compare-bar-selection {
  display: grid;
  grid-template-columns: minmax(0, auto) 1fr;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.compare-bar-limit {
  color: var(--txt-muted);
  font-size: 12px;
}
.compare-bar-label {
  color: var(--txt-muted);
  font-size: 12px;
  white-space: nowrap;
}
.compare-bar-items {
  grid-column: 1 / -1;
  display: flex;
  gap: 6px;
}
.compare-bar-item {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 3px 5px 3px 3px;
  border: 1px solid var(--bd);
  border-radius: 6px;
  background: var(--bg);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.compare-bar-item img {
  width: 30px;
  height: 30px;
  border-radius: 4px;
  object-fit: cover;
}
.compare-bar-item > span {
  max-width: 9ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.compare-bar-item > button {
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--txt-muted);
  font-size: 18px;
  line-height: 1;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .compare-bar-item > button:hover {
    color: var(--pri);
    background: color-mix(in srgb, var(--pri) 8%, transparent);
  }
}
@media (max-width: 767px) {
  .catalog-page .compare-bar {
    left: 8px;
    right: 8px;
    bottom: calc(var(--mobile-nav-height, 62px) + 8px);
    width: auto;
    max-width: none;
    transform: none;
    flex-wrap: wrap;
    justify-content: center;
  }
  .compare-bar-selection {
    width: 100%;
  }
  .compare-bar-items {
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .compare-bar-item {
    flex: 0 0 auto;
  }
}
@media (prefers-reduced-motion: reduce) {
  .catalog-page .compare-bar {
    box-shadow: none;
  }
}
</style>
