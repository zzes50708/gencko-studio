<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { formatAnimalSex } from '~/utils/incubation-sex'
import { computed, onMounted, ref } from 'vue'
import { useHead, useAsyncData, useSupabaseClient } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { breederFallbackHtml } from '~/utils/catalog-fallback'

const store = useMainStore()
const supabase = useSupabaseClient()

// SSR：抓取自留種群（給 schema 用）
const { data: ssrBreeders } = await useAsyncData('breeders-list-seo-v1', async () => {
  try {
    const { data, error } = await supabase
      .from('site_public_animals')
      .select('id, species, morph, genes, gender_type, gender_value, birthday, image_url, status')
      .eq('status', 'SelfKeep')
    if (error || !data) return []
    return data.map((a) => ({
      ID: a.id,
      Species: a.species,
      Morph: a.morph,
      Genes: Array.isArray(a.genes) ? a.genes : [],
      GenderType: a.gender_type,
      GenderValue: a.gender_value,
      Birthday: a.birthday,
      ImageURL: a.image_url
    }))
  } catch (e) {
    console.error('[breeders SSR] fetch failed:', e?.message)
    return []
  }
})

// 物種切換（使用本地 ref，store 中未定義 breeder_sp，直接寫入 store 不具響應性）
const breederSp = ref('豹紋守宮')
const breederFallback = computed(() =>
  breederFallbackHtml(
    (ssrBreeders.value || []).map((item) => ({ ...item, Sex: formatAnimalSex(item) }))
  )
)
const breederKeyword = ref('')
const failedPhotos = ref(new Set())
const markPhotoFailed = (id) => {
  failedPhotos.value = new Set([...failedPhotos.value, id])
}
const retryPhoto = (id) => {
  const next = new Set(failedPhotos.value)
  next.delete(id)
  failedPhotos.value = next
}

onMounted(() => {
  store.ensureInventoryLoaded()
})

// 只在鍵盤焦點靠近固定導覽時移動視窗，觸控點按不改變閱讀位置。
function revealFocus({ target }) {
  if (!target.matches(':focus-visible')) return
  const control = target.closest('label') || target
  control.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

const selectedGene = ref('')
const population = computed(() =>
  store.inv.filter((i) => i.Species === breederSp.value && i.Status === 'SelfKeep')
)
const popularGenes = computed(() => {
  const counts = new Map()
  for (const animal of population.value) {
    for (const gene of new Set(animal.Genes || [])) {
      if (gene) counts.set(gene, (counts.get(gene) || 0) + 1)
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6)
})
function resetSearch() {
  selectedGene.value = ''
  breederKeyword.value = ''
}
// 切換物種
const selectBreederSp = (species) => {
  if (species !== breederSp.value) resetSearch()
  breederSp.value = species
}

// 種群展示列表：不分種公種母；依「熱門 → 售價高到低」排序（不顯示排序 UI）
const breedersList = computed(() => {
  return population.value
    .filter((i) => !selectedGene.value || i.Genes?.includes(selectedGene.value))
    .filter((i) =>
      [i.ID, i.Morph, ...(i.Genes || [])]
        .join(' ')
        .toLowerCase()
        .includes(breederKeyword.value.trim().toLowerCase())
    )
    .slice()
    .sort((a, b) => {
      const hotA = a.IsHot ? 1 : 0
      const hotB = b.IsHot ? 1 : 0
      if (hotA !== hotB) return hotB - hotA
      const priceA = Number(a.ListingPrice) || 0
      const priceB = Number(b.ListingPrice) || 0
      if (priceA !== priceB) return priceB - priceA
      const imgA = a.ImageURL ? 1 : 0
      const imgB = b.ImageURL ? 1 : 0
      return imgB - imgA
    })
})

const breedersUrl = 'https://www.genckobreeding.com/breeders'
const breedersImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
const breedersPublisher = {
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

const breedersListLd = computed(() => {
  const list = ssrBreeders.value || []
  if (!list.length) return null
  return {
    '@type': 'ItemList',
    '@id': `${breedersUrl}#list`,
    name: 'Gencko Breeding Studio 自留種群',
    numberOfItems: list.length,
    itemListElement: list.map((a, idx) => {
      const geneStr = (a.Genes || []).join('、')
      return {
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'Thing',
          '@id': `${breedersUrl}#breeder-${a.ID}`,
          name: a.Morph,
          description: `${a.Species} ${a.Morph}${a.GenderType ? '（' + formatAnimalSex(a) + '）' : ''}${geneStr ? '，基因：' + geneStr : ''}`,
          ...(a.ImageURL ? { image: getCleanUrl(a.ImageURL) } : {}),
          additionalProperty: [
            { '@type': 'PropertyValue', name: '物種', value: a.Species },
            ...(a.GenderType
              ? [{ '@type': 'PropertyValue', name: '性別', value: formatAnimalSex(a) }]
              : []),
            ...(geneStr ? [{ '@type': 'PropertyValue', name: '基因組合', value: geneStr }] : []),
            ...(a.Birthday ? [{ '@type': 'PropertyValue', name: '出生日', value: a.Birthday }] : [])
          ]
        }
      }
    })
  }
})

const breedersBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/breeders'], item: breedersUrl }
  ]
}

