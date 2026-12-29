<script setup>
import { computed, onMounted } from 'vue'
import { SHOP_CATEGORY_LABELS } from '~/utils/shop-category-labels'
import { useMainStore } from '~/stores/useMainStore'
import { buildShopCategories } from '~/utils/shop-categories'
import { getCleanUrl } from '~/utils/image'
import { absUrl } from '~/utils/site-constants'
import {
  getBreadcrumb,
  getBreadcrumbForPath,
  getSocialMeta,
  getWebPage,
  GECKO_TAXONS
} from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { catalogFallbackHtml, catalogSchema } from '~/utils/catalog-fallback'
import { publicAnimalPrice } from '~/utils/featured-animal'
const store = useMainStore()
const published = await useShopCollections()
const client = useSupabaseClient()
const speciesNames = ['豹紋守宮', '肥尾守宮']
const species = useState('shop-entry-species', () => '豹紋守宮')
const onlyFavorites = useState('shop-only-favorites', () => false)
const onlyHistory = useState('shop-only-history', () => false)
const {
  data: initialItems,
  error,
  refresh
} = await useAsyncData('shop-entry-inventory', async () => {
  const { data, error } = await client
    .from('site_public_animals')
    .select('id,species,morph,genes,image_url,status,tags,listing_price')
    .in('status', ['ForSale', 'Reserved', 'Auction', 'Sold', 'SelfKeep'])
  if (error) throw error
  return (data || []).map((item) => ({
    ID: item.id,
    Species: item.species,
    Morph: item.morph,
    Genes: item.genes,
    Tags: item.tags,
    ImageURL: item.image_url,
    ListingPrice: item.status === 'ForSale' ? publicAnimalPrice(item) : null,
    Status: item.status
  }))
})
const inventory = computed(() => (store.inventoryLoaded ? store.inv : initialItems.value || []))
const hideCatalogPrice = useCatalogPriceVisibility()
const catalogFallback = computed(() =>
  catalogFallbackHtml(
    (initialItems.value || []).filter((item) => item.Status === 'ForSale'),
    speciesNames,
    !error.value,
    hideCatalogPrice.value
  )
)
const categories = computed(() =>
  buildShopCategories(
    inventory.value,
    species.value,
    published.document.value.groups,
    published.document.value.covers
  )
)
const indexOpen = useState('shop-entry-index-open', () => false)
const orderedCategories = computed(() =>
  [...categories.value].sort(
    (a, b) =>
      Number(['all', 'featured'].includes(b.id)) - Number(['all', 'featured'].includes(a.id)) ||
      Number(b.count > 0) - Number(a.count > 0)
  )
)
const total = computed(() => categories.value.find((item) => item.id === 'all')?.count || 0)
const catalogLink = (id) => ({
  path: '/shop/all',
  query: {
    sp: species.value,
    ...(id === 'all' ? {} : { group: id })
  }
})
onMounted(() => {
  store.ensureInventoryLoaded()
  onlyFavorites.value = false
  onlyHistory.value = false
  store.displayLimit = 20
})
const title = '豹紋守宮與肥尾守宮選購｜依品系看照片與價格'
const description =
  '依物種與品系瀏覽守宮實拍照片，查看個體編號、基因、價格及目前供應狀態。選好個體後，可用編號向工作室確認近況與交付方式。'
