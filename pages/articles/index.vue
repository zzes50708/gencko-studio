<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { computed } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useHead, useAsyncData } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { seoDate } from '~/utils/seo-head'

const store = useMainStore()
// SSR 與 SPA 共用同一份摘要資料；Pinia hydration 後不再重複抓取。
await useAsyncData('published-articles-ready', async () => {
  await store.loadArticles()
  return true
})
const seoArticles = computed(() => store.articlesList.filter((a) => a.Status === 'Published'))
const context = useArticleListContext()
const artCat = computed({
  get: () => context.value.category,
  set: (value) => {
    context.value.category = value
  }
})
const searchQuery = computed({
  get: () => context.value.query,
  set: (value) => {
    context.value.query = value
  }
})
onBeforeRouteLeave(() => {
  context.value.scrollY = window.scrollY
})

// 從文章返回時，若路由尚未還原位置，等列表完成排版後補回原本的閱讀位置。
let restoreFrame = 0
onMounted(() => {
  const top = context.value.scrollY
  if (!top || !window.history.state?.forward?.startsWith('/articles/') || window.location.hash)
    return
  restoreFrame = requestAnimationFrame(() => {
    restoreFrame = requestAnimationFrame(() => {
      if (window.scrollY === 0) window.scrollTo({ top, behavior: 'instant' })
    })
  })
})
onUnmounted(() => cancelAnimationFrame(restoreFrame))

const categoryOrder = ['新手必看', '環境佈置', '健康照護', '行為與互動', '餵食與營養']

const categoryOptions = computed(() => {
  const articles = store.articlesList || []
  const categories = [...new Set(articles.map((article) => article.Category).filter(Boolean))]
  categories.sort((a, b) => {
    const ai = categoryOrder.indexOf(a)
    const bi = categoryOrder.indexOf(b)
    const av = ai === -1 ? Number.MAX_SAFE_INTEGER : ai
    const bv = bi === -1 ? Number.MAX_SAFE_INTEGER : bi
    return av - bv || a.localeCompare(b, 'zh-TW')
  })

  const hasBeginnerArticles = articles.some(
    (article) =>
      article.Category === '新手必看' || (article.Keywords || '').toLowerCase().includes('新手')
  )
  const options = [{ label: '全部文章', value: 'All' }]
  if (hasBeginnerArticles && !categories.includes('新手必看')) {
    options.push({ label: '新手必看', value: 'Beginner' })
  }
  options.push(...categories.map((category) => ({ label: category, value: category })))
  return options
})

// 鍵盤移動時只捲動被固定導覽遮住的部分，保留原有列表返回位置。
function revealListFocus({ target }) {
  if (target instanceof HTMLElement && target.matches(':focus-visible')) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}

const setCategory = (catValue) => {
  artCat.value = catValue
}

// 清除篩選（合併為方法，避免行內 @click 多語句被 prettier 拆掉分號而解析失敗）
const resetFilters = () => {
  searchQuery.value = ''
  artCat.value = 'All'
}

const popularTags = computed(() => {
  if (!store.articlesList.length) return []
  const counts = {}
  store.articlesList.forEach((a) => {
    const kws = (a.Keywords || '')
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
    kws.forEach((k) => {
      if (!k.includes('新手')) counts[k] = (counts[k] || 0) + 1
    })
  })
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag]) => tag)
})

const filteredArticles = computed(() => {
  if (!store.articlesList?.length) return []
  let list = [...store.articlesList]

  if (artCat.value === 'Beginner') {
    list = list.filter(
      (i) => (i.Keywords || '').toLowerCase().includes('新手') || (i.Category || '') === '新手必看'
    )
  } else if (artCat.value !== 'All') {
    list = list.filter((i) => i.Category === artCat.value)
  }

  if (searchQuery.value) {
    const terms = searchQuery.value.toLowerCase().split(/\s+/).filter(Boolean)
    list = list.filter((i) => {
      const t = (i.Title || '').toLowerCase()
      const s = (i.Summary || '').toLowerCase()
      const k = (i.Keywords || '').toLowerCase()
      return terms.every((term) => t.includes(term) || s.includes(term) || k.includes(term))
    })
  }

  return list
})

