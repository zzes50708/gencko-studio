<script setup>
import { HABITAT_SIZES, habitatLayout } from '~/utils/habitat-parts'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { ref, computed, onMounted } from 'vue'
import { useHead, useAsyncData } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import {
  ENV_ITEMS,
  CARE_SPECIES,
  TEMP_GRADIENT,
  FEED_FREQ,
  FEED_SIZE_GUIDANCE,
  FEEDERS,
  SUPPLEMENTS,
  SUPPLEMENT_WARN,
  SHED_GUIDANCE,
  BREEDING_NOTES,
  BREEDING_RELATED,
  DANGERS
} from '~/utils/care'

const store = useMainStore()
const router = useRouter()
// 指南本身使用文章清單，直接進站與從其他頁面進入必須取得相同內容。
await useAsyncData('published-articles-ready', async () => {
  await store.loadArticles()
  return true
})

// JSON-LD：HowTo①「如何設置守宮飼養環境」（步驟取自 ENV_ITEMS）
const howToEnvLd = {
  '@context': 'https://schema.org',
  '@type': 'HowTo',
  '@id': 'https://www.genckobreeding.com/care#howto-env',
  name: '如何為豹紋守宮設置飼養環境',
  description: '從飼養箱、底材到躲避處，準備豹紋守宮的基礎環境。',
  image: [
    'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
  ],
  supply: ENV_ITEMS.map((e) => ({ '@type': 'HowToSupply', name: e.title })),
  step: ENV_ITEMS.map((e, idx) => ({
    '@type': 'HowToStep',
    position: idx + 1,
    name: e.title,
    text: `規格：${e.spec}。${e.body}${e.warn ? ' ' + e.warn : ''}${e.note ? ' ' + e.note : ''}`,
    url: `https://www.genckobreeding.com/care#env-${e.id}`
  }))
}

// JSON-LD：HowTo②「依年齡的餵食頻率」（步驟取自 FEED_FREQ）
const howToFeedLd = {
  '@context': 'https://schema.org',
  '@type': 'HowTo',
  '@id': 'https://www.genckobreeding.com/care#howto-feed',
  name: '豹紋守宮餵食頻率指南：依年齡階段調整',
  description: '按年齡查看豹紋守宮餵食的參考頻率與份量，並依體況調整。',
  image: [
    'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
  ],
  step: FEED_FREQ.map((row, idx) => ({
    '@type': 'HowToStep',
    position: idx + 1,
    name: row.age,
    text: `頻率：${row.freq}；份量：${row.qty}；主食：${row.menu}。${FEED_SIZE_GUIDANCE}`
  }))
}

const breadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    {
      '@type': 'ListItem',
      position: 2,
      name: SITE_NAV_LABELS['/care'],
      item: 'https://www.genckobreeding.com/care'
    }
  ]
}

// JSON-LD：Article（整頁視為長文教學，給 LLM 吃 articleBody）
const articleBodyText = [
  `守宮飼養指南完整收錄環境配置、溫度梯度、餵食與營養、補充品劑量、繁殖預備與照護警示。`,
  `豹紋守宮環境配置：${ENV_ITEMS.map((e) => `${e.title}（${e.spec}）`).join('；')}。`,
  `豹紋守宮溫度梯度：熱區底材表面 ${TEMP_GRADIENT.hot.range}、冷區空氣 ${TEMP_GRADIENT.cold.range}；過渡區 ${TEMP_GRADIENT.middle.range} 為示意；${TEMP_GRADIENT.nightMin}。`,
  `豹紋守宮濕度：${CARE_SPECIES.leopard.humidity}`,
  `豹紋守宮餵食頻率：${FEED_FREQ.map((f) => `${f.age} - ${f.freq}，${f.qty}，主食 ${f.menu}`).join('；')}。`,
  `補充品：${SUPPLEMENTS.map((s) => `${s.name}（純鈣粉（不含 D3）${s.juvenile}／D3 與綜合維生素 ${s.adult}）`).join('；')}。${SUPPLEMENT_WARN}`,
  `照護警示：${DANGERS.map((d) => `${d.title}（${d.consequence}）`).join('；')}。`
].join(' ')

// JSON-LD：WebPage 包覆（Article 為 mainEntity，HowTo 為 hasPart）
const webPageLd = computed(() => {
  const hasPart = [howToEnvLd, howToFeedLd]
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': 'https://www.genckobreeding.com/care',
    url: 'https://www.genckobreeding.com/care',
    name: '豹紋守宮飼養指南',
    inLanguage: 'zh-TW',
    isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1', '.supply', '.temperature-study', '.care-howto-title']
    },
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: 'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
    },
    mainEntity: {
      '@type': 'Article',
      '@id': 'https://www.genckobreeding.com/care#article',
      headline: '豹紋守宮飼養指南：環境、溫濕度、餵食、補充品與照護重點',
      description:
        '豹紋守宮（Eublepharis macularius）完整新手飼養教學：飼養箱、底材、溫度梯度、濕度、餵食頻率、餌料對照、補充品劑量、照護警示。',
      image: [
        'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
      ],
      articleSection: '新手飼養教學',
      articleBody: articleBodyText,
      inLanguage: 'zh-TW',
      about: [TAXON_LEOPARD_GECKO],
      author: {
        '@type': 'Organization',
        name: 'Gencko Breeding Studio',
        alternateName: ['Gencko Studio'],
        url: 'https://www.genckobreeding.com'
      },
      publisher: {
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
    },
    hasPart: hasPart
  }
})