const url = absUrl('/shop')
useHead(() => ({
  title,
  meta: [
    { name: 'description', content: description },
    ...getSocialMeta({ title, description, url })
  ],
  link: [{ rel: 'canonical', href: url }],
  script: [
    {
      ...getWebPage({
        type: 'CollectionPage',
        url,
        name: title,
        about: GECKO_TAXONS,
        mainEntity: catalogSchema(inventory.value, speciesNames, hideCatalogPrice.value)
      }),
      description
    },
    getBreadcrumb(getBreadcrumbForPath('/shop'))
  ].map((item) => ({ type: 'application/ld+json', innerHTML: serializeJsonLd(item) }))
}))
</script>
<template>
  <div
    class="site-document-page collection-entry"
    data-scroll-page="/shop"
    data-scroll-ready="true"
  >
    <header class="collection-header">
      <div class="collection-title">
        <p class="collection-eyebrow">THE GECKO COLLECTION</p>
        <h1>依品系選購</h1>
      </div>
      <div class="collection-toolbar">
        <div
          class="collection-species ui-segments"
          :style="{ '--selected': speciesNames.indexOf(species) }"
          role="group"
          aria-label="選擇物種"
        >
          <button
            v-for="name in speciesNames"
            :key="name"
            type="button"
            :aria-pressed="species === name"
            @click="species = name"
          >
            {{ name }}
          </button>
        </div>
        <span class="collection-count" role="status">{{ total }} 隻個體</span>
        <button
          class="collection-toggle btn-app btn-app--text btn-app--sm"
          type="button"
          aria-controls="collection-index"
          :aria-expanded="indexOpen"
          @click="indexOpen = !indexOpen"
        >
          品系索引
          <span aria-hidden="true">{{ indexOpen ? '−' : '＋' }}</span>
        </button>
      </div>
      <NuxtLink
        no-prefetch
        :to="catalogLink('all')"
        class="collection-all btn-app btn-app--primary btn-app--sm"
      >
        瀏覽全部個體
        <span aria-hidden="true">↗</span>
      </NuxtLink>
    </header>
    <noscript v-if="catalogFallback" v-html="catalogFallback" />
    <p v-if="published.error.value" role="alert" class="collection-empty">
      分類設定暫時無法更新。
      <button class="btn-app btn-app--secondary" type="button" @click="published.refresh()">
        重新載入分類
      </button>
    </p>
    <div v-if="error && !inventory.length" class="collection-empty" role="alert">
      <p>分類資料暫時無法載入。</p>
      <button class="btn-app btn-app--secondary" type="button" @click="refresh()">重新載入</button>
    </div>
    <div v-else-if="!total" class="collection-empty" role="status">
      <p>{{ store.loading ? '正在整理目前的個體…' : '這個物種目前暫無上架個體。' }}</p>
      <NuxtLink class="btn-app btn-app--secondary" no-prefetch :to="catalogLink('all')">
        查看個體清單
      </NuxtLink>
    </div>
    <div class="collection-layout">
      <nav id="collection-index" aria-label="品系索引" :class="{ expanded: indexOpen }">
        <p class="index-title">品系索引</p>
        <NuxtLink
          v-for="category in orderedCategories"
          :key="category.id"
          no-prefetch
          class="ui-press"
          :to="catalogLink(category.id)"
        >
          <span>{{ SHOP_CATEGORY_LABELS[category.id] || category.label }}</span>
          <span>{{ category.count }} 隻</span>
        </NuxtLink>
      </nav>
      <div class="collection-grid">
        <NuxtLink
          v-for="(category, index) in orderedCategories"
          :key="species + category.id"
          no-prefetch
          :to="catalogLink(category.id)"
          class="collection-tile ui-card"
          :aria-label="`${species}・${category.label}（${category.count} 隻）`"
        >
          <div class="collection-photo">
            <ArticleImage
              :loading="index < 4 ? 'eager' : 'lazy'"
              sizes="(max-width: 1023px) 46vw, 22vw"
              :src="category.image ? getCleanUrl(category.image, 900) : undefined"
              :alt="`${category.label}個體範例`"
              empty-text="分類照片尚未提供"
            />
          </div>
          <div class="collection-caption">
            <h2>{{ SHOP_CATEGORY_LABELS[category.id] || category.label }}</h2>
            <span class="collection-direction" aria-hidden="true">↗</span>
            <span v-if="SHOP_CATEGORY_LABELS[category.id]" class="collection-name">
              {{ category.label }}
            </span>
            <span class="collection-stock" :class="{ available: category.count }">
              {{ category.count ? `${category.count} 隻個體` : '目前沒有供售個體' }}
            </span>
          </div>
        </NuxtLink>
      </div>
    </div>
    <footer class="collection-footnote">
      <p>同一個體可能出現在不同品系分類。照片為現有個體，發色請以最新紀錄為準。</p>
      <NuxtLink class="btn-app btn-app--ghost" no-prefetch to="/buying-guide">
        購買流程
        <span aria-hidden="true">↗</span>
      </NuxtLink>
    </footer>
  </div>
