<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useHead, useRoute, useRouter } from '#imports'
import { FAQ_CATEGORIES, FAQ_SOURCES } from '~/utils/faq'
import { serializeJsonLd } from '~/utils/structured-data'
import { absUrl, DEFAULT_OG_IMAGE } from '~/utils/site-constants'
import {
  getWebPage,
  getBreadcrumb,
  getBreadcrumbForPath,
  getSocialMeta,
  GECKO_TAXONS
} from '~/utils/seo-schemas'

const faqUrl = absUrl('/faq')
const faqTitle = '常見問題 FAQ｜Gencko 守宮飼養、健康、購買完整解答'
const faqDesc =
  'Gencko Breeding Studio 常見問題整理：豹紋守宮與肥尾守宮飼養知識、健康判讀、基因與品系說明、官網功能使用、購買流程與售後保障，新手入手前必讀。'

// FAQ 答案：去 HTML 標籤、合併換行
const stripFaq = (s: string) =>
  String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const faqBreadcrumbLd = getBreadcrumb(getBreadcrumbForPath('/faq'))

const faqWebPageLd = getWebPage({
  type: 'FAQPage',
  url: faqUrl,
  name: faqTitle,
  image: DEFAULT_OG_IMAGE,
  about: GECKO_TAXONS,
  mainEntity: FAQ_SOURCES.map(({ question: q, id, path }) => ({
    '@type': 'Question',
    '@id': `${faqUrl}#faq-question-${id}`,
    url: absUrl(path),
    name: q.title,
    acceptedAnswer: {
      '@type': 'Answer',
      '@id': `${faqUrl}#faq-answer-${id}`,
      text: stripFaq(q.ans)
    }
  }))
})

useHead({
  title: faqTitle,
  meta: [
    { name: 'description', content: faqDesc },
    {
      name: 'keywords',
      content: '守宮 FAQ, 豹紋守宮新手, 守宮飼養問題, 守宮健康, 守宮購買流程, Gencko 常見問題'
    },
    ...getSocialMeta({
      title: faqTitle,
      description: '守宮飼養知識、健康判讀、基因品系說明、購買與售後保障完整解答。',
      imageAlt: 'Gencko 守宮常見問題 FAQ',
      url: faqUrl,
      type: 'website'
    })
  ],
  link: [{ rel: 'canonical', href: faqUrl }],
  script: [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(faqWebPageLd) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(faqBreadcrumbLd) }
  ]
})