const breedersWebPageLd = computed(() => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  '@id': breedersUrl,
  url: breedersUrl,
  name: 'Gencko 種群展示｜豹紋守宮與肥尾守宮選育種公種母',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: breedersImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['h1']
  },
  publisher: breedersPublisher,
  about: breedersPublisher,
  mentions: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
  ...(breedersListLd.value ? { mainEntity: breedersListLd.value } : {})
}))

useHead({
  title: 'Gencko 種群展示｜豹紋守宮與肥尾守宮選育種公種母',
  meta: [
    {
      name: 'description',
      content:
        'Gencko Studio 自留種群展示。完整收錄工作室選育種公母或自留子代，是了解 Gencko 選育血統與未來子代規劃的窗口。'
    },
    {
      name: 'keywords',
      content: '守宮種群, 豹紋守宮種公, 豹紋守宮種母, 肥尾守宮種公, 守宮繁育血統, Gencko 選育'
    },
    // Open Graph
    { property: 'og:title', content: 'Gencko 種群展示｜豹紋守宮與肥尾守宮選育種公種母' },
    {
      property: 'og:description',
      content: 'Gencko Studio 自留種群展示，完整收錄工作室選育種公母或自留子代。'
    },
    { property: 'og:image', content: breedersImg },
    { property: 'og:image:alt', content: 'Gencko 種群展示 - 豹紋守宮與肥尾守宮選育種公種母' },
    { property: 'og:url', content: breedersUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: 'Gencko 種群展示｜豹紋守宮與肥尾守宮選育種公種母' },
    {
      name: 'twitter:description',
      content: 'Gencko Studio 自留種群展示，完整收錄工作室選育種公母或自留子代。'
    },
    { name: 'twitter:image', content: breedersImg }
  ],
  link: [{ rel: 'canonical', href: breedersUrl }],
  script: computed(() => [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(breedersWebPageLd.value) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(breedersBreadcrumbLd) }
  ])
})
</script>