</template>
<style scoped>
.collection-entry {
  padding-top: var(--site-page-top-space);
  padding-bottom: 24px;
}
.collection-header {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--bd);
}
.collection-eyebrow {
  margin: 0;
  color: var(--pri);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  line-height: 1.2;
}
.collection-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
}
.collection-species {
  font-size: 16px;
}
.collection-count,
.collection-stock {
  font-size: 13px;
  color: var(--txt-muted);
  font-variant-numeric: tabular-nums;
}
.collection-toggle {
  display: none;
}
.collection-layout {
  display: grid;
  grid-template-columns: clamp(200px, 16vw, 280px) minmax(0, 1fr);
  gap: clamp(16px, 1.6vw, 32px);
  align-items: start;
}
#collection-index {
  position: sticky;
  top: calc(var(--site-nav-height, 64px) + 12px);
  max-height: calc(100dvh - var(--site-nav-height, 64px) - 32px);
  overflow-y: auto;
  padding: 4px 8px;
  border-inline-start: 2px solid var(--pri);
  background: var(--card-bg-solid);
  scroll-padding-block: 6px;
}
.index-title {
  font: 700 18px/1.4 var(--font-heading-zh);
  margin: 4px 8px 8px;
}
#collection-index a {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
  padding: 6px 8px;
  min-height: 44px;
  color: var(--txt);
  text-decoration: none;
  font-size: 15px;
  overflow-wrap: anywhere;
  border-top: 1px solid var(--bd);
}
#collection-index a span:last-child {
  white-space: nowrap;
  color: var(--txt-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.collection-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.collection-tile {
  min-width: 0;
  color: var(--txt);
  text-decoration: none;
  display: flex;
  flex-direction: column;
  scroll-margin-block: 84px;
}
.collection-photo {
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 12px;
  background: color-mix(in srgb, var(--txt) 5%, var(--card-bg-solid));
}
.collection-photo :deep(img),
.collection-photo :deep(.article-image-fallback) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.collection-caption {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 2px 6px;
  padding: 7px 2px;
  border-bottom: 1px solid var(--bd);
  overflow-wrap: anywhere;
  flex: 1;
}
.collection-caption h2 {
  font: 650 17px/1.3 var(--font-body-zh);
  margin: 0;
}
.collection-direction {
  justify-self: end;
  font: 20px/1 var(--font-body-zh);
  color: var(--pri);
}
.collection-name {
  font-size: 13px;
  line-height: 1.35;
  color: var(--txt-muted);
}
.collection-stock {
  justify-self: end;
  line-height: 1.4;
  white-space: nowrap;
}
.collection-stock.available {
  color: var(--pri);
  font-weight: 650;
}
.collection-stock:not(.available),
.collection-direction + .collection-stock {
  grid-column: 1 / -1;
  justify-self: start;
  white-space: normal;
}
.collection-footnote,
.collection-empty {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  color: var(--txt-muted);
  margin: 10px 0;
  font-size: 14px;
  line-height: 1.55;
}
.collection-footnote p,
.collection-empty p {
  margin: 0;
}
.collection-entry :is(a, button):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
#collection-index a:focus-visible {
  outline-offset: -2px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .collection-tile:hover h2,
  #collection-index a:hover {
    color: var(--pri);
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .collection-photo :deep(img) {
    transition: transform var(--motion-duration-scene) var(--motion-ease-out);
  }
  .collection-direction {
    transition: transform var(--motion-duration-ui) var(--motion-ease-out);
  }
  .collection-tile:hover .collection-photo :deep(img) {
    transform: scale(1.035);
  }
  .collection-tile:hover .collection-direction {
    transform: translate(2px, -2px);
  }
}
@media (max-width: 1023px) {
  .collection-layout {
    display: block;
  }
  .collection-header {
    grid-template-columns: 1fr auto;
    gap: 0 6px;
    padding-bottom: 4px;
    margin-bottom: 8px;
  }
  .collection-toolbar {
    grid-column: 1 / -1;
    grid-row: 2;
    gap: 8px;
    justify-content: space-between;
  }
  .collection-toggle {
    display: inline-flex;
  }
  .collection-toggle,
  .collection-all,
  .collection-species button {
    min-height: 44px;
  }
  .collection-grid,
  #collection-index.expanded {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  #collection-index {
    display: none;
    position: static;
    max-height: none;
    overflow: visible;
    margin-bottom: 12px;
  }
  #collection-index.expanded {
    gap: 0 10px;
  }
  .index-title {
    display: none;
  }
  #collection-index a {
    padding-inline: 0;
    font-size: 14px;
  }
}
@media (max-width: 539px) {
  .collection-eyebrow {
    letter-spacing: 0.04em;
    font-size: 10px;
  }
  .collection-species {
    font-size: 14px;
  }
  .collection-caption {
    padding: 6px 0;
    gap: 2px 4px;
  }
  .collection-caption h2 {
    font-size: 15px;
  }
  .collection-name,
  .collection-stock {
    font-size: 12px;
  }
  .collection-count {
    font-size: 12px;
    white-space: nowrap;
  }
  .collection-toolbar {
    flex-wrap: wrap;
    gap: 2px;
  }
  .collection-toggle {
    padding-inline: 4px;
  }
  .collection-stock {
    grid-column: 1 / -1;
    justify-self: start;
  }
}
@media (max-width: 359px) {
  .collection-header {
    column-gap: 2px;
  }
  .collection-eyebrow {
    letter-spacing: normal;
  }
  .collection-grid {
    gap: 10px;
  }
  .collection-all {
    padding-inline: 8px;
  }
  #collection-index.expanded {
    grid-template-columns: 1fr;
  }
}
</style>