const route = useRoute()
const router = useRouter()
const searchInput = ref<HTMLInputElement | null>(null)
const searchQuery = ref('')
const searchReady = ref(false)
// 初始化與跨頁期間不接受即將被卸載的搜尋欄輸入。
onMounted(() => {
  searchReady.value = true
  // 從購買指南底部開啟分類時，從第一題開始閱讀。保留題目連結與歷史返回位置。
  const entry = window.history.state
  if (
    entry?.back === '/buying-guide' &&
    !entry.replaced &&
    !entry.forward &&
    route.query.category === 'purchase' &&
    !route.query.question &&
    !route.query.q &&
    !route.hash
  ) {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
})
const searchAvailable = computed(
  () => searchReady.value && route.path === '/faq' && router.currentRoute.value.path === '/faq'
)
const activeCategory = ref('gecko')
const activeIndex = ref<string | null>(null) // 格式：'catId-qIdx'
const categoryTabs = ref<HTMLButtonElement[]>([])
const categoryOrder = ['purchase', 'website', 'gecko']

const orderedCategories = computed(() =>
  categoryOrder
    .map((id) => FAQ_CATEGORIES.find((category) => category.id === id))
    .filter((category): category is (typeof FAQ_CATEGORIES)[number] => Boolean(category))
)

const categoryLabel = (title: string) => title.replace(/^\S+\s+/u, '')
function clearSearch() {
  searchQuery.value = ''
  searchInput.value?.focus()
}

// 整個分類可能高於視窗，聚焦面板時以其標題定位。
function revealFocus(event: FocusEvent) {
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
  const anchor = target.matches('.faq-list') ? target.firstElementChild : target
  anchor?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

function quickSearch(word: string) {
  searchQuery.value = word
  activeIndex.value = null
}
const switchCategory = (id: string) => {
  activeCategory.value = id
  activeIndex.value = null
}

// 快速切換時，直接讀取已完成的導覽，避免延後更新的頁面網址覆蓋下一次選擇。
const currentQuery = computed(() => router.currentRoute.value.query)
let pendingUpdate: ReturnType<typeof router.replace> | undefined

// 使用 replace 記錄閱讀上下文，不為每次展開增加一筆歷史。
watch(
  () => [currentQuery.value.category, currentQuery.value.question, currentQuery.value.q],
  () => {
    if (route.path !== '/faq' || router.currentRoute.value.path !== '/faq') return
    const category = currentQuery.value.category
    activeCategory.value =
      typeof category === 'string' && FAQ_CATEGORIES.some((item) => item.id === category)
        ? category
        : 'gecko'
    searchQuery.value = typeof currentQuery.value.q === 'string' ? currentQuery.value.q : ''
    const question = currentQuery.value.question
    activeIndex.value =
      typeof question === 'string' &&
      FAQ_CATEGORIES.some((item) =>
        item.questions.some((_, idx) => question === `${item.id}-${idx}`)
      )
        ? question
        : null
    if (activeIndex.value && !searchQuery.value.trim())
      activeCategory.value = activeIndex.value.split('-')[0]
  },
  { immediate: true }
)
watch([activeCategory, activeIndex, searchQuery], () => {
  if (!import.meta.client || route.path !== '/faq' || router.currentRoute.value.path !== '/faq')
    return
  const query = {
    ...currentQuery.value,
    category: activeCategory.value,
    question: activeIndex.value || undefined,
    q: searchQuery.value || undefined
  }
  if (
    !pendingUpdate &&
    currentQuery.value.category === query.category &&
    (currentQuery.value.question || undefined) === query.question &&
    (currentQuery.value.q || undefined) === query.q
  )
    return
  // 若前一次導覽仍在進行，即使回到原分類也要取消過期的導覽。
  const update = router.replace({ query })
  pendingUpdate = update
  update.finally(() => {
    if (pendingUpdate === update) pendingUpdate = undefined
  })
})
const searching = computed(() => Boolean(searchQuery.value.trim()))
const visibleQuestions = (category: (typeof FAQ_CATEGORIES)[number]) => {
  const terms = searchQuery.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
  return category.questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) =>
      terms.every((term) =>
        `${question.title} ${stripFaq(question.ans)}`.toLocaleLowerCase().includes(term)
      )
    )
}
const resultCount = computed(() =>
  orderedCategories.value.reduce((sum, category) => sum + visibleQuestions(category).length, 0)
)
const toggleQ = (key: string) => {
  activeIndex.value = activeIndex.value === key ? null : key
}

const onCategoryKeydown = async (event: KeyboardEvent, index: number) => {
  let nextIndex = index
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    nextIndex = (index + 1) % orderedCategories.value.length
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    nextIndex = (index - 1 + orderedCategories.value.length) % orderedCategories.value.length
  } else if (event.key === 'Home') {
    nextIndex = 0
  } else if (event.key === 'End') {
    nextIndex = orderedCategories.value.length - 1
  } else {
    return
  }

  event.preventDefault()
  switchCategory(orderedCategories.value[nextIndex].id)
  await nextTick()
  categoryTabs.value[nextIndex]?.focus()
}
</script>

