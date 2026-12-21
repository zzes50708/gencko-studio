<script setup>
import { basicReadingList } from '~/utils/basic-reading'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { computed, ref, watch } from 'vue'
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { GENES_DB } from '~/utils/genes-db'
import { GENE_ALIASES, geneMatchesQuery } from '~/utils/gene-reference'

const store = useMainStore()
// 與詞條詳情沿用同一批校訂資料，首份 HTML 即可閱讀摘要。
await useAsyncData('gene-directory-ready', async () => {
  await store.loadPageData('/genes')
  return true
})

// 綁定全域的物種選擇狀態，讓使用者切換頁面回來時能記住最後選擇的物種
const geneSpecies = computed({
  get: () => store.geneSpecies || '豹紋守宮',
  set: (val) => {
    store.geneSpecies = val
  }
})

const geneQuery = useState('gene-library-query', () => '')
const geneType = ref('全部')
const geneTypes = computed(() => Object.keys(GENES_DB[geneSpecies.value]))
watch(geneSpecies, () => {
  geneType.value = '全部'
})
function resetGeneFilters() {
  geneQuery.value = ''
  geneType.value = '全部'
}
const normalizedGeneQuery = computed(() => geneQuery.value.trim().toLocaleLowerCase('zh-TW'))
const filteredGeneGroups = computed(() => {
  const query = normalizedGeneQuery.value
  return Object.fromEntries(
    Object.entries(GENES_DB[geneSpecies.value])
      .filter(([category]) => geneType.value === '全部' || category === geneType.value)
      .map(([category, names]) => [
        category,
        query ? names.filter((name) => geneMatchesQuery(name, query)) : names
      ])
      .filter(([, names]) => names.length)
  )
})
const filteredGeneCount = computed(() =>
  Object.values(filteredGeneGroups.value).reduce((total, names) => total + names.length, 0)
)

const allGeneNames = computed(() => {
  const names = []
  for (const species of Object.values(GENES_DB)) {
    for (const list of Object.values(species)) {
      names.push(...list)
    }
  }
  return [...new Set(names)]
})

const genesUrl = 'https://www.genckobreeding.com/genes'
const genesImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'

const toolHubLinks = [
  { label: '基因計算機', to: '/calculator' },
  { label: '找特寵醫院', to: '/hospital' }
]
const genesPublisher = {
  '@type': 'Organization',
  name: 'Gencko Breeding Studio',
  alternateName: ['Gencko Studio'],
  url: 'https://www.genckobreeding.com',
  logo: {
    '@type': 'ImageObject',
    url: 'https://cdn.jsdelivr.net/gh/zzes50708/gencko-assets@main/img/11.png',
    width: 512,
    height: 512
  },
  sameAs: [
    'https://www.instagram.com/gencko_breeding',
    'https://www.facebook.com/profile.php?id=61579393505049',
    'https://line.me/R/ti/p/@219abdzn'
  ]
}

// DefinedTermSet：守宮基因辭典（GEO 核心 — 讓 LLM 把本站當作「守宮基因」的權威定義來源）
const definedTermSetLd = computed(() => ({
  '@type': 'DefinedTermSet',
  '@id': `${genesUrl}#termset`,
  name: 'Gencko 守宮基因辭典',
  description:
    '完整收錄豹紋守宮（Eublepharis macularius）與肥尾守宮（Hemitheconyx caudicinctus）的色彩、花紋、體型與血統基因詞條，依遺傳模式分類。',
  url: genesUrl,
  inLanguage: 'zh-TW',
  publisher: genesPublisher,
  hasDefinedTerm: allGeneNames.value.map((name) => ({
    '@type': 'DefinedTerm',
    '@id': `https://www.genckobreeding.com/genes/${encodeURIComponent(name)}#term`,
    name: name,
    url: `https://www.genckobreeding.com/genes/${encodeURIComponent(name)}`,
    inDefinedTermSet: { '@id': `${genesUrl}#termset` }
  }))
}))

// ItemList of DefinedTerm（依分類依序列出，提供順序語意）
const itemListLd = computed(() => {
  const all = []
  let pos = 0
  for (const species of Object.keys(GENES_DB)) {
    for (const [mode, list] of Object.entries(GENES_DB[species])) {
      for (const name of list) {
        pos += 1
        all.push({
          '@type': 'ListItem',
          position: pos,
          url: `https://www.genckobreeding.com/genes/${encodeURIComponent(name)}`,
          name: `${name}（${species} - ${mode}）`
        })
      }
    }
  }
  return {
    '@type': 'ItemList',
    '@id': `${genesUrl}#list`,
    name: 'Gencko 守宮基因詞條列表',
    numberOfItems: all.length,
    itemListElement: all
  }
})

const genesBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/genes'], item: genesUrl }
  ]
}

const genesWebPageLd = computed(() => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  '@id': genesUrl,
  url: genesUrl,
  name: '守宮基因圖鑑｜豹紋守宮與肥尾守宮完整基因辭典',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: genesImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['h1']
  },
  publisher: genesPublisher,
  about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
  mainEntity: definedTermSetLd.value,
  hasPart: [itemListLd.value]
}))

useHead({
  title: '守宮基因圖鑑｜豹紋守宮與肥尾守宮完整基因辭典',
  meta: [
    {
      name: 'description',
      content:
        'GENCKO 基因圖鑑依物種和遺傳模式整理豹紋守宮與肥尾守宮的品系。可搜尋名稱或別名，再用基因計算機推算子代表現。'
    },
    {
      name: 'keywords',
      content:
        '守宮基因圖鑑, 豹紋守宮基因, 肥尾守宮基因, 守宮品系, morph, 白化, 雪花, 共顯性, 隱性遺傳'
    },
    // Open Graph
    { property: 'og:title', content: '守宮基因圖鑑｜豹紋守宮與肥尾守宮完整基因辭典' },
    {
      property: 'og:description',
      content:
        '完整收錄豹紋守宮與肥尾守宮的基因詞條，依顯性、隱性、共顯性、多遺傳分類，每筆附特徵說明與選育注意事項。'
    },
    { property: 'og:image', content: genesImg },
    { property: 'og:image:alt', content: 'Gencko 守宮基因圖鑑' },
    { property: 'og:url', content: genesUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '守宮基因圖鑑｜豹紋守宮與肥尾守宮完整基因辭典' },
    {
      name: 'twitter:description',
      content:
        '完整收錄豹紋守宮與肥尾守宮的基因詞條，依顯性、隱性、共顯性、多遺傳分類，每筆附特徵說明與選育注意事項。'
    },
    { name: 'twitter:image', content: genesImg }
  ],
  link: [{ rel: 'canonical', href: genesUrl }],
  script: computed(() => [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(genesWebPageLd.value) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(genesBreadcrumbLd) }
  ])
})

const records = computed(() => new Map(store.genePages.map((page) => [page.Name, page])))
const showNotes = ref(true)
const terms = {
  顯性: 'Dominant',
  隱性: 'Recessive',
  共顯性: 'Co-dominant',
  多遺傳: 'Polygenic'
}
const geneAlias = (name) => GENE_ALIASES[name]?.find((alias) => /^[A-Za-z].{2,}/.test(alias))
const summaryFor = (name) =>
  records.value
    .get(name)
    ?.Brief?.replace(/<[^>]+>/g, ' ')
    .trim()
const basicDirectory = computed(() =>
  Object.entries(GENES_DB)
    .filter(([species]) => species !== geneSpecies.value)
    .map(([species, groups]) => basicReadingList(species + '基因圖鑑',
      Object.values(groups).flat().map(name => ({
        label: name, href: '/genes/' + encodeURIComponent(name), detail: summaryFor(name)
      }))
    )).join('')
)

</script>