<template>
  <div class="site-document-page breeders-page-wrapper collection" @focusin="revealFocus">
    <header class="archive-header">
      <div class="archive-title">
        <p class="archive-label">GENCKO　/　BREEDING ARCHIVE</p>
        <h1>核心種群</h1>
        <span class="result" role="status">
          <template v-if="store.inventoryLoaded || population.length">
            <span class="sr-only">{{ breederSp }}</span>
            {{ breedersList.length }} 隻
          </template>
        </span>
      </div>
      <div class="controls">
        <div
          class="ui-segments"
          role="group"
          aria-label="選擇展示物種"
          :style="{ '--selected': breederSp === '豹紋守宮' ? 0 : 1 }"
        >
          <button
            v-for="sp in ['豹紋守宮', '肥尾守宮']"
            :key="sp"
            type="button"
            class="segment"
            :class="{ active: breederSp === sp }"
            :aria-pressed="breederSp === sp"
            @click="selectBreederSp(sp)"
          >
            {{ sp }}
          </button>
        </div>
        <label class="search">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
          <input
            v-model="breederKeyword"
            type="search"
            aria-label="搜尋種群品系、基因或編號"
            placeholder="搜尋品系、基因或編號"
          />
        </label>
      </div>
    </header>
    <section class="breeders-directory-stage" aria-labelledby="breeders-directory-title">
      <noscript v-if="breederFallback" v-html="breederFallback" />
      <h2 id="breeders-directory-title" class="sr-only">{{ breederSp }}精選種群</h2>
      <div class="filters">
        <div v-if="popularGenes.length" class="choices" role="group" aria-label="常見基因">
          <button
            v-for="[gene, count] in popularGenes"
            :key="gene"
            type="button"
            class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
            :aria-pressed="selectedGene === gene"
            @click="selectedGene = selectedGene === gene ? '' : gene"
          >
            {{ gene }}
            <small>{{ count }}</small>
          </button>
        </div>
        <button
          v-if="breederKeyword || selectedGene"
          type="button"
          class="btn-app btn-app--text btn-app--sm"
          @click="resetSearch"
        >
          清除篩選
        </button>
      </div>
      <div
        v-if="!store.inventoryLoaded && !store.dataError && breedersList.length === 0"
        class="breeders-empty-state"
        role="status"
      >
        <span>LOADING COLLECTION</span>
        <h3>正在載入種群資料</h3>
        <p>正在取得最新個體資料，請稍候。</p>
      </div>

      <div
        v-else-if="store.dataError && breedersList.length === 0"
        class="breeders-empty-state"
        role="status"
      >
        <span>CONNECTION INTERRUPTED</span>
        <h3>種群資料載入失敗</h3>
        <p>連線暫時中斷，請重新載入資料。</p>
        <div>
          <button
            type="button"
            class="btn-app btn-app--primary btn-app--md"
            @click="store.loadDataFromAPI"
          >
            重新載入
          </button>
        </div>
      </div>

      <div v-else-if="breedersList.length === 0" class="breeders-empty-state" role="status">
        <span>ARCHIVE UPDATING</span>
        <h3>
          {{ breederKeyword || selectedGene ? '沒有符合搜尋的種群' : '此物種目前尚無公開種群。' }}
        </h3>
        <div>
          <NuxtLink no-prefetch to="/shop" class="btn-app btn-app--secondary btn-app--sm">
            瀏覽在售個體
          </NuxtLink>
          <NuxtLink no-prefetch to="/genes" class="btn-app btn-app--secondary btn-app--sm">
            基因圖鑑
          </NuxtLink>
        </div>
      </div>

      <div class="photo-grid" v-else>
        <article
          v-for="(i, index) in breedersList"
          :key="i.ID"
          :id="`breeder-${i.ID}`"
          class="breeder-photo-card"
        >
          <div v-if="i.ImageURL && !failedPhotos.has(i.ID)" class="breeder-photo-observation">
            <PhotoLens :src="getCleanUrl(i.ImageURL, 1600)">
              <img
                :src="getCleanUrl(i.ImageURL, 600)"
                :alt="`${i.Morph} 種群（${i.ID}）`"
                class="breeder-photo"
                @error="markPhotoFailed(i.ID)"
                :loading="index < 4 ? 'eager' : 'lazy'"
                :fetchpriority="index === 0 ? 'high' : 'auto'"
                decoding="async"
              />
            </PhotoLens>
          </div>
          <div
            v-else
            class="breeder-photo breeder-photo--empty"
            :role="failedPhotos.has(i.ID) ? 'group' : 'img'"
            :aria-label="`${i.Morph} 無圖片`"
          >
            <span>{{ failedPhotos.has(i.ID) ? '照片載入失敗' : '無圖片' }}</span>
            <button
              class="btn-app btn-app--secondary btn-app--sm"
              v-if="failedPhotos.has(i.ID)"
              type="button"
              @click="retryPhoto(i.ID)"
            >
              重試照片
            </button>
          </div>
          <div class="breeder-caption">
            <div class="record">
              <small>{{ i.ID }}</small>
              <span v-if="i.GenderType">{{ formatAnimalSex(i) }}</span>
            </div>
            <h3 class="breeder-morph">{{ i.Morph }}</h3>
            <p v-if="i.Genes?.length && i.Genes.join('、') !== i.Morph">
              {{ i.Genes.join(' · ') }}
            </p>
          </div>
        </article>
      </div>
    </section>
    <footer class="next">
      <div>
        <p class="archive-label">GENCKO　/　GENETICS</p>
        <h2>探索種群的遺傳特徵</h2>
      </div>
      <div>
        <NuxtLink no-prefetch to="/genes" class="btn-app btn-app--secondary">基因圖鑑</NuxtLink>
        <NuxtLink no-prefetch to="/calculator" class="btn-app btn-app--primary">
          基因計算機
        </NuxtLink>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.collection {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  padding-block: var(--site-page-top-space) 16px;
  color: var(--txt);
}
.archive-header,
.controls,
.filters,
.result,
.choices,
.next,
.next > div:last-child,
.record,
.search {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.archive-header,
.filters,
.next,
.record {
  justify-content: space-between;
}
.archive-label,
.breeders-empty-state > span {
  font: 700 12px/1.5 var(--font-body-zh);
  letter-spacing: 0.14em;
  color: var(--pri);
  margin: 0 0 6px;
}
.collection :is(a, button, .search) {
  scroll-margin-block: 76px calc(var(--mobile-nav-height, 0px) + 12px);
}
.archive-title {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  column-gap: 12px;
}
.archive-title .archive-label {
  grid-column: 1 / -1;
  margin-bottom: 2px;
}
.archive-header h1 {
  margin: 0 !important;
  line-height: 1.25 !important;
}
.controls .ui-segments {
  font-size: 16px;
  width: 246px;
}
.search {
  background: var(--soft);
  border-radius: 40px;
  padding-inline: 16px;
  width: clamp(264px, 24vw, 450px);
  flex-wrap: nowrap;
}
.search:focus-within {
  outline: 2px solid var(--pri);
}
.search svg {
  width: 20px;
  color: var(--txt-muted);
}
.search input {
  background: transparent;
  border: 0;
  outline: none;
  color: var(--txt);
  font: inherit;
  font-size: 16px;
  min-width: 0;
  flex: 1;
  height: 48px;
  padding: 0;
}
.filters {
  margin: 8px 0 12px;
  gap: 4px;
}
.filters:empty {
  display: none;
}
.filters > button {
  margin-inline-start: auto;
}
.choices {
  gap: 4px;
}
.choices small,
.result,
.breeder-caption p {
  font-size: 14px;
  color: var(--txt-muted);
}
.result {
  color: var(--txt);
  font-weight: 700;
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.photo-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
#main-content .collection .photo-grid {
  gap: 18px clamp(12px, 1.2vw, 22px);
}
#main-content .collection .breeders-directory-stage .breeder-photo-card {
  background: transparent;
  border: 0;
  box-shadow: none;
  padding: 0;
  min-width: 0;
  border-radius: 0;
  overflow-wrap: anywhere;
  scroll-margin-top: 100px;
}
.breeder-photo-observation,
.breeder-photo {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  background: var(--soft);
  border-radius: 20px;
  overflow: hidden;
}
.breeder-photo--empty,
.breeders-empty-state {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 10px;
  color: var(--txt-muted);
}
.breeders-empty-state {
  padding: clamp(16px, 3vw, 36px) 0;
  text-align: center;
}
.breeders-empty-state :is(h3, p, span) {
  margin: 0;
}
.breeders-empty-state > div {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
#main-content .collection .breeder-caption {
  padding: 8px 2px 0;
}
.record {
  font-size: 14px;
  gap: 4px;
  color: var(--txt-muted);
}
.record small {
  font: 700 13px/1.4 var(--font-body-zh);
  letter-spacing: 0.07em;
  color: var(--pri);
}
.breeder-caption .breeder-morph,
.next h2 {
  font: 700 clamp(18px, 1.4vw, 26px)/1.4 var(--font-heading-zh);
  margin: 3px 0 0;
  color: var(--txt);
}
.breeder-caption p {
  margin: 3px 0 0;
  line-height: 1.6;
}
.next {
  background: var(--soft);
  padding: clamp(12px, 1.4vw, 24px);
  margin-top: 20px;
  border-radius: 22px;
}
@media (min-width: 1700px) {
  .photo-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}
@media (max-width: 1050px) {
  .photo-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 767px) {
  .photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  #main-content .collection .photo-grid {
    gap: 14px 10px;
  }
  .archive-header {
    gap: 6px;
  }
  .archive-title {
    width: 100%;
  }
  .collection :is(a, button, .search) {
    scroll-margin-top: 10px;
  }
  .controls,
  .controls .ui-segments,
  .search {
    width: 100%;
  }
  .controls {
    gap: 8px;
  }
  .breeder-photo-observation,
  .breeder-photo {
    border-radius: 14px;
  }
  #main-content .collection .breeder-caption {
    padding: 6px 0 0;
  }
  .record,
  .record small,
  .breeder-caption p {
    font-size: 13px;
  }
  .filters {
    margin: 6px 0 10px;
  }
  .choices {
    gap: 2px;
  }
  .breeder-caption .breeder-morph {
    font-size: 16px;
  }
  .next {
    gap: 8px;
    margin-top: 14px;
  }
  .next > div:last-child {
    gap: 6px;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .breeder-caption {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .breeder-photo-card:hover .breeder-caption {
    transform: translateX(5px);
  }
}
</style>