<template>
  <div class="site-document-page faq-page-wrapper" @focusin="revealFocus">
    <header class="faq-mast">
      <div>
        <p class="rubric">GENCKO　/　FAQ</p>
        <h1>常見問題</h1>
      </div>
      <div class="lookup">
        <div class="faq-search">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15L22 22" />
          </svg>
          <label class="sr-only" for="faq-search-input">搜尋所有常見問題</label>
          <input
            id="faq-search-input"
            ref="searchInput"
            v-model="searchQuery"
            :disabled="!searchAvailable"
            :aria-busy="!searchAvailable"
            type="search"
            placeholder="搜尋所有問題與答案"
            aria-label="搜尋所有常見問題"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="btn-app btn-app--text btn-app--sm"
            :disabled="!searchAvailable"
            @click="clearSearch"
          >
            清除搜尋
          </button>
        </div>

        <div class="examples">
          <span>快速搜尋</span>
          <button
            v-for="word in ['溫度', '餵食', '訂金', '運送']"
            :key="word"
            type="button"
            class="btn-app btn-app--ghost btn-app--sm"
            :disabled="!searchAvailable"
            @click="quickSearch(word)"
          >
            {{ word }}
          </button>
        </div>
      </div>
    </header>
    <div class="library">
      <aside class="index">
        <div class="photo">
          <img src="/images/guide/hero-gecko.webp" alt="橘色豹紋守宮近照" fetchpriority="high" />
        </div>
        <div
          v-if="!searching"
          class="cat-tabs"
          :inert="!searchAvailable"
          :role="searchAvailable ? 'tablist' : 'group'"
          aria-label="常見問題分類"
        >
          <button
            v-for="(cat, catIndex) in orderedCategories"
            :key="cat.id"
            ref="categoryTabs"
            type="button"
            class="cat-tab ui-press ui-compact"
            :class="{ active: activeCategory === cat.id }"
            :role="searchAvailable ? 'tab' : undefined"
            :disabled="!searchAvailable"
            :id="`faq-tab-${cat.id}`"
            :aria-selected="activeCategory === cat.id"
            :aria-controls="`faq-panel-${cat.id}`"
            :tabindex="activeCategory === cat.id ? 0 : -1"
            @click="switchCategory(cat.id)"
            @keydown="onCategoryKeydown($event, catIndex)"
          >
            <span class="cat-tab-title">{{ categoryLabel(cat.title) }}</span>
            <span class="cat-tab-sub">{{ cat.subtitle }}</span>
            <span class="count" aria-hidden="true">{{ cat.questions.length }}</span>
          </button>
        </div>

        <div v-else class="matches">
          <p class="rubric">搜尋結果</p>
          <p class="faq-result-count" role="status">找到 {{ resultCount }} 個問題</p>
          <template v-for="cat in orderedCategories" :key="cat.id">
            <a
              v-if="visibleQuestions(cat).length"
              class="btn-app btn-app--text btn-app--sm"
              :href="'#faq-result-' + cat.id"
            >
              {{ categoryLabel(cat.title) }} · {{ visibleQuestions(cat).length }} ↓
            </a>
          </template>
        </div>
      </aside>
      <div class="answers">
        <div v-if="searching && !resultCount" class="faq-no-results">
          <h2>沒有符合的問題，請試試其他關鍵字。</h2>
          <button class="btn-app btn-app--secondary" type="button" @click="clearSearch">
            回到分類
          </button>
        </div>
        <!-- 問題列表 -->
        <section
          v-for="category in orderedCategories"
          v-show="
            searching ? visibleQuestions(category).length > 0 : activeCategory === category.id
          "
          :id="`faq-panel-${category.id}`"
          :key="category.id"
          class="faq-list"
          :role="searching ? undefined : 'tabpanel'"
          :aria-labelledby="searching ? `faq-result-${category.id}` : `faq-tab-${category.id}`"
          :tabindex="0"
        >
          <h2 :id="`faq-result-${category.id}`" class="faq-result-category">
            {{ categoryLabel(category.title) }}
            <small>{{ visibleQuestions(category).length }} 題</small>
          </h2>
          <div v-for="{ question: q, index: idx } in visibleQuestions(category)" :key="idx">
            <div class="faq-item" :class="{ active: activeIndex === `${category.id}-${idx}` }">
              <button
                :id="`faq-question-${category.id}-${idx}`"
                type="button"
                class="faq-q ui-press ui-compact"
                :disabled="!searchAvailable"
                :aria-expanded="activeIndex === `${category.id}-${idx}`"
                :aria-controls="`faq-answer-${category.id}-${idx}`"
                @click="toggleQ(`${category.id}-${idx}`)"
              >
                <span class="num" aria-hidden="true">{{ String(idx + 1).padStart(2, '0') }}</span>
                <span class="q-text">{{ q.title }}</span>
                <svg
                  class="q-icon"
                  width="18"
                  height="18"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 8h12M8 2v12"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
              <div
                :data-expanded="activeIndex === `${category.id}-${idx}`"
                :inert="searchReady && activeIndex !== `${category.id}-${idx}`"
                :id="`faq-answer-${category.id}-${idx}`"
                class="faq-body-wrapper ui-disclosure"
                role="region"
                :aria-labelledby="`faq-question-${category.id}-${idx}`"
              >
                <div class="faq-body-inner">
                  <div class="faq-a" v-html="q.ans ? q.ans.replace(/\n/g, '<br>') : ''"></div>
                  <a v-if="q.guideLink" :href="q.guideLink" class="btn-app btn-app--text">
                    查看對應購買規定 →
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
    <section class="more" data-testid="faq-route-map">
      <h2>延伸閱讀與工具</h2>
      <nav class="faq-route-map" aria-label="FAQ 延伸入口">
        <NuxtLink class="ui-card" no-prefetch to="/start-here">
          新手入門
          <span aria-hidden="true">↗</span>
        </NuxtLink>
        <NuxtLink class="ui-card" no-prefetch to="/care">
          飼養指南
          <span aria-hidden="true">↗</span>
        </NuxtLink>
        <NuxtLink class="ui-card" no-prefetch to="/health">
          健康評估
          <span aria-hidden="true">↗</span>
        </NuxtLink>
        <NuxtLink class="ui-card" no-prefetch to="/buying-guide">
          購買流程
          <span aria-hidden="true">↗</span>
        </NuxtLink>
      </nav>
    </section>
  </div>
