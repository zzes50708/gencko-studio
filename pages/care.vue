<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import HomeReveal from '~/components/home/HomeReveal.vue'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { ref, computed, onMounted } from 'vue'
import { useHead, useAsyncData } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { STARTER_SPECIES_PATH } from '~/utils/site-constants'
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
  `豹紋守宮溫度梯度：熱區底材表面 ${TEMP_GRADIENT.hot.range}、冷區空氣 ${TEMP_GRADIENT.cold.range}；過渡區 ${TEMP_GRADIENT.middle.range} 為示意；${TEMP_GRADIENT.nightMin}。肥尾守宮的分區與夜間溫度尚未收錄。`,
  `豹紋守宮濕度：${CARE_SPECIES.leopard.humidity}肥尾守宮濕度：${CARE_SPECIES.fatTail.humidity}`,
  `豹紋守宮餵食頻率：${FEED_FREQ.map((f) => `${f.age} - ${f.freq}，${f.qty}，主食 ${f.menu}`).join('；')}。肥尾守宮的分齡餵食頻率與份量尚未收錄。`,
  `補充品：${SUPPLEMENTS.map((s) => `${s.name}（純鈣粉（不含 D3）${s.juvenile}／D3 與綜合維生素 ${s.adult}）`).join('；')}。${SUPPLEMENT_WARN}`,
  `致命地雷：${DANGERS.map((d) => `${d.title}（${d.consequence}）`).join('；')}。`
].join(' ')