useEmptySearchAnalytics(
  () =>
    !!searchQuery.value.trim() &&
    store.articlesLoaded &&
    !store.articlesLoading &&
    !store.articlesError &&
    filteredArticles.value.length === 0,
  'articles'
)
const groupedFilteredArticles = computed(() => {
  const groups = {}

  filteredArticles.value.forEach((item) => {
    const key = item.Category || '未分類'
    if (!groups[key]) groups[key] = []
    groups[key].push(item)
  })

  return Object.entries(groups).sort((a, b) => {
    const ai = categoryOrder.indexOf(a[0])
    const bi = categoryOrder.indexOf(b[0])
    const av = ai === -1 ? Number.MAX_SAFE_INTEGER : ai
    const bv = bi === -1 ? Number.MAX_SAFE_INTEGER : bi
    return av - bv || a[0].localeCompare(b[0])
  })
})

const toggleQuickTag = (tag) => {
  if (searchQuery.value === tag) {
    searchQuery.value = ''
  } else {
    searchQuery.value = tag
    artCat.value = 'All'
  }
}

const artsUrl = 'https://www.genckobreeding.com/articles'
const artsImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
const artsPublisher = {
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

// Blog + ItemList of BlogPosting（列出所有文章）
const blogSchema = computed(() => {
  const list = seoArticles.value
  return {
    '@type': 'Blog',
    '@id': `${artsUrl}#blog`,
    name: 'Gencko 守宮文章知識庫',
    description:
      '豹紋守宮與肥尾守宮完整知識庫：新手必看、環境佈置、健康照護、行為互動、餵食與營養。',
    url: artsUrl,
    inLanguage: 'zh-TW',
    publisher: artsPublisher,
    blogPost: list.map((a) => ({
      '@type': 'BlogPosting',
      '@id': `https://www.genckobreeding.com/articles/${a.ID}#article`,
      headline: a.Title,
      url: `https://www.genckobreeding.com/articles/${a.ID}`,
      image: a.ImageURL ? getCleanUrl(a.ImageURL) : artsImg,
      datePublished: seoDate(a.PublishDate),
      articleSection: a.Category || '',
      description: a.Summary || '',
      author: {
        '@type': a.Author && !/gencko/i.test(a.Author) ? 'Person' : 'Organization',
        name: a.Author || 'Gencko Breeding Studio'
      },
      publisher: artsPublisher
    }))
  }
})

const itemListSchema = computed(() => {
  const list = seoArticles.value
  return {
    '@type': 'ItemList',
    '@id': `${artsUrl}#list`,
    name: 'Gencko 守宮飼養知識文章列表',
    numberOfItems: list.length,
    itemListElement: list.map((a, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `https://www.genckobreeding.com/articles/${a.ID}`,
      name: a.Title
    }))
  }
})

const artsBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/articles'], item: artsUrl }
  ]
}

const artsWebPageLd = computed(() => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  '@id': artsUrl,
  url: artsUrl,
  name: '守宮飼養知識文章列表｜Gencko 知識庫',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: artsImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['h1']
  },
  publisher: artsPublisher,
  about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
  mainEntity: blogSchema.value,
  hasPart: [itemListSchema.value]
}))

useHead({
  title: '守宮文章知識庫｜新手必看、健康、環境、餵食完整指南',
  meta: [
    {
      name: 'description',
      content: '豹紋守宮與肥尾守宮的環境佈置、健康照護、行為互動、餵食與營養文章。'
    },
    {
      name: 'keywords',
      content: '豹紋守宮飼養, 肥尾守宮飼養, 守宮新手, 守宮文章, 守宮知識庫, 守宮健康, 守宮環境'
    },
    // Open Graph
    { property: 'og:title', content: '守宮文章知識庫｜新手必看、健康、環境、餵食完整指南' },
    {
      property: 'og:description',
      content: '豹紋守宮與肥尾守宮完整知識庫：新手必看、環境佈置、健康照護、行為互動、餵食與營養。'
    },
    { property: 'og:image', content: artsImg },
    { property: 'og:image:alt', content: 'Gencko 守宮文章知識庫' },
    { property: 'og:url', content: artsUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '守宮文章知識庫｜新手必看、健康、環境、餵食完整指南' },
    {
      name: 'twitter:description',
      content: '豹紋守宮與肥尾守宮完整知識庫：新手必看、環境佈置、健康照護、行為互動、餵食與營養。'
    },
    { name: 'twitter:image', content: artsImg }
  ],
  link: [
    { rel: 'canonical', href: artsUrl },
    {
      rel: 'alternate',
      type: 'application/rss+xml',
      title: 'Gencko 守宮文章 RSS',
      href: 'https://www.genckobreeding.com/feed.xml'
    }
  ],
  script: computed(() => [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(artsWebPageLd.value) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(artsBreadcrumbLd) }
  ])
})

