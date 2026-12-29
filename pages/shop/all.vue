<script setup>
import {
  getBreadcrumb,
  getBreadcrumbForPath,
  TAXON_LEOPARD_GECKO,
  TAXON_FAT_TAIL_GECKO
} from '~/utils/seo-schemas'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead, useAsyncData, useSupabaseClient, useState } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { GENES_DB } from '~/utils/genes-db'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { ORG_AT_ID } from '~/utils/site-constants'
import { catalogFallbackHtml, catalogSchema } from '~/utils/catalog-fallback'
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
import { useIntersectionObserver, useMediaQuery, useResizeObserver } from '@vueuse/core'

const largePhotos = ref(false)
const strip = ref(null)
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
function browseLines(direction) {
  strip.value?.scrollBy({
    left: direction * strip.value.clientWidth * 0.8,
    behavior: reducedMotion.value ? 'instant' : 'smooth'
  })
}
const selectionDock = ref(null)
const selectionDockHeight = ref(0)
let dockFrame = 0
useResizeObserver(
  selectionDock,
  () => {
    cancelAnimationFrame(dockFrame)
    dockFrame = requestAnimationFrame(() => {
      selectionDockHeight.value = selectionDock.value?.offsetHeight ?? 0
    })
  },
  { box: 'border-box' }
)
watch(selectionDock, (dock) => {
  if (!dock) selectionDockHeight.value = 0
})
onBeforeUnmount(() => {
  if (dockFrame) cancelAnimationFrame(dockFrame)
})