useHead({
  title: '豹紋守宮飼養指南｜環境、溫濕度、餵食、照護重點',
  meta: [
    {
      name: 'description',
      content: '豹紋守宮飼養資料：環境配置、溫度梯度、濕度、餵食頻率、餌料、補充品與照護警示。'
    },
    // Open Graph
    { property: 'og:title', content: '豹紋守宮飼養指南｜環境、溫濕度、餵食、照護重點' },
    {
      property: 'og:description',
      content: '豹紋守宮的環境、溫濕度、餌料、補充品與照護警示。'
    },
    {
      property: 'og:image',
      content:
        'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
    },
    { property: 'og:image:alt', content: '守宮飼養指南 - Gencko Breeding Studio' },
    { property: 'og:url', content: 'https://www.genckobreeding.com/care' },
    { property: 'og:type', content: 'article' },
    { property: 'article:section', content: '新手飼養教學' },
    {
      property: 'article:tag',
      content: '豹紋守宮, 新手飼養, 守宮環境, 溫度梯度, 餵食頻率, 照護警示'
    },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '豹紋守宮飼養指南｜環境、溫濕度、餵食、照護重點' },
    {
      name: 'twitter:description',
      content: '豹紋守宮的環境、溫濕度、餌料、補充品與照護警示。'
    },
    {
      name: 'twitter:image',
      content:
        'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
    }
  ],
  link: [{ rel: 'canonical', href: 'https://www.genckobreeding.com/care' }],
  script: [
    { type: 'application/ld+json', innerHTML: computed(() => serializeJsonLd(webPageLd.value)) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(breadcrumbLd) }
  ]
})

const isRelevant = (a) => !/肥尾|fat[ -]?tail/i.test(a.Title)
const articleById = (id) => store.articlesList?.find((a) => a.ID === id && isRelevant(a)) || null
const breedingRelatedArticles = computed(() => BREEDING_RELATED.map(articleById).filter(Boolean))

const goArticle = (id) => {
  const art = articleById(id)
  if (art) router.push(`/articles/${art.ID}`)
}

const relatedByCategory = computed(() => {
  const groups = { 環境佈置: [], 健康照護: [], 行為與互動: [], 餵食與營養: [] }
  ;(store.articlesList || []).forEach((a) => {
    if (groups[a.Category] && isRelevant(a)) groups[a.Category].push(a)
  })
  return groups
})