// JSON-LD：WebPage 包覆（Article 為 mainEntity，HowTo 為 hasPart）
const webPageLd = computed(() => {
  const hasPart = [howToEnvLd, howToFeedLd]
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': 'https://www.genckobreeding.com/care',
    url: 'https://www.genckobreeding.com/care',
    name: '豹紋與肥尾守宮飼養指南',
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
      headline: '豹紋與肥尾守宮飼養指南：環境、溫濕度、餵食、補充品、地雷',
      description:
        '豹紋守宮（Eublepharis macularius）與肥尾守宮（Hemitheconyx caudicinctus）完整新手飼養教學：飼養箱、底材、溫度梯度、濕度、餵食頻率、餌料對照、補充品劑量、致命地雷。',
      image: [
        'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
      ],
      articleSection: '新手飼養教學',
      articleBody: articleBodyText,
      inLanguage: 'zh-TW',
      about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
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
  title: '豹紋與肥尾守宮飼養指南｜環境、溫濕度、餵食、地雷一次看',
  meta: [
    {
      name: 'description',
      content:
        '豹紋守宮與肥尾守宮飼養資料：環境配置、溫度梯度、濕度、餵食頻率、餌料、補充品與照護警示。'
    },
    // Open Graph
    { property: 'og:title', content: '豹紋與肥尾守宮飼養指南｜環境、溫濕度、餵食、地雷一次看' },
    {
      property: 'og:description',
      content: '豹紋守宮與肥尾守宮的環境、溫濕度、餌料、補充品與照護警示。'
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
      content: '豹紋守宮, 肥尾守宮, 新手飼養, 守宮環境, 溫度梯度, 餵食頻率, 致命地雷'
    },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '豹紋與肥尾守宮飼養指南｜環境、溫濕度、餵食、地雷一次看' },
    {
      name: 'twitter:description',
      content: '豹紋守宮與肥尾守宮的環境、溫濕度、餌料、補充品與照護警示。'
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

const articleById = (id) => store.articlesList?.find((a) => a.ID === id) || null
const breedingRelatedArticles = computed(() => BREEDING_RELATED.map(articleById).filter(Boolean))

const goArticle = (id) => {
  const art = articleById(id)
  if (art) router.push(`/articles/${art.ID}`)
}

const relatedByCategory = computed(() => {
  const groups = { 環境佈置: [], 健康照護: [], 行為與互動: [], 餵食與營養: [] }
  ;(store.articlesList || []).forEach((a) => {
    if (groups[a.Category]) groups[a.Category].push(a)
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

const careRoot = ref(null)
const interactive = ref(false)
onMounted(() => {
  interactive.value = true
})
const selectedSpecies = ref('leopard')
const speciesName = computed(() => CARE_SPECIES[selectedSpecies.value].name)
const isLeopard = computed(() => selectedSpecies.value === 'leopard')
const environmentItems = computed(() =>
  ENV_ITEMS.filter((item) => !item.species || item.species === selectedSpecies.value)
)
const careChapters = [
  { id: 'env', label: '環境配置' },
  { id: 'food', label: '餵食營養' },
  { id: 'breeding', label: '繁殖預備' },
  { id: 'related', label: '延伸閱讀' }
]

const checkedItems = ref([])
const checklist = computed(() => [...environmentItems.value.map((item) => item.id), 'humidity'])
const readyCount = computed(
  () =>
    checklist.value.filter((id) => checkedItems.value.includes(selectedSpecies.value + '-' + id))
      .length
)
const environmentWarnings = DANGERS.filter((item) => item.id === 'cohab')
const temperatureWarnings = DANGERS.filter((item) => item.id === 'noTherm')
const feedingWarnings = DANGERS.filter((item) => item.id === 'monoDiet')
</script>

<template>
  <div ref="careRoot" class="site-document-page care-page manual" @focusin="revealCareControl">
    <header class="cover">
      <div class="manual-title">
        <p class="rubric">GENCKO　/　FIELD MANUAL</p>
        <h1>守宮飼養指南</h1>
        <NuxtLink
          no-prefetch
          external
          :to="STARTER_SPECIES_PATH"
          class="btn-app btn-app--text btn-app--sm"
        >
          先看物種差異 →
        </NuxtLink>
      </div>
      <div class="species">
        <div class="portrait">
          <Transition name="swap">
            <img
              :key="selectedSpecies"
              :src="
                isLeopard
                  ? '/images/guide/leopard-gecko.webp'
                  : '/images/guide/fat-tailed-gecko.webp'
              "
              :alt="speciesName"
              fetchpriority="high"
            />
          </Transition>
        </div>
        <div
          class="ui-segments"
          :style="{ '--selected': isLeopard ? 0 : 1 }"
          role="group"
          aria-label="選擇照護物種"
        >
          <button
            v-for="(species, key) in CARE_SPECIES"
            :key="key"
            type="button"
            class="segment"
            :disabled="!interactive"
            :class="{ active: selectedSpecies === key }"
            :aria-pressed="selectedSpecies === key"
            @click="selectedSpecies = key"
          >
            {{ species.name }}
          </button>
        </div>
      </div>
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
          class="btn-app btn-app--ghost btn-app--sm"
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
            <span>環境檢查 · {{ speciesName }}</span>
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
                  v-model="checkedItems"
                  :value="selectedSpecies + '-' + e.id"
                  :aria-label="e.title + '已確認'"
                />
                <span class="care-env-title">{{ e.title }}</span>
              </label>
              <p class="care-scope">{{ e.species ? speciesName : '豹紋與肥尾皆適用' }}</p>
              <div class="spec">{{ e.spec }}</div>
              <div class="care-env-body">{{ e.body }}</div>
              <div v-if="e.warn" class="care-env-warn">{{ e.warn }}</div>
              <div v-if="e.note" class="care-env-note">{{ e.note }}</div>
              <div v-if="e.comingArticle" class="care-coming">完整對照文章敬請期待</div>
            </div>
            <div v-if="!isLeopard" class="supply">
              <h3 class="care-env-title">飼養箱</h3>
              <p class="care-scope">肥尾守宮</p>
              <p>成體飼養箱的尺寸下限尚未收錄。</p>
            </div>
            <div class="supply">
              <label class="care-env-head">
                <input
                  type="checkbox"
                  v-model="checkedItems"
                  :value="selectedSpecies + '-humidity'"
                  aria-label="濕度已確認"
                />
                濕度
              </label>
              <p class="care-scope">{{ speciesName }}</p>
              <p class="spec">{{ CARE_SPECIES[selectedSpecies].humidity }}</p>
              <p class="care-env-note">用濕度計分開量測箱內空氣與濕躲避處，並維持通風。</p>
            </div>
          </div>
          <p class="care-scope">單獨飼養｜豹紋與肥尾皆適用</p>
          <div class="care-danger-grid">
            <div v-for="d in environmentWarnings" :key="d.id" class="caution">
              <div class="care-danger-head">
                <span class="care-danger-title">{{ d.title }}</span>
              </div>
              <div class="care-danger-consequence">後果：{{ d.consequence }}</div>
              <div class="care-danger-why">{{ d.why }}</div>
            </div>
          </div>

          <div id="temp" class="care-subsection care-anchor" tabindex="-1">
            <h3 class="care-subh">溫度梯度</h3>

            <div class="climate">
              <div>
                <p class="care-scope">{{ speciesName }}</p>
                <template v-if="isLeopard">
                  <p>豹紋守宮的熱區量底材表面溫度，冷區量空氣溫度。過渡區數字用於示意溫差。</p>
                  <ContentTemperatureExplorer />
                  <p class="care-temp-note">{{ TEMP_GRADIENT.nightMin }}（夜間環境空氣溫度參考）</p>
                </template>
                <p v-else>肥尾守宮的冷區、熱區與夜間參考溫度尚未收錄。</p>
              </div>
              <div>
                <div class="care-temp-notes">
                  <p class="care-scope">分區測溫與控溫｜豹紋與肥尾皆適用</p>
                  <div class="care-temp-warn">{{ TEMP_GRADIENT.danger }}</div>
                </div>

                <div class="care-danger-grid">
                  <div v-for="d in temperatureWarnings" :key="d.id" class="caution">
                    <div class="care-danger-head">
                      <span class="care-danger-title">{{ d.title }}</span>
                    </div>
                    <div class="care-danger-consequence">後果：{{ d.consequence }}</div>
                    <div class="care-danger-why">{{ d.why }}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section id="food" class="chapter care-anchor" tabindex="-1">
          <h2 class="care-h">餵食與營養</h2>
          <p class="care-scope">{{ speciesName }}</p>
          <template v-if="isLeopard">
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
          </template>
          <p v-else>
            肥尾守宮的分齡餵食頻率與每餐份量尚未收錄。先確認個體原本吃的活餌，再記錄進食反應與體重變化。
          </p>

          <div class="care-feed-rule">豹紋與肥尾皆適用｜{{ FEED_SIZE_GUIDANCE }}</div>

          <h3 class="care-subh">營養補充</h3>
          <p class="care-scope">依產品、餵食與個體條件調整｜豹紋與肥尾皆適用</p>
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
          <p class="care-scope">豹紋與肥尾皆可參考餌料特性，依個體接受度調整。</p>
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
          <h2 class="care-h">日常異常</h2>
          <p class="care-scope">豹紋與肥尾皆適用</p>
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

        <HomeReveal
          as="section"
          :lift="false"
          id="habitat"
          class="chapter care-anchor"
          tabindex="-1"
        >
          <h2 class="care-h">棲地配置示範</h2>
          <CareHabitatExplorer />
        </HomeReveal>

        <HomeReveal as="section" :lift="false" id="breeding" class="chapter">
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
        </HomeReveal>

        <HomeReveal as="section" :lift="false" id="related" class="chapter">
          <h2 class="care-h">完整知識庫</h2>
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
        </HomeReveal>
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
.species,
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
.species {
  gap: var(--site-grid-gap);
}
.portrait {
  position: relative;
  width: clamp(72px, 6vw, 104px);
  aspect-ratio: 1;
  border-radius: 50%;
  overflow: hidden;
}
.portrait img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.species .ui-segments {
  width: 252px;
  font-size: 16px;
}
.species .segment {
  min-height: 44px;
}
.shortcuts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.shortcuts span,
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
.care-coming,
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
.care-coming {
  margin-top: 6px;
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
  background: var(--paper);
}
.matrix tbody th {
  border-radius: 14px 0 0 14px;
  color: var(--lens-ink);
}
.matrix tbody td:last-child {
  border-radius: 0 14px 14px 0;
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
.supply .care-scope,
.manual .meal h3,
.manual .care-related-cat {
  margin: 0;
}
.manual .care-env-head {
  gap: 8px;
}
.supply .care-env-head,
.supply .care-scope {
  display: inline-flex;
  vertical-align: middle;
}
.supply .care-scope {
  margin-left: 8px;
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
.manual :deep(.temperature-study) {
  margin-block: var(--site-stack-gap);
}
.manual :deep(.temperature-summary) {
  margin-top: 8px;
  padding-top: 8px;
}
.manual :deep(.habitat-explorer) {
  border: 0;
  margin: 0;
  padding: 0;
}
.manual :deep(.habitat-heading) {
  margin-bottom: var(--site-stack-gap);
}
.manual :deep(.habitat-description) {
  padding-top: var(--site-stack-gap);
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
  .manual-title {
    width: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
  }
  .manual-title .rubric {
    grid-column: 1 / -1;
    margin: 0;
  }
  .manual-title h1 {
    margin-block: 0 !important;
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
  .species {
    width: 100%;
    gap: 10px;
  }
  .portrait {
    width: clamp(48px, 13vw, 68px);
  }
  .species .ui-segments {
    width: auto;
    flex: 1;
    min-width: 0;
    font-size: 15px;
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
  .supply .care-scope {
    font-size: 13px;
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
  .swap-enter-active,
  .swap-leave-active {
    transition:
      opacity var(--motion-duration-ui) var(--motion-ease-out),
      transform var(--ui-settle) var(--ui-spring);
  }
  .swap-enter-from,
  .swap-leave-to {
    opacity: 0;
    transform: scale(1.06);
  }
  .supply {
    transition: box-shadow var(--motion-duration-ui) var(--motion-ease-out);
  }
}
</style>