const fmtDate = (d) => {
  try {
    return new Date(d).toISOString().split('T')[0]
  } catch {
    return ''
  }
}
const journalEntries = computed(() => groupedFilteredArticles.value.flatMap(([, items]) => items))
</script>

<template>
  <div
    class="site-document-page articles-page-wrapper"
    @focusin="revealListFocus"
    data-scroll-page="/articles"
    :data-scroll-ready="!store.articlesLoading"
  >
    <header class="journal-top" data-testid="articles-editorial-stage">
      <div>
        <p>GENCKO　/　FIELD JOURNAL</p>
        <h1>守宮文章知識庫</h1>
      </div>
      <div class="finder">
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
          <path d="M15 15l6 6" />
        </svg>
        <input
          v-model="searchQuery"
          type="search"
          placeholder="搜尋關鍵字、症狀、主題..."
          class="search-input"
          aria-label="搜尋文章"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="btn-app btn-app--ghost btn-app--xs btn-app--pill clear-btn"
          aria-label="清除搜尋"
          @click="searchQuery = ''"
        >
          清除
        </button>
      </div>
    </header>
    <section class="filters" aria-label="文章搜尋與分類">
      <label class="article-category-select">
        <span>文章分類</span>
        <select v-model="artCat" aria-label="文章分類">
          <option v-for="cat in categoryOptions" :key="cat.value" :value="cat.value">
            {{ cat.label }}
          </option>
        </select>
      </label>
      <div class="categories" aria-label="文章分類">
        <button
          v-for="cat in categoryOptions"
          :key="cat.value"
          type="button"
          class="nav-chip btn-app btn-app--ghost btn-app--sm btn-app--toggle"
          :class="{ active: artCat === cat.value, beginner: cat.value === 'Beginner' }"
          :aria-pressed="artCat === cat.value"
          @click="setCategory(cat.value)"
        >
          {{ cat.label }}
        </button>
      </div>

      <div v-if="popularTags.length > 0" class="topics">
        <span class="tag-label">熱門主題</span>
        <div class="subjects">
          <button
            v-for="t in popularTags"
            :key="t"
            type="button"
            class="q-tag btn-app btn-app--text btn-app--sm btn-app--toggle"
            :class="{ active: searchQuery === t }"
            :aria-pressed="searchQuery === t"
            @click="toggleQuickTag(t)"
          >
            {{ t }}
          </button>
        </div>
      </div>
    </section>

    <div v-if="searchQuery || artCat !== 'All'" class="results">
      <h2 class="list-title">
        {{
          searchQuery
            ? `搜尋：${searchQuery}`
            : categoryOptions.find((category) => category.value === artCat)?.label
        }}
      </h2>
      <span
        v-if="!store.articlesLoading && !store.articlesError"
        class="article-filter-count"
        role="status"
      >
        {{ filteredArticles.length }} 篇
      </span>
      <button
        type="button"
        v-if="filteredArticles.length"
        class="btn-app btn-app--ghost btn-app--sm"
        @click="resetFilters"
      >
        清除篩選
      </button>
    </div>

    <h2 v-else class="sr-only">全部文章</h2>

    <div v-if="store.articlesLoading && !filteredArticles.length" class="article-group-grid">
      <SkeletonCard v-for="n in 6" :key="n" variant="article" :img-height="180" />
    </div>

    <div
      v-else-if="store.articlesError && !filteredArticles.length"
      class="no-results"
      role="alert"
    >
      <p>{{ store.articlesError }}</p>
      <button type="button" class="btn-app btn-app--primary" @click="store.loadArticles()">
        重新載入
      </button>
    </div>
    <div v-else>
      <div v-if="filteredArticles.length === 0" class="no-results">
        <div>目前沒有符合條件的文章</div>
        <button
          v-if="searchQuery || artCat !== 'All'"
          type="button"
          class="btn-app btn-app--primary btn-app--sm btn-app--pill"
          style="margin-top: 12px"
          @click="resetFilters()"
        >
          清除篩選
        </button>
      </div>

      <div v-else class="article-group-grid">
        <NuxtLink
          no-prefetch
          v-for="(item, index) in journalEntries"
          :key="item.ID"
          :class="{ 'story-lead': index === 0 }"
          class="article-entry interactive-card ui-card"
          :to="`/articles/${item.ID}`"
        >
          <div class="cover">
            <div class="photo article-thumb-wrap">
              <ArticleImage
                :src="item.ImageURL ? getCleanUrl(item.ImageURL, index ? 800 : 1400) : undefined"
                :alt="item.Title"
                :loading="index ? 'lazy' : 'eager'"
              />
            </div>
            <div class="article-body">
              <time :datetime="item.PublishDate" class="date-text">
                {{ fmtDate(item.PublishDate) }}
              </time>
              <span v-if="item.Status === 'Draft'" class="article-draft-badge">草稿預覽</span>
            </div>
          </div>
          <div class="copy">
            <div class="byline">
              <strong class="article-category-badge">{{ item.Category || '未分類' }}</strong>
            </div>
            <h3>{{ item.Title }}</h3>
            <p>{{ item.Summary }}</p>
          </div>
          <HoverAction v-if="index === 0" class="read-story">閱讀文章</HoverAction>
        </NuxtLink>
      </div>
    </div>
    <section class="next">
      <h2>實用指南</h2>
      <nav class="masthead-routes" aria-label="文章閱讀入口">
        <NuxtLink class="ui-card" no-prefetch to="/start-here">
          新手入門頁面
          <span aria-hidden="true">↗</span>
        </NuxtLink>
        <NuxtLink class="ui-card" no-prefetch to="/care">
          完整飼養指南
          <span aria-hidden="true">↗</span>
        </NuxtLink>
        <NuxtLink class="ui-card" no-prefetch to="/health">
          健康狀況評估
          <span aria-hidden="true">↗</span>
        </NuxtLink>
      </nav>
    </section>
  </div>