// 鍵盤操作時讓完整標籤避開章節列，固定導覽本身不帶動正文捲動。
function revealCareControl(event) {
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
  if (target.closest('.chapter-trail') || !target.matches('a, button, input, [tabindex="0"]'))
    return
  const control = target.closest('label') || target
  control.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

const habitat = ref({ mode: 'starter', size: 'compact', floor: 'paper' })
const controls = [
  { key: 'mode', label: '模式', options: { starter: '新手入門', eco: '造景缸' } },
  {
    key: 'size',
    label: '尺寸',
    options: Object.fromEntries(
      Object.entries(HABITAT_SIZES).map(([key, dims]) => [key, dims.join('×')])
    )
  },
  { key: 'floor', label: '底材', options: { paper: '廚房紙巾', soil: '椰纖土' } }
]
function configure(key, value) {
  if (habitat.value[key] === value) return
  const floor = key === 'mode' ? (value === 'eco' ? 'soil' : 'paper') : habitat.value.floor
  const size = key === 'mode' ? (value === 'eco' ? 'wide' : 'compact') : habitat.value.size
  habitat.value = { ...habitat.value, floor, size, [key]: value }
}

const careRoot = ref(null)
const ambientHumidity = CARE_SPECIES.leopard.humidity.match(/[0-9–]+%/)?.[0]
const checklistItems = ENV_ITEMS.filter((item) => !item.species || item.species === 'leopard')
const environmentItems = computed(() => {
  const layout = habitatLayout(habitat.value)
  const specs = {
    tank: HABITAT_SIZES[habitat.value.size].join(' × ') + ' cm',
    substrate: layout.substrate,
    hides: layout.hides
  }
  return checklistItems.map((item) => ({
    ...item,
    spec: specs[item.id] ?? item.spec,
    body:
      item.id === 'substrate'
        ? layout.descriptions.substrate
        : item.id === 'hides'
          ? '長期飼養要讓守宮在冷熱兩端都能躲藏，並提供局部濕潤的空間。水盆供飲水使用，不能取代濕躲。'
          : item.body
  }))
})
const careChapters = [
  { id: 'env', label: '環境配置' },
  { id: 'food', label: '餵食營養' },
  { id: 'daily', label: '日常照護' },
  { id: 'breeding', label: '繁殖預備' },
  { id: 'related', label: '延伸閱讀' }
]

const checklistReady = ref(false)
onMounted(() => {
  checklistReady.value = true
})
const checkedItems = ref([])
const checklist = [...checklistItems.map((item) => item.id), 'humidity']
const readyCount = computed(() => checkedItems.value.length)
const environmentWarnings = DANGERS.filter((item) => item.id === 'cohab')
const temperatureWarnings = DANGERS.filter((item) => item.id === 'noTherm')
const feedingWarnings = DANGERS.filter((item) => item.id === 'monoDiet')
</script>

<template>
  <div ref="careRoot" class="site-document-page care-page manual" @focusin="revealCareControl">
    <header class="cover">
      <div class="manual-title">
        <div class="field-id">
          <img src="/images/guide/leopard-gecko.webp" width="56" height="56" alt="" />
          <div>
            <strong>GENCKO　/　CARE GUIDE</strong>
            <i lang="la">Eublepharis macularius</i>
          </div>
        </div>
        <h1>
          <span>豹紋守宮</span>
          <span>飼養指南</span>
        </h1>
        <dl class="readings">
          <div>
            <dt>冷區空氣</dt>
            <dd>{{ TEMP_GRADIENT.cold.range }}</dd>
          </div>
          <div>
            <dt>熱區表面</dt>
            <dd>{{ TEMP_GRADIENT.hot.range }}</dd>
          </div>
          <div>
            <dt>箱內濕度</dt>
            <dd>{{ ambientHumidity }}</dd>
          </div>
        </dl>
        <div class="habitat-config">
          <div v-for="row in controls" :key="row.key" class="config-row">
            <strong>
              {{ row.label }}
              <small v-if="row.key === 'size'">cm</small>
            </strong>
            <div
              class="ui-segments"
              role="group"
              :aria-label="'飼養箱' + row.label"
              :style="{ '--selected': Object.keys(row.options).indexOf(habitat[row.key]) }"
            >
              <button
                v-for="(label, key) in row.options"
                :key="key"
                type="button"
                :aria-pressed="habitat[row.key] === key"
                @click="configure(row.key, key)"
              >
                {{ label }}
              </button>
            </div>
          </div>
        </div>
      </div>
      <CareHabitatExplorer id="habitat" :config="habitat" />
      <nav class="shortcuts" data-testid="care-decision-map" aria-label="照護決策入口">
        <NuxtLink
          v-for="[url, name] in [
            ['/start-here', '新手入門'],
            ['/health', '健康評估'],
            ['/hospital', '特寵醫院'],
            ['/articles', '知識文章']
          ]"
          :key="url"
          :to="url"
          class="btn-app btn-app--sm"
          :class="url === '/start-here' ? 'btn-app--primary' : 'btn-app--text'"
          no-prefetch
        >
          {{ name }}
          <span aria-hidden="true">↗</span>
        </NuxtLink>
      </nav>
    </header>
    <div class="care-body">
      <div class="manual-main">
        <ContentChapterTrail :host="careRoot" :chapters="careChapters" label="飼養章節導覽" />
        <section id="env" class="chapter care-anchor" tabindex="-1">
          <h2 class="care-h">環境與溫濕度</h2>
          <div class="checkline">
            <span>環境檢查</span>
            <progress
              :max="checklist.length"
              :value="readyCount"
              aria-label="環境檢查進度"
            ></progress>
            <span aria-live="polite">{{ readyCount }} / {{ checklist.length }}</span>
          </div>
          <div class="supplies">
            <div v-for="e in environmentItems" :id="`env-${e.id}`" :key="e.id" class="supply">
              <label class="care-env-head">
                <input
                  type="checkbox"
                  :disabled="!checklistReady"
                  v-model="checkedItems"
                  :value="e.id"
                  :aria-label="e.title + '已確認'"
                />
                <span class="care-env-title">{{ e.title }}</span>
              </label>
              <div class="spec">{{ e.spec }}</div>
              <div class="care-env-body">{{ e.body }}</div>
              <div v-if="e.warn" class="care-env-warn">{{ e.warn }}</div>
              <div v-if="e.note" class="care-env-note">{{ e.note }}</div>
              <div v-if="e.id === 'tank'" class="care-inline-chips">
                <a
                  class="btn-app btn-app--text btn-app--sm"
                  href="https://www.rspca.org.uk/adviceandwelfare/pets/other/leopardgecko"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  RSPCA ↗
                </a>
                <a
                  class="btn-app btn-app--text btn-app--sm"
                  href="https://www.liverpool.ac.uk/media/livacuk/facultyofhealthandlifesciences/universityveterinarypractice/Leopard%2Cgecko.pdf#page=1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  利物浦大學 ↗
                </a>
              </div>
            </div>
            <div class="supply">
              <label class="care-env-head">
                <input
                  type="checkbox"
                  :disabled="!checklistReady"
                  v-model="checkedItems"
                  :value="'humidity'"
                  aria-label="濕度已確認"
                />
                濕度
              </label>
              <p class="spec">{{ CARE_SPECIES.leopard.humidity }}</p>
              <p class="care-env-note">用濕度計分開量測箱內空氣與濕躲避處，並維持通風。</p>
            </div>
          </div>
          <div class="care-danger-grid">
            <div v-for="d in environmentWarnings" :key="d.id" class="caution">
              <div class="care-danger-head">
                <span class="care-danger-title">{{ d.title }}</span>
              </div>
              <div class="care-danger-consequence">後果：{{ d.consequence }}</div>
              <div class="care-danger-why">{{ d.why }}</div>
            </div>
          </div>

          <div class="care-temp-notes">
            <div class="care-temp-warn">{{ TEMP_GRADIENT.danger }}</div>
            <div v-for="d in temperatureWarnings" :key="d.id" class="caution">
              <strong class="care-danger-title">{{ d.title }}</strong>
              <div class="care-danger-consequence">{{ d.consequence }}</div>
              <div class="care-danger-why">{{ d.why }}</div>
            </div>
          </div>
        </section>
        <section id="food" class="chapter care-anchor" tabindex="-1">
          <h2 class="care-h">餵食與營養</h2>
          <table class="matrix" aria-label="餵食頻率與份量">
            <thead>
              <tr>
                <th scope="col">年齡</th>
                <th scope="col">頻率</th>
                <th scope="col">份量</th>
                <th scope="col">主食</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in FEED_FREQ" :key="row.age">
                <th scope="row">{{ row.age }}</th>
                <td>{{ row.freq }}</td>
                <td>{{ row.qty }}</td>
                <td>{{ row.menu }}</td>
              </tr>
            </tbody>
          </table>
          <div class="care-mobile-data schedule" aria-label="餵食頻率與份量">
            <section v-for="row in FEED_FREQ" :key="row.age" class="meal">
              <h3>
                <small>年齡</small>
                {{ row.age }}
              </h3>
              <dl>
                <div>
                  <dt>頻率</dt>
                  <dd>{{ row.freq }}</dd>
                </div>
                <div>
                  <dt>份量</dt>
                  <dd>{{ row.qty }}</dd>
                </div>
                <div class="care-data-wide">
                  <dt>主食</dt>
                  <dd>{{ row.menu }}</dd>
                </div>
              </dl>
            </section>
          </div>

          <p>豹紋守宮的餵食量應依餌料大小、體重趨勢及進食反應調整。表中隻數供起始參考。</p>

          <div class="care-feed-rule">{{ FEED_SIZE_GUIDANCE }}</div>

          <h3 class="care-subh">營養補充</h3>
          <p class="care-scope">依產品、餵食與個體條件調整</p>
          <table class="matrix" aria-label="營養補充安排">
            <thead>
              <tr>
                <th scope="col">年齡</th>
                <th scope="col">純鈣粉（不含 D3）</th>
                <th scope="col">D3 與綜合維生素</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in SUPPLEMENTS" :key="item.name">
                <th scope="row">{{ item.name }}</th>
                <td>{{ item.juvenile }}</td>
                <td>{{ item.adult }}</td>
              </tr>
            </tbody>
          </table>
          <div class="care-mobile-data schedule" aria-label="營養補充安排">
            <section v-for="item in SUPPLEMENTS" :key="item.name" class="meal">
              <h3>
                <small>年齡</small>
                {{ item.name }}
              </h3>
              <dl>
                <div>
                  <dt>純鈣粉（不含 D3）</dt>
                  <dd>{{ item.juvenile }}</dd>
                </div>
                <div>
                  <dt>D3 與綜合維生素</dt>
                  <dd>{{ item.adult }}</dd>
                </div>
              </dl>
            </section>
          </div>

          <div class="care-supp-warn">{{ SUPPLEMENT_WARN }}</div>

          <h3 class="care-subh">常見餌料對照</h3>
          <p class="care-scope">依個體接受度調整。</p>
          <div class="feeders">
            <div v-for="f in FEEDERS" :key="f.id" class="feed">
              <div class="care-feeder-head">
                <span class="care-feeder-name">{{ f.name }}</span>
                <span class="care-feeder-tag" :class="f.tag.includes('✅') ? 'is-good' : 'is-warn'">
                  {{ f.tag.replace(/^(✅|⚠️)\s*/, '') }}
                </span>
              </div>
              <div class="care-feeder-stats">
                <span
                  v-for="(level, nutrient) in { 蛋白: f.protein, 脂肪: f.fat, 鈣: f.calcium }"
                  :key="nutrient"
                >
                  {{ nutrient }}
                  <strong>{{ level }}</strong>
                  <i aria-hidden="true">
                    <b
                      v-for="n in 4"
                      :key="n"
                      :class="{ lit: n <= ['低', '中', '高', '極高'].indexOf(level) + 1 }"
                    ></b>
                  </i>
                </span>
              </div>
              <div class="care-feeder-row">
                <span>✓</span>
                {{ f.pros }}
              </div>
              <div class="care-feeder-row">
                <span>✗</span>
                {{ f.cons }}
              </div>
            </div>
          </div>

          <div class="care-danger-grid">
            <div v-for="d in feedingWarnings" :key="d.id" class="caution">
              <div class="care-danger-head">
                <span class="care-danger-title">{{ d.title }}</span>
              </div>
              <div class="care-danger-consequence">後果：{{ d.consequence }}</div>
              <div class="care-danger-why">{{ d.why }}</div>
            </div>
          </div>
        </section>

        <section id="daily" class="chapter care-anchor" tabindex="-1">
          <h2 class="care-h">日常照護</h2>
          <section class="diagnosis" aria-labelledby="care-appetite-title">
            <h3 id="care-appetite-title" class="care-howto-title">守宮拒食判讀四步驟</h3>
            <div class="sequences">
              <div class="sequence">
                <div class="care-howto-no">01</div>
                <div>
                  <strong>排查環境與近期變化</strong>
                  <p>先看溫度、濕度與最近是否有換環境、脫皮、搬動或突然換餌。</p>
                </div>
              </div>
              <div class="sequence">
                <div class="care-howto-no">02</div>
                <div>
                  <strong>體態有沒有掉</strong>
                  <p>
                    尾巴厚度、精神、站姿都還穩，通常可短期觀察；如果正在變瘦，就不要只當成挑食。
                  </p>
                </div>
              </div>
              <div class="sequence">
                <div class="care-howto-no">03</div>
                <div>
                  <strong>排泄與外觀一起看</strong>
                  <p>確認有沒有正常排便、腹脹、眼鼻分泌物，避免漏看消化道或感染問題。</p>
                </div>
              </div>
              <div class="sequence">
                <div class="care-howto-no">04</div>
                <div>
                  <strong>出現警訊就直接就醫</strong>
                  <p>
                    幼體多日不吃、成體拒食合併掉重、拉稀、嘔吐、脫水或呼吸異常時，直接找特寵醫院。
                  </p>
                </div>
              </div>
            </div>
          </section>
          <section class="diagnosis">
            <h3 class="care-howto-title">脫皮卡住</h3>
            <p>先確認濕躲避處微濕且箱內通風。{{ SHED_GUIDANCE }}</p>
          </section>
          <div class="care-action-links">
            <NuxtLink no-prefetch to="/health" class="btn-app btn-app--secondary">
              使用健康評估
            </NuxtLink>
            <NuxtLink no-prefetch to="/hospital" class="btn-app btn-app--text">
              查找特寵醫院 →
            </NuxtLink>
          </div>
        </section>

        <section tabindex="-1" id="breeding" class="chapter">
          <h2 class="care-h">繁殖預備</h2>
          <ol class="care-bullet-list">
            <li v-for="(b, i) in BREEDING_NOTES" :key="i">{{ b }}</li>
          </ol>

          <div class="care-inline-chips">
            <button
              v-for="article in breedingRelatedArticles"
              :key="article.ID"
              type="button"
              class="care-chip btn-app btn-app--text btn-app--sm"
              @click="goArticle(article.ID)"
            >
              → {{ article.Title }}
              <span v-if="article.Status === 'Draft'" class="article-draft-badge">草稿預覽</span>
            </button>
          </div>
        </section>

        <section tabindex="-1" id="related" class="chapter">
          <h2 class="care-h">延伸閱讀</h2>
          <NuxtLink no-prefetch to="/articles" class="btn-app btn-app--secondary btn-app--sm">
            所有文章 ↗
          </NuxtLink>
          <p v-if="store.articlesError" role="alert">
            {{ store.articlesError }}
            <button
              type="button"
              class="care-chip btn-app btn-app--text btn-app--sm"
              @click="store.loadArticles()"
            >
              重新載入文章
            </button>
          </p>
          <div class="reading-groups">
            <div
              v-for="(arts, cat) in relatedByCategory"
              v-show="arts.length"
              :key="cat"
              class="care-related-block"
            >
              <h3 class="care-related-cat">
                {{ cat }}
                <small>{{ arts.length }} 篇</small>
              </h3>
              <div class="care-related-grid">
                <NuxtLink
                  no-prefetch
                  v-for="a in arts"
                  :key="a.ID"
                  :to="`/articles/${a.ID}`"
                  class="care-related-card ui-card"
                >
                  <div class="care-related-title editorial-card-title">
                    <span>{{ a.Title }}</span>
                    <span class="editorial-card-arrow" aria-hidden="true">↗</span>
                  </div>
                  <span v-if="a.Status === 'Draft'" class="article-draft-badge">草稿預覽</span>
                  <div class="care-related-summary">{{ a.Summary }}</div>
                </NuxtLink>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.manual {
  --paper: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  color: var(--txt);
  padding-top: var(--site-page-top-space);
  overflow-wrap: anywhere;
  line-height: 1.7;
  --pad: var(--site-card-pad);
  --section-gap: calc(var(--site-section-pad) + var(--site-section-space));
  --focus-top: calc(88px + env(safe-area-inset-top, 0px));
}
.manual :deep(:is(a, button, label, [tabindex='0'])) {
  scroll-margin-block: var(--focus-top) calc(var(--page-dock-bottom) + 76px);
}
.manual :deep(label:focus-within) {
  outline: 2px solid var(--lens-ink);
  outline-offset: 2px;
}
.cover,
.checkline,
.care-env-head,
.care-feeder-head,
.care-action-links,
.care-inline-chips,
.care-related-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.cover,
.care-feeder-head,
.care-related-title {
  justify-content: space-between;
}
.cover {
  flex-wrap: wrap;
  gap: var(--site-grid-gap);
}
.manual p {
  margin: 4px 0;
}
.rubric,
.care-h::before,
.care-howto-no,
.care-bullet-list li::before {
  font: 700 12px/1.6 var(--font-body-zh);
  letter-spacing: 0.13em;
  color: var(--pri);
}
.cover h1 {
  margin: 5px 0 !important;
  line-height: 1.3 !important;
}
.shortcuts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.shortcuts .btn-app--text span,
.editorial-card-arrow {
  color: var(--pri);
}
.chapter {
  border-top: 1px solid var(--bd);
  margin-top: var(--section-gap);
  padding-top: var(--site-section-space);
}
.manual :is(.chapter, [id]) {
  scroll-margin-top: 90px;
}
.manual .care-h {
  font: 700 clamp(24px, 2.2vw, 40px)/1.4 var(--font-heading-zh);
  margin: 0 0 12px;
  display: flex;
  align-items: center;
  gap: 14px;
}
.care-h::before {
  content: '';
  width: 24px;
  border-bottom: 2px solid var(--pri);
}
.manual h3 {
  font: 700 clamp(19px, 1.5vw, 26px)/1.5 var(--font-heading-zh);
  margin: var(--site-section-space) 0 4px;
}
.care-scope,
.care-env-note,
.care-related-summary,
.care-related-cat small {
  color: var(--txt-muted);
  font-size: 14px;
}
.checkline {
  margin: 0;
  font-size: 15px;
  flex-wrap: wrap;
}
.checkline progress {
  height: 8px;
  width: clamp(68px, 14vw, 280px);
  accent-color: var(--pri);
}
.supplies,
.feeders,
.sequences,
.care-bullet-list,
.care-related-grid,
.climate {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--site-grid-gap);
  margin: var(--site-grid-gap) 0;
}
.supply,
.feed,
.sequence,
.meal,
.care-bullet-list li,
.manual .care-related-card {
  background: var(--paper);
  border-radius: 14px;
  padding: var(--pad);
  min-width: 0;
}
.care-env-head,
.care-feeder-name,
.sequence strong {
  font-weight: 700;
  font-size: 19px;
}
.care-env-head {
  cursor: pointer;
  min-height: 44px;
}
.care-env-head input {
  accent-color: var(--pri);
  height: 22px;
  width: 22px;
  cursor: pointer;
  margin: 0;
}
.supply:has(:checked) {
  box-shadow: inset 0 0 0 2px var(--pri);
}
.spec,
.supply .spec {
  font-weight: 700;
  margin: 4px 0;
  color: var(--lens-ink);
}
.care-env-warn {
  border-top: 1px solid var(--bd);
  padding-top: 8px;
  margin-top: 10px;
  font-size: 15px;
}
.caution,
.manual .care-feed-rule,
.manual .care-supp-warn,
.diagnosis + .diagnosis {
  background: var(--tint);
  border-radius: 16px;
  padding: var(--site-section-pad) var(--pad);
  margin: var(--site-stack-gap) 0;
}
.care-danger-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--lens-ink);
}
.care-danger-consequence {
  font-weight: 650;
}
.climate {
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: var(--section-gap);
  align-items: start;
}
.climate .care-temp-warn {
  background: none;
  padding: 0;
  box-shadow: none;
  border: 0;
}
.matrix {
  width: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0 5px;
}
.matrix th,
.matrix td {
  text-align: left;
  padding: var(--site-section-pad) var(--pad);
}
.matrix thead th {
  font-size: 14px;
  color: var(--txt-muted);
  padding-block: 6px;
}
.matrix tbody :is(th, td) {
  border-bottom: 1px solid var(--bd);
}
.matrix tbody th {
  color: var(--lens-ink);
}

