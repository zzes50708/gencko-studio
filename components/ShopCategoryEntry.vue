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
      <p class="collection-eyebrow">THE GECKO COLLECTION</p>
      <h1>依品系選購</h1>
      <NuxtLink
        no-prefetch
        :to="catalogLink('all')"
        class="collection-all btn-app btn-app--primary"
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
    </div>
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
    <div class="collection-grid">
      <NuxtLink
        v-for="category in [...categories].sort(
          (a, b) =>
            Number(['all', 'featured'].includes(b.id)) -
              Number(['all', 'featured'].includes(a.id)) ||
            Number(b.count > 0) - Number(a.count > 0)
        )"
        :key="species + category.id"
        no-prefetch
        :to="catalogLink(category.id)"
        class="collection-tile ui-card"
        :aria-label="`${species}・${category.label}（${category.count} 隻）`"
      >
        <div class="collection-photo">
          <ArticleImage
            :src="category.image ? getCleanUrl(category.image, 900) : undefined"
            :alt="`${category.label}個體範例`"
            empty-text="分類照片尚未提供"
          />
        </div>
        <div class="collection-caption">
          <div>
            <h2>{{ SHOP_CATEGORY_LABELS[category.id] || category.label }}</h2>
            <span v-if="SHOP_CATEGORY_LABELS[category.id]">{{ category.label }} ·</span>
            <span>{{ category.count ? `${category.count} 隻個體` : '目前沒有供售個體' }}</span>
          </div>
          <span class="collection-direction" aria-hidden="true">↗</span>
        </div>
      </NuxtLink>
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
  padding-bottom: 48px;
}
.collection-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 16px;
  position: relative;
  padding: 10px 0 8px;
  border-bottom: 1px solid var(--bd);
}
.collection-eyebrow {
  font-size: 11px;
  letter-spacing: 0.16em;
  color: var(--pri);
  font-weight: 700;
  margin: 0;
  line-height: 1.2;
  grid-column: 1;
}
.collection-header h1 {
  margin: 0;
  line-height: 1.12;
  grid-column: 1;
  font-family: var(--font-heading-zh);
}
.collection-all {
  grid-column: 2;
  grid-row: 1 / 3;
  align-self: center;
}
.collection-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 4px 0;
}
.collection-species {
  font-size: 16px;
}
.collection-count {
  color: var(--txt-muted);
  font-size: 13px;
  white-space: nowrap;
}
.collection-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px 16px;
}
.collection-tile {
  color: var(--txt);
  min-width: 0;
  text-decoration: none;
}
.collection-photo {
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--card-bg);
  border-radius: 3px;
}
.collection-photo :deep(img),
.collection-photo :deep(.article-image-fallback) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transition: transform var(--motion-duration-scene) var(--motion-ease-out);
}
.collection-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--bd);
}
.collection-caption h2 {
  font: 650 15px/1.25 var(--font-body-zh);
  margin: 0 0 1px;
  overflow-wrap: anywhere;
}
.collection-caption div > span {
  color: var(--txt-muted);
  font-size: 12px;
  line-height: 1.2;
}
.collection-direction {
  font-size: 22px;
  transition: transform var(--motion-duration-ui) var(--motion-ease-out);
}
.collection-footnote {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 16px;
  margin-top: 14px;
  color: var(--txt-muted);
  font-size: 12px;
  line-height: 1.35;
}
.collection-footnote p {
  margin: 0;
}
.collection-footnote {
  align-items: center;
}
.collection-empty {
  padding: 50px 0;
  color: var(--txt-muted);
}
.collection-empty :is(button, a) {
  min-height: 44px;
  padding: 10px;
}
.collection-entry :is(a, button):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 4px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .collection-tile:hover .collection-photo :deep(img) {
    transform: scale(1.035);
  }
  .collection-tile:hover .collection-direction {
    transform: translate(2px, -2px);
  }
  .collection-tile:hover h2 {
    color: var(--pri);
  }
}
@media (max-width: 1023px) {
  .collection-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 539px) {
  .collection-header {
    grid-template-columns: minmax(0, 1fr);
    padding: 6px 0 4px;
  }
  .collection-all {
    grid-column: 1;
    grid-row: auto;
    justify-self: start;
    min-height: 44px;
  }
  .collection-grid {
    gap: 12px;
  }
  .collection-caption {
    padding: 5px 0;
    gap: 6px;
  }
  .collection-caption h2 {
    font-size: 15px;
  }
  .collection-toolbar {
    gap: 8px;
    padding: 2px 0;
  }
  .collection-species {
    font-size: 14px;
  }
  .collection-species button {
    min-height: 44px;
  }
  .collection-count {
    font-size: 11px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .collection-photo :deep(img),
  .collection-direction {
    transition: none;
    transform: none !important;
  }
}
@media (max-width: 767px), (hover: none), (pointer: coarse) {
  .collection-all,
  .collection-species button {
    min-height: 44px;
  }
}
</style>