</template>
<style scoped>
.faq-page-wrapper {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  padding-top: var(--site-page-top-space);
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
  --rail: clamp(252px, 23vw, 390px);
}
.faq-mast,
.library {
  display: grid;
  grid-template-columns: var(--rail) minmax(0, 1fr);
  gap: clamp(18px, 2.5vw, 40px);
}
.faq-mast {
  align-items: start;
  margin-bottom: var(--site-section-space);
}
.rubric,
.num {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.faq-mast h1 {
  min-height: var(--site-page-heading-height);
  display: flex;
  align-items: center;
}
.faq-page-wrapper :is(button, input, a, h2),
.faq-a :deep(a) {
  scroll-margin-block: calc(var(--site-nav-height, 64px) + 12px) 12px;
}
.faq-list:focus-visible {
  outline: none;
}
.faq-list:focus-visible .faq-result-category,
.faq-q:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: -2px;
}
.lookup,
.answers {
  min-width: 0;
}
.faq-search,
.examples,
.matches,
.faq-route-map a,
.faq-result-category {
  display: flex;
  align-items: center;
  gap: 10px;
}
.faq-search {
  border-radius: 18px;
  background: var(--soft);
  padding: 2px 14px;
  min-width: 0;
  color: var(--txt-muted);
}
.faq-search:focus-within {
  outline: 2px solid var(--pri);
}
.faq-search input {
  min-width: 0;
  flex: 1;
  height: 44px;
  font: inherit;
  font-size: 17px;
  border: none;
  background: none;
  color: var(--txt);
  outline: none;
  padding: 0;
}
.examples {
  margin-top: 6px;
  gap: 6px;
  flex-wrap: wrap;
}
.examples span,
.cat-tab-sub,
.faq-result-category small {
  font-size: 14px;
  font-weight: 500;
  color: var(--txt-muted);
}
.index {
  position: sticky;
  top: calc(var(--site-nav-height, 64px) + 12px);
  align-self: start;
  min-width: 0;
}
.photo {
  border-radius: 22px;
  overflow: hidden;
  aspect-ratio: 2.5;
  margin-bottom: var(--site-grid-gap);
}
.photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.cat-tabs {
  display: grid;
  gap: 6px;
}
.cat-tab {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 16px;
  padding: 9px var(--site-card-pad);
  min-height: 48px;
  color: var(--txt);
  font: inherit;
  cursor: pointer;
}
.cat-tab.active,
.matches {
  background: var(--tint);
}
.cat-tab.active {
  box-shadow: inset 3px 0 var(--pri);
}
.cat-tab-title {
  font-weight: 700;
  font-size: 18px;
}
.cat-tab.active .cat-tab-title,
.cat-tab.active .count,
.faq-item.active .q-text,
.q-icon,
.faq-route-map span {
  color: var(--lens-ink);
}
.count {
  grid-area: 1/2/3/3;
  font-variant-numeric: tabular-nums;
}
.matches {
  padding: var(--site-card-pad);
  flex-direction: column;
  align-items: start;
  border-radius: 18px;
  gap: 3px;
}
.faq-result-count {
  font-weight: 700;
  margin: 0;
}
.faq-page-wrapper h2 {
  font: 700 clamp(19px, 1.55vw, 26px)/1.4 var(--font-heading-zh);
  margin: 0 0 var(--site-stack-gap);
}
.faq-result-category {
  justify-content: space-between;
}
.faq-list {
  min-width: 0;
  margin: 0;
}
.faq-list + .faq-list {
  margin-top: var(--site-grid-gap);
}
.faq-no-results {
  padding: var(--site-card-pad);
  border-radius: 16px;
  background: var(--soft);
}
#main-content .library .faq-item {
  box-shadow: none;
  border: 0;
  border-radius: 0;
  background: none;
  border-top: 1px solid var(--bd);
  padding: 0;
  margin: 0;
}
.faq-q {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) 20px;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 50px;
  border: none;
  background: transparent;
  text-align: left;
  font: 600 clamp(16px, 1.25vw, 21px)/1.5 var(--font-body-zh);
  padding: 10px 12px;
  color: var(--txt);
  cursor: pointer;
}
.faq-body-inner {
  min-height: 0;
  overflow: hidden;
}
.faq-a {
  line-height: 1.8;
  padding: 10px 36px 12px 52px;
  background: var(--soft);
  color: var(--txt);
}
.faq-a :deep(a) {
  color: var(--lens-ink);
  text-decoration: underline;
}
.faq-body-inner > .btn-app {
  margin: 0 0 var(--site-stack-gap) 52px;
}
#main-content .library .faq-item.active .faq-q {
  border-left: 0;
  box-shadow: inset 3px 0 var(--pri);
  border-radius: 12px 12px 0 0;
}
.faq-item.active .q-icon {
  transform: rotate(45deg);
}
.more {
  border-top: 1px solid var(--bd);
  margin-top: var(--site-section-space);
  padding-top: var(--site-section-pad);
}
#main-content .more .faq-route-map {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
#main-content .more .faq-route-map a {
  justify-content: space-between;
  background: var(--soft);
  border: 0;
  border-radius: 16px;
  padding: var(--site-card-pad);
  font-size: 17px;
  color: var(--txt);
  text-decoration: none;
  font-weight: 700;
}
@media (min-width: 1024px) {
  .lookup {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--site-grid-gap);
    align-self: center;
  }
  .examples {
    margin-top: 0;
  }
}
@media (max-width: 850px) {
  .faq-mast > div:first-child {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .cat-tab.active {
    box-shadow: inset 0 -3px var(--pri);
  }
  .faq-mast,
  .library {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--site-stack-gap);
  }
  .index {
    position: static;
  }
  .photo {
    display: none;
  }
  .cat-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2px;
  }
  .cat-tab {
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 8px 0;
    text-align: center;
    line-height: 1.4;
  }
  .cat-tab-title {
    font-size: 14px;
  }
  .cat-tab-sub,
  .examples span {
    display: none;
  }
  .count {
    font-size: 13px;
  }
  .matches {
    flex-direction: row;
    flex-wrap: wrap;
    padding: 10px;
  }
  .faq-mast {
    margin-bottom: var(--site-grid-gap);
  }
  #main-content .more .faq-route-map {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .faq-q {
    grid-template-columns: 22px 1fr 18px;
    gap: 7px;
    min-height: 48px;
    padding: 9px 4px;
  }
  .faq-a {
    padding: 8px 10px;
  }
  .faq-body-inner > .btn-app {
    margin-left: 8px;
  }
  .faq-search {
    padding-inline: 10px;
  }
  .faq-search input {
    font-size: 16px;
  }
  .examples {
    gap: 4px;
  }
  #main-content .more .faq-route-map a {
    padding: var(--site-card-pad);
    font-size: 15px;
  }
}
@media (max-width: 767px) {
  .faq-page-wrapper :is(button, input, a, h2),
  .faq-a :deep(a) {
    scroll-margin-block: 12px calc(var(--mobile-nav-height, 64px) + 12px);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .q-icon {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .cat-tab,
  .q-text {
    transition:
      background-color var(--motion-duration-ui) var(--motion-ease-out),
      color var(--motion-duration-ui) var(--motion-ease-out);
  }
}
@media (min-width: 768px) and (pointer: fine) and (hover: hover) {
  .faq-q:hover .q-text {
    color: var(--lens-ink);
  }
  .cat-tab:not(.active):hover {
    background: var(--soft);
  }
}
/* 無腳本時直接閱讀所有分類與答案。 */
@media (scripting: none) {
  .faq-page-wrapper .library,
  .faq-page-wrapper .faq-list {
    display: block !important;
  }
  .faq-page-wrapper .index,
  .faq-page-wrapper .lookup,
  .faq-page-wrapper .q-icon {
    display: none;
  }
  .faq-page-wrapper .faq-body-wrapper {
    grid-template-rows: 1fr;
    visibility: visible;
  }
}
</style>