<template>
  <div class="site-document-page atlas" data-scroll-page="/genes" data-scroll-ready="true">
    <header class="atlas-head">
      <div>
        <p class="eyebrow">GENCKO　/　GENETICS</p>
        <h1>守宮基因圖鑑</h1>
      </div>

      <nav class="atlas-links" aria-label="基因與工具快速入口">
        <NuxtLink
          no-prefetch
          v-for="item in toolHubLinks"
          :key="item.to"
          :to="item.to"
          class="tool-hub-card btn-app btn-app--sm"
          :class="item.to === '/calculator' ? 'btn-app--primary' : 'btn-app--secondary'"
        >
          {{ item.label }}
          <span aria-hidden="true">↗</span>
        </NuxtLink>
      </nav>
    </header>

    <section id="gene-library" class="finder" aria-label="基因詞條篩選">
      <div class="ui-segments" :style="{ '--selected': geneSpecies === '豹紋守宮' ? 0 : 1 }">
        <button
          type="button"
          class="segment"
          :class="{ active: geneSpecies === '豹紋守宮' }"
          :aria-pressed="geneSpecies === '豹紋守宮'"
          @click="geneSpecies = '豹紋守宮'"
        >
          豹紋守宮
        </button>
        <button
          type="button"
          class="segment"
          :class="{ active: geneSpecies === '肥尾守宮' }"
          :aria-pressed="geneSpecies === '肥尾守宮'"
          @click="geneSpecies = '肥尾守宮'"
        >
          肥尾守宮
        </button>
      </div>
      <label class="gene-search">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        >
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
        <input
          v-model="geneQuery"
          type="search"
          aria-label="搜尋基因詞條"
          placeholder="搜尋中文、英文或別名"
        />
      </label>
      <div class="gene-result-count" aria-live="polite">共 {{ filteredGeneCount }} 筆</div>
      <div class="type-row" role="group" aria-label="遺傳類型">
        <button
          class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
          v-for="type in ['全部', ...geneTypes]"
          :key="type"
          type="button"
          :aria-pressed="geneType === type"
          @click="geneType = type"
        >
          {{ type }}
        </button>
        <button
          v-if="geneQuery || geneType !== '全部'"
          type="button"
          class="gene-reset btn-app btn-app--text btn-app--sm"
          aria-label="重設圖鑑篩選"
          @click="resetGeneFilters"
        >
          重設
        </button>
      </div>
      <button
        type="button"
        class="note-mode btn-app btn-app--sm btn-app--secondary"
        :aria-pressed="showNotes"
        @click="showNotes = !showNotes"
      >
        {{ showNotes ? '精簡列表' : '顯示摘要' }}
      </button>
    </section>
    <div class="genes-content" :class="{ compact: !showNotes }">
      <div v-for="(list, cat) in filteredGeneGroups" :key="cat" class="gene-section">
        <div class="group-head">
          <svg
            class="symbol"
            viewBox="0 0 52 52"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <g v-if="cat === '多遺傳'">
              <circle
                v-for="n in 9"
                :key="n"
                :cx="10 + ((n - 1) % 3) * 16"
                :cy="10 + Math.floor((n - 1) / 3) * 16"
                :r="2 + n * 0.48"
                fill="currentColor"
                stroke="none"
              />
            </g>
            <g v-else>
              <circle
                cx="18"
                cy="26"
                r="15"
                :fill="cat === '隱性' ? 'none' : 'currentColor'"
                fill-opacity=".28"
              />
              <circle
                cx="34"
                cy="26"
                r="15"
                :fill="cat === '共顯性' ? 'currentColor' : 'none'"
                fill-opacity=".28"
              />
              <path
                v-if="cat === '隱性'"
                d="M26 13a15 15 0 0 1 0 26 15 15 0 0 1 0-26"
                fill="currentColor"
              />
            </g>
          </svg>
          <div>
            <h2>{{ cat }}</h2>
            <small>{{ terms[cat] }}</small>
          </div>
          <span>{{ list.length }} 筆</span>
        </div>
        <div class="gene-btn-grid">
          <NuxtLink
            no-prefetch
            v-for="g in list"
            :key="g"
            :to="`/genes/${encodeURIComponent(g)}`"
            class="gene-btn-item ui-card"
          >
            <div class="term">
              <span class="g-name">{{ g }}</span>
              <span class="g-arrow" aria-hidden="true">↗</span>
            </div>
            <small v-if="geneAlias(g)">{{ geneAlias(g) }}</small>
            <p v-if="showNotes && summaryFor(g)">{{ summaryFor(g) }}</p>
          </NuxtLink>
        </div>
      </div>
      <div v-if="filteredGeneCount === 0" class="gene-empty">
        <strong>找不到符合的基因詞條</strong>
        <span>請調整關鍵字，或切換物種後再查詢。</span>
        <button type="button" class="btn-app btn-app--secondary" @click="resetGeneFilters">
          清除條件
        </button>
      </div>
    </div>
    <noscript v-if="basicDirectory" v-html="basicDirectory" />
    <div class="continue">
      <div>
        <p class="eyebrow">GENCKO　/　PAIRING</p>
        <h2>配對機率取決於親代基因型。</h2>
      </div>
      <NuxtLink no-prefetch to="/calculator" class="btn-app btn-app--primary">
        試算配對機率 ↗
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.atlas {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  color: var(--txt);
  padding-block: clamp(18px, 2.1vw, 42px) 36px;
}
.atlas-head,
.atlas-links,
.type-row,
.term,
.group-head,
.continue,
.gene-empty,
.gene-search {
  display: flex;
  align-items: center;
  gap: 12px;
}
.atlas-head,
.term,
.continue {
  justify-content: space-between;
  flex-wrap: wrap;
}
.eyebrow {
  font: 700 12px/1.5 var(--font-body-zh);
  letter-spacing: 0.14em;
  color: var(--pri);
  margin: 0 0 6px;
}
#main-content .atlas-head h1 {
  margin: 0 !important;
}
.finder {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 14px 18px;
  align-items: center;
  margin-block: 24px 16px;
}
.gene-search {
  background: var(--soft);
  padding-inline: 16px;
  border-radius: 14px;
  color: var(--txt-muted);
}
.gene-search:focus-within {
  outline: 2px solid var(--pri);
}
.gene-search input {
  background-color: transparent !important;
  width: 100%;
  min-width: 0;
  min-height: 48px;
  color: var(--txt);
  font-size: 16px;
  border: 0;
  background: transparent;
  padding: 0;
  outline: none;
}
.gene-result-count {
  font-size: 15px;
  font-weight: 650;
  justify-self: center;
  font-variant-numeric: tabular-nums;
}
.type-row {
  grid-column: 1/3;
  flex-wrap: wrap;
  gap: 8px;
}
.type-row [aria-pressed='true'] {
  color: var(--pri);
  box-shadow: inset 0 0 0 1px var(--pri);
}
#main-content .atlas .gene-section {
  display: grid;
  grid-template-columns: clamp(165px, 15vw, 260px) minmax(0, 1fr);
  align-items: start;
  gap: 20px;
  padding: 26px 0;
  border-top: 1px solid var(--bd);
  margin: 0;
}
.group-head {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 12px;
}
.symbol {
  width: 48px;
  height: 48px;
  color: var(--pri);
}
.group-head span {
  grid-column: 2;
  font-size: 14px;
  color: var(--txt-muted);
}
.group-head h2,
.continue h2 {
  margin: 0;
  font: 700 clamp(23px, 1.8vw, 34px)/1.35 var(--font-heading-zh);
}
.atlas small {
  font-size: 14px;
  color: var(--txt-muted);
  display: block;
  line-height: 1.4;
  margin-top: 4px;
}
.gene-btn-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
#main-content .atlas .gene-btn-item {
  display: block;
  background: var(--soft);
  border: 1px solid transparent;
  border-radius: 18px;
  text-decoration: none;
  color: inherit;
  padding: 18px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.term {
  font-weight: 700;
  font-size: clamp(18px, 1.35vw, 25px);
  line-height: 1.35;
  gap: 4px;
  flex-wrap: nowrap;
}
.g-arrow {
  color: var(--pri);
  font-size: 18px;
}
.gene-btn-item p {
  font-size: 14px;
  line-height: 1.65;
  margin: 12px 0 0;
  color: var(--txt-muted);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
#main-content .atlas .compact .gene-btn-item {
  padding: 12px 15px;
}
.continue {
  background: var(--soft);
  border-radius: 22px;
  padding: clamp(20px, 2vw, 40px);
  margin-top: 16px;
}
.gene-empty {
  flex-wrap: wrap;
  justify-content: center;
  min-height: 240px;
  padding-block: 28px;
}
@media (prefers-reduced-motion: no-preference) {
  .gene-section {
    animation: open-group var(--motion-duration-ui) var(--motion-ease-out);
  }
  @keyframes open-group {
    from {
      opacity: 0.5;
      translate: 0 6px;
    }
  }
  .g-arrow {
    transition: translate var(--ui-settle) var(--ui-spring);
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  #main-content .atlas .gene-btn-item:hover {
    border-color: var(--pri);
  }
  .gene-btn-item:hover .g-arrow {
    translate: 2px -2px;
  }
}
@media (max-width: 1150px) {
  .gene-btn-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 930px) {
  #main-content .atlas .gene-section {
    grid-template-columns: 1fr;
  }
  .group-head {
    display: flex;
  }
  .group-head span {
    margin-left: auto;
  }
}
@media (max-width: 767px) {
  .finder {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 12px;
    margin: 20px 0;
  }
  .gene-result-count {
    grid-row: 3;
    grid-column: 1;
    justify-self: start;
  }
  .finder .ui-segments {
    grid-column: 1/-1;
  }
  .gene-search,
  .type-row {
    grid-column: 1/-1;
  }
  .note-mode {
    grid-column: 2;
    grid-row: 3;
    justify-self: end;
  }
  .type-row {
    grid-row: 4;
    gap: 5px;
  }
  .type-row button {
    padding-inline: 9px;
    font-size: 13px;
  }
  .gene-btn-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  #main-content .atlas .gene-btn-item {
    padding: 14px 12px;
    border-radius: 15px;
  }
  .atlas small {
    font-size: 13px;
  }
  .group-head > div {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .symbol {
    width: 36px;
    height: 36px;
  }
  #main-content .atlas .gene-section {
    padding-block: 18px;
    gap: 14px;
  }
  .gene-btn-item p {
    font-size: 13px;
    margin-top: 8px;
  }
  .term {
    font-size: 17px;
  }
  #main-content .atlas-links .tool-hub-card {
    justify-content: center;
    padding-inline: 10px !important;
  }
  .atlas-links {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .finder .ui-segments {
    font-size: 14px;
  }
}
</style>