</template>

<style scoped>
.articles-page-wrapper {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: var(--site-card-pad);
  padding-block: var(--site-page-top-space) var(--site-section-space);
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.articles-page-wrapper :focus-visible {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + env(safe-area-inset-top, 0px) + 12px);
  scroll-margin-bottom: calc(var(--page-dock-bottom, 0px) + 12px);
}
@media (max-width: 767px) {
  .articles-page-wrapper :focus-visible {
    scroll-margin-top: 12px;
  }
}
.next a:focus-visible,
.subjects button:focus-visible {
  outline-offset: -3px;
}
.journal-top,
.filters,
.categories,
.finder,
.article-category-select,
.topics,
.subjects,
.results,
.byline,
.next,
.next nav,
.next a {
  display: flex;
  align-items: center;
  gap: 12px;
}
.journal-top,
.byline,
.next a {
  justify-content: space-between;
}
.journal-top p,
.byline strong,
.next span {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.journal-top h1,
.next h2,
.copy h3,
.copy p,
.results h2 {
  margin: 0;
}
.finder {
  width: min(42%, 500px);
  padding: 0 18px;
  background: var(--soft);
  border-radius: 30px;
  min-height: 52px;
  color: var(--txt-muted);
}

.finder:focus-within {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
.finder input {
  flex: 1;
  width: 0;
  background: none;
  border: 0;
  font: inherit;
  color: var(--txt);
  padding: 10px 0;
  outline: none;
}
.filters {
  margin: var(--site-stack-gap) 0;
  align-items: stretch;
  flex-direction: column;
  gap: 6px;
}
.categories {
  flex-wrap: wrap;
  gap: 5px;
  padding-bottom: 0;
}
.categories .nav-chip {
  flex: 1 1 auto;
  white-space: normal;
  min-height: 46px;
}
.categories .active,
.subjects .active {
  color: var(--pri);
  background: var(--tint);
}
.topics,
.subjects {
  flex-wrap: wrap;
  gap: 4px;
  color: var(--txt-muted);
  font-size: 14px;
}
.subjects .q-tag:not(.active) {
  color: var(--txt-muted);
}
.subjects button:before {
  content: '#';
  color: var(--pri);
  margin-right: 3px;
}
.article-category-select {
  display: none;
}
.results {
  margin-bottom: var(--site-stack-gap);
  flex-wrap: wrap;
}
.results span {
  flex: none;
}
.no-results {
  padding: var(--site-section-pad);
  text-align: center;
  background: var(--soft);
  border-radius: 20px;
}

#main-content .articles-page-wrapper .article-group-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--site-grid-gap);
}
#main-content .article-group-grid .article-entry {
  display: grid;
  grid-template-columns: minmax(0, 34fr) minmax(0, 66fr);
  align-content: start;
  column-gap: var(--pad);
  padding: var(--pad);
  min-width: 0;
  border-radius: 18px;
  border: 1px solid var(--bd);
  color: inherit;
  text-decoration: none;
  background: var(--soft);
  box-shadow: none;
}
#main-content .article-group-grid .story-lead {
  background: var(--tint);
}
.article-entry:focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 2px;
}
.photo {
  position: relative;
  overflow: hidden;
  border-radius: 12px;
}
#main-content .articles-page-wrapper .article-entry .photo {
  width: 100%;
  aspect-ratio: 1.6;
  align-self: start;
}
.photo :deep(img),
.photo :deep(.article-image-fallback) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover {
  grid-row: 1;
  min-width: 0;
}
.copy {
  min-width: 0;
  display: grid;
  align-content: start;
  gap: 6px;
}
.byline {
  flex-wrap: wrap;
  gap: 4px 8px;
}
.byline strong {
  font-size: 14px;
}
.cover .article-body {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  padding-top: 4px;
  color: var(--txt-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.copy h3 {
  font: 750 clamp(20px, 1.65vw, 32px)/1.35 var(--font-heading-zh);
}
.read-story {
  grid-column: 1;
  justify-self: center;
  margin-top: var(--site-stack-gap);
}
@media (min-width: 768px) {
  .story-lead .copy {
    grid-column: 2;
    grid-row: 1 / 3;
  }
  #main-content .article-group-grid .article-entry {
    align-content: center;
    align-items: center;
  }
}
.story-lead h3 {
  font-size: clamp(28px, 2.7vw, 52px);
}
.copy p {
  font-size: 15px;
  color: var(--txt-muted);
  margin-block: 6px;
}
.story-lead p {
  font-size: 17px;
}
.next {
  margin-top: var(--site-section-space);
  padding-block: var(--site-card-pad);
  border-top: 1px solid var(--bd);
  gap: var(--site-grid-gap);
}
.next nav {
  flex: 1;
}
.next a {
  background: var(--soft);
  padding: var(--pad);
  border-radius: 16px;
  text-decoration: none;
  color: inherit;
  flex: 1;
  font-weight: 700;
  min-height: 44px;
}
.next span {
  font-size: 20px;
}
.subjects button,
.finder button,
.results button {
  min-height: 44px;
}
@media (min-width: 1001px) {
  .filters {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    column-gap: var(--site-grid-gap);
  }
  .categories {
    flex: 1 1 auto;
  }
}
@media (max-width: 1000px) {
  .article-category-select {
    display: flex;
    justify-content: space-between;
  }
  .article-category-select select {
    background: var(--soft);
    color: inherit;
    min-height: 44px;
    border: 0;
    border-radius: 12px;
    padding: 0 14px;
    font: inherit;
    width: 65%;
  }
  .categories {
    display: none;
  }
  .next {
    align-items: stretch;
    flex-direction: column;
  }
  #main-content .articles-page-wrapper .article-group-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 767px) {
  .journal-top {
    align-items: stretch;
    flex-direction: column;
    gap: var(--site-stack-gap);
  }
  .finder {
    width: 100%;
    min-height: 46px;
    padding-inline: 12px;
    gap: 6px;
  }
  .filters {
    gap: 0;
  }
  .topics {
    flex-wrap: nowrap;
  }
  .tag-label {
    flex: none;
  }
  .subjects {
    flex-wrap: nowrap;
    overflow: auto;
    min-width: 0;
  }
  .subjects button {
    white-space: nowrap;
    flex: none;
  }
  .next nav {
    flex-direction: column;
    align-items: stretch;
    gap: var(--site-grid-gap);
  }

  #main-content .article-group-grid .article-entry {
    grid-template-columns: clamp(88px, 25vw, 144px) minmax(0, 1fr);
    padding-block: var(--site-grid-gap);
  }
  .copy {
    display: contents;
  }
  .byline {
    grid-column: 2;
    grid-row: 1;
    align-self: start;
  }
  .cover {
    grid-column: 1;
    grid-row: 1/3;
    align-self: start;
  }
  .article-entry .copy h3 {
    font-size: 17px;
    grid-column: 2;
    grid-row: 2;
    align-self: start;
  }
  .cover .article-body {
    font-size: 12px;
  }
  .article-entry .copy p {
    font-size: 14px;
    grid-column: 1/-1;
    margin: 6px 0 0;
  }
  .read-story {
    grid-column: 1/-1;
    justify-self: start;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .photo :deep(img) {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .article-entry:hover .photo :deep(img) {
    transform: scale(1.045);
  }
  .article-entry:hover h3,
  .next a:hover {
    color: var(--pri);
  }
}
</style>