.schedule {
  display: none;
}
.care-feeder-tag {
  font-size: 14px;
  font-weight: 700;
  color: var(--lens-ink);
}
.care-feeder-stats {
  display: flex;
  gap: 14px;
  margin: var(--site-stack-gap) 0;
  font-size: 14px;
}
.care-feeder-stats span {
  flex: 1;
}
.care-feeder-stats i {
  display: flex;
  gap: 3px;
  margin-top: 4px;
}
.care-feeder-stats b {
  background: var(--bd);
  height: 5px;
  border-radius: 5px;
  flex: 1;
}
.care-feeder-stats .lit {
  background: var(--pri);
}
.care-feeder-row {
  display: flex;
  gap: 8px;
  margin-top: 5px;
}
.care-howto-no {
  white-space: nowrap;
  flex-shrink: 0;
  margin-bottom: 4px;
}
.manual .diagnosis {
  margin-bottom: 12px;
}
.diagnosis + .diagnosis h3 {
  margin: 0;
}
.care-action-links,
.care-inline-chips {
  flex-wrap: wrap;
  gap: 6px;
}
.care-bullet-list {
  counter-reset: note;
  list-style: none;
  padding: 0;
  grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr));
}
.care-bullet-list li::before {
  counter-increment: note;
  content: counter(note, decimal-leading-zero);
  display: block;
  margin-bottom: 4px;
}
.care-inline-chips .care-chip {
  white-space: normal;
  text-align: left;
  height: auto;
}
.manual .care-related-card {
  display: block;
  text-decoration: none;
  color: var(--txt);
  border: 0;
  box-shadow: none;
}
.care-related-title {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.5;
  margin-bottom: 4px;
}
.care-related-grid {
  grid-template-columns: repeat(auto-fit, minmax(min(350px, 100%), 1fr));
}
.care-related-cat small {
  margin-left: 8px;
}
#related > .care-h {
  display: inline-flex;
  margin-right: 20px;
}
/* 保留章節與資料順序，將檢查進度和對應標題放在同一行。 */
#main-content .manual .chapter > .care-h {
  margin-block: 0 var(--site-stack-gap) !important;
}
#main-content .manual .care-danger-grid {
  margin-block: var(--site-stack-gap);
}
.care-danger-grid .caution,
.manual .meal h3,
.manual .care-related-cat {
  margin: 0;
}
.manual .care-env-head {
  gap: 8px;
}
.supply .care-env-head {
  display: inline-flex;
  vertical-align: middle;
}
.manual .supply h3 {
  margin-top: 0;
}
.manual .sequence,
.manual .care-bullet-list li {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.manual .sequence p {
  margin: 2px 0 0;
}
.manual .care-bullet-list {
  margin-block: var(--site-stack-gap);
}
.manual .care-bullet-list li::before {
  flex-shrink: 0;
  margin: 0;
}
.manual .reading-groups {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--section-gap);
}
.manual .care-related-grid {
  grid-template-columns: minmax(0, 1fr);
  margin-block: var(--site-stack-gap) 0;
}
.manual .care-related-card {
  padding-block: var(--site-section-pad);
}
@media (min-width: 768px) {
  .manual #env {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: var(--section-gap);
    align-items: center;
  }
  #env > :not(.care-h, .checkline) {
    grid-column: 1 / -1;
  }
  .checkline {
    justify-content: flex-end;
    margin-bottom: var(--site-stack-gap);
  }
  .manual .supplies {
    margin-top: 0;
  }
}
@media (min-width: 1360px) {
  .manual .reading-groups {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    column-gap: var(--site-grid-gap);
  }
}
@media (max-width: 1080px) {
  .supplies,
  .feeders,
  .sequences,
  .care-related-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .shortcuts {
    grid-template-columns: repeat(4, 1fr);
    width: 100%;
  }
  .climate {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 767px) {
  .manual {
    --focus-top: 0px;
    --section-gap: 14px;
    line-height: 1.6;
  }
  .cover {
    gap: var(--site-stack-gap);
  }
  .manual .reading-groups {
    grid-template-columns: minmax(0, 1fr);
  }
  .manual .checkline {
    gap: 8px;
  }
  .checkline progress {
    flex: 1;
    min-width: 40px;
  }
  .shortcuts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .manual :is(.chapter, [id]) {
    scroll-margin-top: 12px;
  }
  .manual .matrix {
    display: none;
  }
  .schedule {
    display: grid;
    gap: var(--site-grid-gap);
    margin: var(--site-stack-gap) 0;
  }
  .meal h3 {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .meal small,
  .meal dt {
    color: var(--txt-muted);
    font-size: 14px;
  }
  .meal dl,
  .meal dd {
    margin: 0;
  }
  .meal dl > div {
    display: grid;
    grid-template-columns: 38% minmax(0, 1fr);
    gap: 8px;
    padding: 3px 0;
    border-top: 1px solid var(--bd);
  }
  .manual .meal {
    padding-block: var(--site-section-pad);
  }
  .manual .meal dl {
    font-size: 0.94rem;
  }
  .manual .care-h {
    font-size: 23px;
  }
  .climate {
    gap: 10px;
  }
  .care-action-links {
    gap: 0;
  }
}
@media (min-width: 500px) and (max-width: 767px) {
  .shortcuts {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 590px) {
  .supplies,
  .feeders,
  .sequences,
  .care-related-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .manual .supply {
    padding-top: 4px;
  }
  .manual .supply .spec {
    margin-top: 0;
  }
  .manual .care-env-head {
    font-size: 1.1rem;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .supply {
    transition: box-shadow var(--motion-duration-ui) var(--motion-ease-out);
  }
}

.manual .cover {
  display: grid;
  grid-template-columns: minmax(320px, 0.84fr) minmax(0, 1.6fr);
  gap: var(--site-grid-gap) clamp(24px, 4vw, 84px);
  grid-template-rows: max-content 1fr;
  align-items: start;
}
.manual-title {
  min-width: 0;
}
.field-id {
  display: flex;
  align-items: center;
  gap: 14px;
}
.field-id img {
  border-radius: 50%;
  object-fit: cover;
}
.field-id strong {
  display: block;
  color: var(--pri);
  letter-spacing: 0.16em;
  font-size: 12px;
}
.field-id i {
  font:
    italic 16px Georgia,
    serif;
  color: var(--txt-muted);
}
.manual .cover h1 {
  --site-page-title-size: clamp(48px, min(5.2vw, 9svh), 92px);
  --site-page-title-line: 1.16;
  padding-block: 6px;
}
.cover h1 span {
  display: block;
}
.cover h1 span:last-child::after {
  content: '';
  display: inline-block;
  width: 0.16em;
  height: 0.16em;
  margin-left: 0.09em;
  border-radius: 50%;
  background: var(--pri);
}
.readings {
  display: flex;
  gap: clamp(13px, 1.65vw, 48px);
  padding: 10px 0;
  margin: 0;
  border-block: 1px solid var(--bd);
}
.readings dt {
  font-size: 14px;
  color: var(--txt-muted);
}
.readings dd {
  font-size: clamp(18px, 1.52vw, 32px);
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  margin: 0;
  letter-spacing: -0.045em;
}
.cover #habitat {
  grid-area: 1 / 2 / 3;
  align-self: start;
  min-width: 0;
}
.manual .shortcuts {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
  align-self: start;
}
.manual :deep(.chapter-trail) {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.manual :deep(.chapter-trail a) {
  justify-content: center;
}
.manual-main {
  counter-reset: chapters;
}
.chapter {
  counter-increment: chapters;
}
.manual .care-h::before {
  content: counter(chapters, decimal-leading-zero);
  font-size: 15px;
  width: auto;
  border: 0;
  align-self: center;
  letter-spacing: 0.04em;
}
.manual :is(.supply, .feed, .sequence, .meal, .care-related-card, .care-bullet-list li) {
  background: var(--bg-dark);
  border: 1px solid var(--bd);
  border-radius: 18px;
}
.manual .supply:has(:checked) {
  background: var(--tint);
  box-shadow: none;
  border-color: var(--pri);
}
.manual .sequence {
  flex-direction: column;
  gap: 4px;
}
.manual .care-howto-no {
  font-size: 22px;
  font-variant-numeric: tabular-nums;
}
.manual .matrix thead th {
  background: var(--paper);
}
.manual .matrix thead th:first-child {
  border-radius: 12px 0 0 12px;
}
.manual .matrix thead th:last-child {
  border-radius: 0 12px 12px 0;
}
@media (max-width: 960px) {
  .manual .cover {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto;
    gap: 8px;
  }
  .cover #habitat {
    grid-area: auto;
  }
  #main-content .manual .cover h1:not(.sr-only) {
    font-size: clamp(29px, 8.5vw, 56px) !important;
    padding-block: 4px;
  }
  .cover h1 span {
    display: inline;
  }
  .field-id {
    gap: 10px;
  }
  .field-id img {
    width: 42px;
    height: 42px;
  }
  .field-id i {
    font-size: 14px;
  }
  .manual-title {
    padding: 0;
  }
  .readings {
    justify-content: space-between;
    padding: 9px 0;
  }
  .readings dt {
    font-size: 13px;
  }
  .readings dd {
    font-size: clamp(17px, 4.6vw, 23px);
  }
  .manual .shortcuts {
    justify-content: space-between;
    gap: 0;
  }
}
@media (max-width: 767px) {
  .manual-title {
    display: contents;
  }
  .cover .readings {
    grid-row: 5;
  }
  .manual .cover h1 {
    margin: 0 !important;
  }
  .cover .habitat-config {
    margin: 0;
  }
}
@media (max-width: 767px) and (max-height: 765px) {
  .manual .cover {
    gap: 4px;
  }
  #main-content .manual .cover h1:not(.sr-only) {
    padding-block: 0;
  }
  .field-id {
    display: none;
  }
  .cover .readings {
    grid-row: 4;
  }
}
@media (max-width: 420px) {
  .manual :deep(.chapter-trail) {
    padding-inline: 2px;
  }
  .manual .shortcuts {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    justify-items: center;
    row-gap: 4px;
  }
}
.habitat-config {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}
.config-row {
  display: grid;
  grid-template-columns: 4.6em minmax(0, 1fr);
  align-items: center;
  font-size: clamp(14px, 1vw, 17px);
}
.config-row small {
  font-weight: 500;
  color: var(--txt-muted);
  margin-left: 4px;
}
.config-row .ui-segments {
  --control-min-height: 44px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
@media (min-width: 961px) and (max-width: 1240px) {
  .manual .shortcuts {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 1150px) {
  .config-row {
    grid-template-columns: 4em minmax(0, 1fr);
    font-size: 14px;
  }
}
@media (max-width: 767px) {
  .habitat-config {
    margin-top: 10px;
    gap: 4px;
  }
}
@media (max-width: 350px) {
  .config-row {
    font-size: 13px;
  }
}
</style>