function revealCardFocus(event) {
  const target = event.target
  if (!selectionDock.value || !target.matches('.catalog-card :is(a, button):focus-visible')) return

  const control = target.getBoundingClientRect()
  const dock = selectionDock.value.getBoundingClientRect()
  if (
    control.bottom > dock.top &&
    control.top < dock.bottom &&
    control.right > dock.left &&
    control.left < dock.right
  ) {
    target.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
}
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

// 首屏沿用公開清單，取得最新庫存後立即切換。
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
const hideCatalogPrice = useCatalogPriceVisibility()
const catalogFallback = computed(() =>
  catalogFallbackHtml(
    (ssrForSale.value || []).filter((item) =>
      matchesShopCategory(item, sp.value, catalogGroup.value, published.document.value.groups)
    ),
    catalogSpecies.value,
    !ssrCatalogError.value,
    hideCatalogPrice.value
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
  // 清單只引用詳情頁的商品識別碼，避免重複嵌入整份價格與交易資訊。
  const list = catalogSchema(forSaleItems || [], catalogSpecies.value, hideCatalogPrice.value)
  if (!list) return undefined
  return {
    ...list,
    itemListElement: list.itemListElement.map(({ item, ...entry }) => ({
      ...entry,
      item: { '@id': item['@id'] }
    }))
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
    cssSelector: ['h1']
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
        'Gencko Studio 線上選購，提供優質豹紋守宮與肥尾守宮，可依基因品系、性別、價格篩選。開啟個體頁即可查看照片與供應狀態。'
    },
    {
      name: 'keywords',
      content: '豹紋守宮購買, 肥尾守宮購買, 守宮購買, 守宮價格, 守宮品系, Gencko Studio'
    },
    // Open Graph
    { property: 'og:title', content: '線上選購守宮｜豹紋與肥尾守宮 | Gencko Breeding Studio' },
    {
      property: 'og:description',
      content:
        '線上選購豹紋守宮與肥尾守宮，可依基因品系、性別、價格篩選，以個體頁的最新供應狀態為準。'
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
      content:
        '線上選購豹紋守宮與肥尾守宮，可依基因品系、性別、價格篩選，以個體頁的最新供應狀態為準。'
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
const chooseComparison = ref(null)
const catalogToolbar = ref(null)
function backToFilters() {
  catalogToolbar.value?.focus({ preventScroll: true })
  catalogToolbar.value?.scrollIntoView({
    block: 'start',
    behavior: reducedMotion.value ? 'instant' : 'smooth'
  })
}
const manageSelection = ref(null)
const hasSelections = computed(() => Boolean(store.compareList.length || store.wishlist.length))
const photoGrid = ref(null)
const collapseAtTop = ref(false)
let gridAnchor = null

// 比較列進出排版時固定正在看的商品，避免重複補償瀏覽器原生捲動錨定。
function restoreGridAnchor() {
  const top = gridAnchor
  gridAnchor = null
  if (top === null || !photoGrid.value) return
  const delta = photoGrid.value.getBoundingClientRect().top - top
  if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: 'instant' })
}
watch(hasSelections, (visible) => {
  collapseAtTop.value = !visible && window.scrollY <= 0
  gridAnchor = photoGrid.value?.getBoundingClientRect().top ?? null
  if (visible) nextTick(restoreGridAnchor)
})

async function updateDockComparison(index, id, event) {
  const source = event.currentTarget
  const restoreFocus = document.activeElement === source
  if (id) store.toggleCompare(id)
  else store.clearCompare()
  await nextTick()
  if (!restoreFocus || source.isConnected || document.activeElement !== document.body) return
  const buttons = selectionDock.value?.querySelectorAll('.compare-bar-item button')
  const next = hasSelections.value
    ? (buttons?.[Math.min(index, buttons.length - 1)] ?? manageSelection.value)
    : catalogToolbar.value
  next?.focus({ preventScroll: true })
}
async function updatePanelComparison(index, id) {
  if (id) store.toggleCompare(id)
  else store.clearCompare()
  await nextTick()
  if (!selectionModal.isOpen.value) return
  const buttons = selectionDialog.value?.querySelectorAll('.selection-item > button')
  const next = buttons?.[Math.min(index, buttons.length - 1)] ?? chooseComparison.value
  next?.focus()
}

async function closeSelection(returnToList = false) {
  await selectionModal.close()
  if (selectionModal.isOpen.value || !catalogToolbar.value?.isConnected) return
  const focus = document.activeElement
  if (
    (returnToList || !hasSelections.value) &&
    (focus === document.body || focus === manageSelection.value)
  ) {
    catalogToolbar.value.focus({ preventScroll: true })
  }
}
const shopModalKeyboard = ref(false)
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
  track('filter_apply', { surface: 'shop' })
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
    track('filter_apply', { surface: 'shop' })
    fil.value = cloneShopFilters(next)
    store.displayLimit = 20
  }
}
const closeMobileFilter = () => filterModal.close()
const openMobileFilter = (event) => {
  shopModalKeyboard.value = event.detail === 0
  editingFilters.value = cloneShopFilters(fil.value)
  filterModal.open()
}
const openSelection = (event) => {
  shopModalKeyboard.value = event.detail === 0
  selectionModal.open()
}
watch(showMobileFilter, (open) => {
  if (open) editingFilters.value = cloneShopFilters(fil.value)
})
let filterClosing = false
async function closeFilterAndSyncQuery() {
  filterClosing = true
  await closeMobileFilter()
  filterClosing = false
  if (catalogToolbar.value?.isConnected) syncFilterQuery()
}
const applyMobileFilters = () => {
  if (priceError.value || !showMobileFilter.value) return
  track('filter_apply', { surface: 'shop' })
  fil.value = cloneShopFilters(editingFilters.value)
  void closeFilterAndSyncQuery()
  store.displayLimit = 20
}
const clearDraft = () => {
  editingFilters.value = createShopFilters()
  filterResetVersion.value += 1
}
const filterResetVersion = ref(0)
const resetFilters = () => {
  if (showMobileFilter.value) void closeFilterAndSyncQuery()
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
function syncFilterQuery() {
  if (!hydrated.value || filterClosing) return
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
}
watch([sp, kw, fil, sortOrder, catalogGroup], syncFilterQuery, { deep: true })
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
const showFavorites = () => {
  showOnlyFav.value = true
  void closeSelection(true)
}
</script>
<template>
  <div
    class="site-document-page shop-root-container catalog-page"
    data-scroll-page="/shop/all"
    :data-scroll-ready="!store.loading"
  >
    <div
      class="shop-page-wrapper"
      :class="{ 'has-selection': hasSelections }"
      :style="{ '--selection-dock-height': `${selectionDockHeight}px` }"
      @focusin="revealCardFocus"
    >
      <StockUpdate />
      <header class="market-head">
        <div>
          <nav class="catalog-breadcrumb" aria-label="商城導覽">
            <NuxtLink class="back" no-prefetch to="/shop">
              <span aria-hidden="true">←</span>
              {{ SITE_NAV_LABELS['/shop'] }}
            </NuxtLink>
          </nav>
          <h1>{{ SHOP_CATEGORY_LABELS[catalogGroup] || activeCategory?.label || '全部個體' }}</h1>
        </div>
        <div class="market-species">
          <NuxtLink
            no-prefetch
            to="/shop/finder"
            class="btn-app btn-app--text btn-app--sm"
            aria-label="幫我挑選與到貨提醒"
          >
            幫我挑選
          </NuxtLink>
          <span v-if="sharedCategory" class="catalog-shared-species">豹紋守宮・肥尾守宮</span>
          <div v-else class="ui-segments" :style="{ '--selected': sp === '豹紋守宮' ? 0 : 1 }">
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
        </div>
        <details data-disclosure class="catalog-sidebar" :open="!mobile">
          <summary>品系分類</summary>
          <div class="rail">
            <button
              class="btn-app btn-app--icon"
              type="button"
              aria-label="前一組品系"
              @click="browseLines(-1)"
            >
              ←
            </button>
            <nav ref="strip" class="catalog-category-nav" aria-label="選育路線">
              <button
                v-for="category in categoryMenu"
                :key="category.id"
                type="button"
                class="ui-press ui-compact"
                :aria-current="(catalogGroup || 'all') === category.id ? 'page' : undefined"
                @click="catalogGroup = category.id === 'all' ? '' : category.id"
              >
                <ArticleImage
                  v-if="category.image"
                  :src="getCleanUrl(category.image, 200)"
                  alt=""
                  sizes="44px"
                />
                <span>
                  {{
                    category.id === 'all'
                      ? '全部個體'
                      : SHOP_CATEGORY_LABELS[category.id] || category.label
                  }}
                  <small>{{ store.inventoryLoaded ? category.count + ' 隻' : '—' }}</small>
                </span>
              </button>
            </nav>
            <button
              class="btn-app btn-app--icon"
              type="button"
              aria-label="後一組品系"
              @click="browseLines(1)"
            >
              →
            </button>
          </div>
        </details>
      </header>
      <div class="catalog-layout">
        <div class="catalog-results">
          <section :class="{ large: largePhotos }" class="shop-catalog-stage" aria-label="守宮清單">
            <div ref="catalogToolbar" class="inventory-controls catalog-toolbar" tabindex="-1">
              <div class="search-filter-row">
                <select
                  class="catalog-search"
                  :value="fil.morph"
                  @change="selectMorph($event.target.value)"
                  aria-label="精確搜尋品系"
                  :disabled="store.loading && !store.inv.length"
                >
                  <option value="">所有品系</option>
                  <option v-for="[morph, count] in morphOptions" :key="morph" :value="morph">
                    {{ morph }}（{{ count }} 隻）
                  </option>
                </select>
                <button
                  v-if="mobile"
                  type="button"
                  :aria-label="activeFilterCount ? `篩選，已套用 ${activeFilterCount} 項` : '篩選'"
                  :aria-expanded="showMobileFilter"
                  :data-active="activeFilterCount > 0"
                  class="btn-app btn-app--secondary btn-app--toggle btn-app--sm"
                  @click="openMobileFilter"
                >
                  篩選
                  <span v-if="activeFilterCount" class="filter-count" aria-hidden="true">
                    {{ activeFilterCount }}
                  </span>
                </button>
                <button
                  v-else
                  type="button"
                  :aria-expanded="desktopFiltersExpanded"
                  :aria-label="
                    activeFilterCount
                      ? `${desktopFiltersExpanded ? '收起篩選' : '展開篩選'}，已套用 ${activeFilterCount} 項`
                      : undefined
                  "
                  :data-active="activeFilterCount > 0"
                  class="btn-app btn-app--secondary btn-app--toggle btn-app--sm"
                  aria-controls="desktop-shop-filters"
                  @click="desktopFiltersExpanded = !desktopFiltersExpanded"
                >
                  {{ desktopFiltersExpanded ? '收起篩選' : '展開篩選' }}
                  <span v-if="activeFilterCount" class="filter-count" aria-hidden="true">
                    {{ activeFilterCount }}
                  </span>
                </button>
              </div>
              <div v-if="fil.morph" class="catalog-selection">
                <span>{{ fil.morph }}</span>
                <button
                  type="button"
                  class="btn-app btn-app--text btn-app--sm"
                  aria-label="清除品系篩選"
                  @click="selectMorph('')"
                >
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
                  class="btn-app btn-app--ghost btn-app--toggle btn-app--sm"
                  @click="showOnlyHistory = !showOnlyHistory"
                >
                  歷史紀錄
                </button>
                <button
                  type="button"
                  :aria-pressed="showOnlyFav"
                  class="btn-app btn-app--ghost btn-app--toggle btn-app--sm"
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
              <button
                type="button"
                class="filter-reset btn-app btn-app--text"
                @click="resetFilters"
              >
                重置全部篩選
              </button>
            </section>
            <div
              v-if="selectedConditions.length"
              class="selected-conditions"
              aria-label="已套用條件"
            >
              <button
                class="ui-press ui-compact"
                v-for="condition in selectedConditions"
                :key="condition.key + condition.label"
                type="button"
                :aria-label="`移除條件：${condition.label}`"
                @click="removeCondition(condition)"
              >
                {{ condition.label }} ×
              </button>
              <button type="button" class="btn-app btn-app--text" @click="resetFilters">
                清除全部
              </button>
            </div>
            <div class="catalog-summary" aria-live="polite">
              <span>{{ catalogSpeciesLabel }}</span>
              <span v-if="store.inventoryLoaded">
                共 {{ allMatches.length }} 隻
                <span v-if="shopList.length < allMatches.length">
                  ，已顯示 {{ shopList.length }} 隻
                </span>
              </span>
              <p class="note">發色隨狀態改變，購買前可私訊索取近況影片。</p>
              <button
                class="btn-app btn-app--ghost btn-app--sm"
                type="button"
                :aria-pressed="largePhotos"
                @click="largePhotos = !largePhotos"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 18 18"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  aria-hidden="true"
                >
                  <path v-if="largePhotos" d="M2 2h14v14H2zM2 9h14M9 2v14" />
                  <path v-else d="M6 2H2v4m10-4h4v4M2 12v4h4m6 0h4v-4" />
                </svg>
                {{ largePhotos ? '標準圖' : '大圖' }}
              </button>
            </div>
            <Transition name="selection-dock" @after-leave="restoreGridAnchor">
              <div
                v-show="hasSelections"
                ref="selectionDock"
                :inert="!hasSelections"
                class="compare-bar"
                :class="{ 'collapse-at-top': collapseAtTop }"
                role="group"
                aria-label="收藏與比較工具列"
              >
                <div v-if="store.compareList.length" class="compare-bar-selection">
                  <span class="compare-bar-label">已選比較 {{ store.compareList.length }} / 3</span>
                  <span v-if="store.compareList.length === 3" class="compare-bar-limit">
                    移除一隻可再加入
                  </span>
                  <div class="compare-bar-items">
                    <div
                      v-for="(item, index) in compareItems"
                      :key="item.ID"
                      class="compare-bar-item"
                    >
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
                        class="btn-app btn-app--icon"
                        :aria-label="`移除 ${item.Morph} 比較項目`"
                        @click="updateDockComparison(index, item.ID, $event)"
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
                  class="wishlist-inquire btn-app btn-app--ghost btn-app--sm"
                >
                  詢問收藏（{{ store.wishlist.length }}）
                </a>
                <button
                  v-if="store.compareList.length"
                  type="button"
                  class="primary btn-app btn-app--primary btn-app--sm"
                  @click="goCompare"
                >
                  比較 {{ store.compareList.length }} 隻
                </button>
                <button
                  v-if="store.compareList.length"
                  type="button"
                  class="dock-clear btn-app btn-app--text"
                  @click="updateDockComparison(0, null, $event)"
                >
                  清空比較
                </button>
                <button
                  ref="manageSelection"
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  @click="openSelection"
                >
                  管理
                </button>
              </div>
            </Transition>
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
              <button type="button" class="btn-app btn-app--text" @click="retryData">
                重新載入
              </button>
            </div>
            <div v-else-if="!shopList.length" class="shop-empty-state">
              <h2>目前沒有符合條件的商品</h2>
              <p>請調整或清除篩選條件後再試一次。</p>
              <button type="button" class="btn-app btn-app--text" @click="resetFilters">
                重置篩選
              </button>
            </div>
            <div v-else ref="photoGrid" class="grid photo-grid">
              <CatalogSpecimenCard
                v-for="(item, index) in shopList"
                :key="item.ID"
                class="catalog-specimen"
                :item="item"
                :index="index"
                :hide-price="hideCatalogPrice"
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
              class="load-more btn-app btn-app--ghost btn-app--sm"
              type="button"
              @click="showMoreItems"
            >
              顯示更多個體（還有 {{ allMatches.length - shopList.length }} 隻）
            </button>
          </section>
          <footer class="end">
            <NuxtLink no-prefetch to="/shop/finder" class="btn-app btn-app--secondary">
              幫我挑選・到貨提醒
            </NuxtLink>
            <div>
              <small v-if="store.inventoryLoaded">
                GENCKO　 /　 {{ shopList.length }} OF {{ allMatches.length }}
              </small>
              <h2>選好個體後，下一步呢？</h2>
              <p>最多可加入三隻守宮一起比較，也可以先收藏，稍後再回來看。</p>
            </div>
            <NuxtLink no-prefetch to="/buying-guide" class="btn-app btn-app--secondary">
              購買流程　↗
            </NuxtLink>
            <button type="button" class="btn-app btn-app--ghost" @click="backToFilters">
              回到篩選 ↑
            </button>
          </footer>
        </div>
      </div>
    </div>
    <Teleport to="body">
      <dialog
        ref="filterDialog"
        class="ui-modal ui-drawer shop-modal filter-dialog"
        :class="{ 'shop-modal--keyboard': shopModalKeyboard }"
        :inert="!showMobileFilter"
        @keydown.capture="shopModalKeyboard = true"
        @pointerdown.capture="shopModalKeyboard = false"
        aria-label="篩選條件"
        @cancel.prevent="closeMobileFilter"
        @click.self="closeMobileFilter"
      >
        <section class="filter-dialog-shell">
          <header class="filter-dialog-header">
            <h2>篩選條件</h2>
            <button
              type="button"
              autofocus
              class="btn-app btn-app--ghost btn-app--sm"
              @click="closeMobileFilter"
            >
              關閉
            </button>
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
            <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="clearDraft">
              清除
            </button>
            <button
              type="button"
              class="primary btn-app btn-app--primary btn-app--sm"
              :disabled="!!priceError"
              @click="applyMobileFilters"
            >
              顯示 {{ draftCount }} 隻
            </button>
          </footer>
        </section>
      </dialog>
      <dialog
        ref="selectionDialog"
        class="ui-modal ui-drawer shop-modal selection-dialog"
        :class="{ 'shop-modal--keyboard': shopModalKeyboard }"
        :inert="!selectionModal.isOpen.value"
        @keydown.capture="shopModalKeyboard = true"
        @pointerdown.capture="shopModalKeyboard = false"
        aria-label="管理收藏與比較"
        @cancel.prevent="closeSelection()"
        @click.self="closeSelection()"
      >
        <section class="selection-shell">
          <header>
            <h2>收藏與比較</h2>
            <button
              type="button"
              autofocus
              class="btn-app btn-app--ghost btn-app--sm"
              @click="closeSelection()"
            >
              關閉
            </button>
          </header>
          <div class="selection-body">
            <h3>比較（{{ store.compareList.length }} / 3）</h3>
            <div v-for="(item, index) in compareItems" :key="item.ID" class="selection-item">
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
                class="btn-app btn-app--ghost btn-app--sm"
                :aria-label="`移除 ${item.Morph} 比較項目`"
                @click="updatePanelComparison(index, item.ID)"
              >
                移除
              </button>
            </div>
            <div v-if="!compareItems.length" class="selection-empty">
              <p>尚未加入比較，最多可選三隻。</p>
              <button
                ref="chooseComparison"
                type="button"
                class="btn-app btn-app--primary btn-app--sm"
                @click="closeSelection(true)"
              >
                返回清單選擇個體
              </button>
            </div>
            <button
              v-if="compareItems.length"
              type="button"
              class="btn-app btn-app--text"
              @click="updatePanelComparison(0)"
            >
              清空比較
            </button>
            <h3>收藏（{{ store.wishlist.length }}）</h3>
            <p>收藏可保留喜歡的個體，再一次詢問工作室。</p>
            <button type="button" class="btn-app btn-app--text" @click="showFavorites">
              查看收藏
            </button>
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
  --dock-top: calc(var(--site-nav-height, 64px) + env(safe-area-inset-top, 0px));
}
.shop-page-wrapper :deep(.catalog-card :is(a, button)) {
  scroll-margin-top: calc(var(--dock-top) + var(--selection-dock-height, 0px) + 8px);
  scroll-margin-bottom: 12px;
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
.shop-modal button:not(.btn-app),
.compare-bar button:not(.btn-app),
.compare-bar a:not(.btn-app) {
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
button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
/* 比較工具列在商品前保留實際高度，捲動時跟隨導覽列。 */
.compare-bar {
  position: sticky;
  top: var(--dock-top);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
  padding: 4px 8px;
  background: var(--card-bg-solid);
  border: 1px solid var(--bd);
  border-inline-start: 3px solid var(--pri);
  border-radius: 14px;
  box-shadow: 0 4px 12px rgb(18 14 9 / 7%);
  z-index: 6;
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
  padding: 8px;
  border: 1px solid var(--bd-solid);
  border-radius: 8px;
  background: var(--card-bg-solid);
}
.selection-empty {
  margin-bottom: 12px;
}
.selection-item small {
  display: block;
  color: var(--txt-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.selection-description {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  font-weight: 700;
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
.selection-dock-enter-active,
.selection-dock-leave-active {
  transition:
    opacity var(--motion-duration-fast) var(--motion-ease-out),
    translate var(--transition);
}
.selection-dock-leave-active {
  pointer-events: none;
}
/* 頁首已無法再往上捲，讓商品跟著工具列平順收合。 */
@media (prefers-reduced-motion: no-preference) {
  .compare-bar.collapse-at-top.selection-dock-leave-active {
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-out),
      margin-bottom var(--transition);
  }
  .compare-bar.collapse-at-top.selection-dock-leave-to {
    margin-bottom: calc(-1 * var(--selection-dock-height));
  }
}
.selection-dock-enter-from,
.selection-dock-leave-to {
  opacity: 0;
  translate: 0 4px;
}
.compare-bar :is(button, a) {
  min-width: var(--control-min-height);
  white-space: normal;
  overflow-wrap: anywhere;
}
.shop-modal button:focus-visible,
.compare-bar :is(button, a):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .shop-modal,
  .shop-modal::backdrop,
  .shop-modal > :is(.filter-dialog-shell, .selection-shell) {
    transition: none;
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
.compare-bar-selection {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  column-gap: 14px;
  margin-right: auto;
  min-width: 0;
}
.compare-bar-items {
  grid-column: 2;
  grid-row: 1 / 3;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.compare-bar-label:not(:has(+ .compare-bar-limit)) {
  grid-row: 1 / 3;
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
.compare-bar-item {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 0 0 0 6px;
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
  flex: 0 0 var(--control-min-height);
  background: transparent;
  font-size: 18px;
  line-height: 1;
}
@media (min-width: 768px) {
  .compare-bar > :is(button, a) {
    flex-shrink: 0;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .compare-bar-item > button:hover {
    color: var(--pri);
    background: color-mix(in srgb, var(--pri) 8%, transparent);
  }
}
@media (max-width: 767px) {
  .compare-bar {
    padding: 4px;
    gap: 4px;
    justify-content: center;
  }
  .compare-bar :is(button, a) {
    min-height: 44px;
    font-size: 13px;
    padding-inline: 8px;
  }
  .shop-page-wrapper {
    --dock-top: env(safe-area-inset-top, 0px);
  }
  .shop-page-wrapper :deep(.catalog-card :is(a, button)) {
    scroll-margin-bottom: calc(var(--mobile-nav-height, 62px) + 8px);
  }
  .has-selection .inventory-controls {
    position: static;
  }
  /* 手機逐筆移除與清空集中在管理面板，保留整列購物操作。 */
  .compare-bar .compare-bar-selection,
  .compare-bar .dock-clear {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .compare-bar {
    box-shadow: none;
  }
}
</style>
<style scoped>
.market-species,
.end,
.catalog-page .ui-segments {
  font: 500 16px/1.5 var(--font-body-zh);
  text-align: left;
}
.catalog-page {
  --mist: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  padding-top: 8px;
  color: var(--txt);
}
.market-head,
.rail,
.inventory-controls,
.search-filter-row,
.catalog-options,
.catalog-summary,
.end,
.selected-conditions {
  display: flex;
  gap: 12px;
  align-items: center;
}
.market-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 12px;
  margin-bottom: 4px;
}
.catalog-sidebar {
  grid-column: 1 / -1;
  min-width: 0;
}
.catalog-sidebar summary {
  display: none;
  min-height: var(--control-min-height);
  color: var(--pri);
  font-weight: 650;
  cursor: pointer;
}
.market-head > div:first-child {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
}
.catalog-breadcrumb {
  padding-right: 16px;
  border-right: 1px solid var(--bd);
}
.market-species {
  align-items: center;
  gap: 12px;
}
.back {
  gap: 4px;
  color: var(--txt-muted);
  font-size: 14px;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  min-height: var(--control-min-height);
}
.market-head h1 {
  margin: 0 !important;
}
.catalog-category-nav {
  display: flex;
  overflow: auto;
  gap: 8px;
  padding: 4px 2px;
  flex: 1;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
}
.catalog-category-nav button {
  flex: none;
  display: flex;
  align-items: center;
  text-align: left;
  gap: 12px;
  padding: 5px 13px 5px 5px;
  background: var(--mist);
  border: 1px solid transparent;
  border-radius: 18px;
  color: var(--txt);
  scroll-snap-align: start;
  font-weight: 650;
  font-size: 15px;
}
.catalog-category-nav button[aria-current] {
  border-color: var(--pri);
  background: color-mix(in srgb, var(--pri) 8%, var(--bg-dark));
}
.catalog-category-nav :deep(img) {
  width: 44px;
  height: 44px;
  object-fit: cover;
  border-radius: 12px;
}
.catalog-category-nav small {
  display: block;
  color: var(--txt-muted);
  margin-top: 3px;
  font-weight: 450;
}
.rail > .btn-app {
  flex: none;
}
/* 僅清單頁解除通用玻璃面板與內容區重複的上下留白。 */
#main-content .catalog-page .shop-catalog-stage {
  margin-block: 0 !important;
  padding-block: 0 !important;
}
#main-content .catalog-page .catalog-toolbar {
  background: var(--card-bg-solid);
  padding: 6px 0;
  border: 0;
  border-bottom: 1px solid var(--bd);
  border-radius: 0;
  box-shadow: none;
  backdrop-filter: none;
  margin-block: 0;
  flex-wrap: wrap;
  scroll-margin-top: calc(var(--dock-top) + 8px);
}
.inventory-controls select {
  min-width: 0;
  border-radius: 12px;
  background: var(--card-bg-solid);
  color: var(--txt);
  padding: 0 12px;
  border: 1px solid var(--bd);
  height: 44px;
  font-size: 14px;
}
.search-filter-row {
  flex: 1 1 240px;
  max-width: 620px;
  min-width: 0;
}
.catalog-search {
  flex: 1;
  width: 0;
}
.catalog-options {
  margin-left: auto;
}
.catalog-selection {
  order: 3;
  flex-basis: 100%;
}
.desktop-shop-filters,
.shop-empty-state,
.end {
  padding: 24px;
  background: var(--mist);
  border-radius: 20px;
  margin-top: 18px;
}
.selected-conditions {
  flex-wrap: wrap;
  margin-top: 10px;
}
.selected-conditions button:not(.btn-app) {
  border: 1px solid var(--bd);
  border-radius: 30px;
  background: var(--mist);
  color: var(--txt);
  padding: 10px 14px;
}
.catalog-summary {
  font-size: 14px;
  margin: 2px 0 6px;
}
.catalog-summary span + span,
.note,
.end p {
  color: var(--txt-muted);
}
.catalog-summary button {
  margin-left: auto;
}
.note {
  font-size: 13px;
  margin: 0;
  padding-left: 12px;
  border-left: 1px solid var(--bd);
}
.catalog-page .photo-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 22px 16px;
}
.catalog-page .large .photo-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.end {
  margin-top: 32px;
  flex-wrap: wrap;
}
.end div {
  margin-right: auto;
}
.end small {
  color: var(--pri);
  font-weight: 700;
  letter-spacing: 0.13em;
}
.end h2 {
  margin: 6px 0;
  font: 700 24px/1.4 var(--font-heading-zh);
}
.end p {
  margin: 0;
  font-size: 14px;
}
.load-more {
  display: flex;
  margin: 24px auto;
}
/* 寬螢幕把結果資訊放在操作區同一列，篩選表單仍使用整行。 */
@media (min-width: 1251px) {
  .catalog-page :deep(.catalog-card .details) {
    padding-block: 10px 8px;
    gap: 4px;
  }
  .shop-catalog-stage {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 20px;
  }
  .shop-catalog-stage > * {
    grid-column: 1 / -1;
    min-width: 0;
  }
  #main-content .catalog-page .inventory-controls {
    grid-area: 1 / 1;
    margin-bottom: 8px;
    border-bottom: 0;
  }
  .catalog-summary {
    grid-area: 1 / 2;
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 2px 8px;
    margin: 0 0 8px;
    padding-left: 18px;
    border-left: 1px solid var(--bd);
    align-self: center;
  }
  .catalog-summary .note {
    grid-area: 2 / 1 / 3 / 3;
    padding: 0;
    border: 0;
  }
  .catalog-summary button {
    grid-area: 1 / 3 / 3 / 4;
  }
}
@media (max-width: 1250px) {
  .catalog-page .photo-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 980px) {
  .catalog-page .photo-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .catalog-page .large .photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 767px) {
  .market-species {
    display: contents;
  }
  .market-species > a {
    padding-inline: 2px;
    grid-area: 1 / 2;
    justify-self: end;
  }
  .market-species .ui-segments,
  .catalog-shared-species {
    grid-area: 2 / 1;
    justify-self: start;
  }
  .catalog-sidebar:not([open]) {
    grid-area: 2 / 2;
    justify-self: end;
  }
  .catalog-sidebar[open] {
    grid-row: 3;
  }
  .market-head > div:first-child {
    gap: 4px;
  }
  .market-head {
    gap: 2px 4px;
    margin-bottom: 0;
  }
  .catalog-page {
    padding-top: 0;
  }
  .catalog-breadcrumb {
    padding-right: 4px;
  }
  .catalog-sidebar summary {
    display: list-item;
    line-height: 44px;
    padding: 0;
    font-size: 15px;
  }
  .rail > .btn-app {
    display: none;
  }
  .inventory-controls {
    position: sticky;
    top: var(--dock-top);
    z-index: 5;
    background: var(--card-bg-solid);
    margin-top: 0;
    gap: 4px;
  }
  .search-filter-row {
    flex-basis: 100%;
    max-width: none;
  }
  .catalog-options,
  .search-filter-row {
    width: 100%;
    gap: 6px;
    justify-content: space-between;
  }
  .catalog-options .btn-app,
  .catalog-options select {
    padding-inline: 6px;
    font-size: 13px;
  }
  .inventory-controls .catalog-options select,
  .inventory-controls .catalog-search {
    font-size: 16px;
  }
  .catalog-summary {
    font-size: 13px;
    gap: 6px;
    flex-wrap: wrap;
  }
  .note {
    order: 1;
    flex-basis: 100%;
    padding-left: 0;
    border: 0;
    font-size: 13px;
  }
  .catalog-page .photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 10px;
  }
  .catalog-page .large .photo-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .end {
    padding: 18px;
    gap: 6px;
  }
  .end div {
    margin-bottom: 8px;
  }
}
</style>
