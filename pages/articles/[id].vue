<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { reviewedArticleSummary } from '~/utils/reviewed-article-summary'
import { GECKO_TAXONS, getPublisher } from '~/utils/seo-schemas'
import { articleSections, articleText } from '~/utils/article-search'
import { absUrl, ORG_AT_ID } from '~/utils/site-constants'
import { computed, onMounted, onBeforeUnmount, ref, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useHead, useLazyAsyncData, useRoute, useSupabaseClient } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { seoDate } from '~/utils/seo-head'
import { autoLinkGenes } from '~/utils/auto-link'
import { reviewedArticleContent } from '~/utils/reviewed-article-content'
import { readOptionalGeneNames } from '~/utils/optional-gene-names'
import { withRetry } from '~/utils/supabase-retry'
import { articleIsVisible, articleStatuses } from '~/utils/article-visibility'

const route = useRoute()
const router = useRouter()
const store = useMainStore()
const track = useAnalytics()
let progressTracked = false
watch(
  () => store.readingProgress,
  (progress) => {
    if (
      !progressTracked &&
      Number.isFinite(progress) &&
      progress >= 90 &&
      store.readingArticle?.ID === articleId.value
    ) {
      progressTracked = true
      track('article_scroll_90', { surface: 'articles', item_id: articleId.value })
    }
  }
)
const supabase = useSupabaseClient()
const articlePreview = useArticlePreview()
const articleId = computed(() => String(route.params.id || '').trim())
const content = ref(null)
const outline = ref([])
const chapterBar = ref(null)

// 鍵盤進入章節時只捲動章節列。正文與延伸閱讀另避開固定導覽和閱讀進度列。
function revealReaderFocus({ target }) {
  if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
  const bar = chapterBar.value
  if (bar?.contains(target)) {
    const item = target.getBoundingClientRect()
    const bounds = bar.getBoundingClientRect()
    if (item.top < bounds.top + 4) bar.scrollTop += item.top - bounds.top - 4
    else if (item.bottom > bounds.bottom - 4) bar.scrollTop += item.bottom - bounds.bottom + 4
    return
  }
  target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

const selectedChapter = ref('')
let chapterObserver
const buildOutline = () => {
  chapterObserver?.disconnect()
  if (!content.value) return
  const headings = Array.from(content.value.querySelectorAll('h2, h3'))
  outline.value = headings
    // v-html 重新渲染會移除事後加上的 id；以正文標題順序定位，不改寫原始 HTML。
    .map((element, index) => ({ id: String(index), label: element.textContent.trim() }))
    .filter((item) => item.label)
  if (outline.value.length < 2 || typeof IntersectionObserver === 'undefined') return
  const visible = new Set()
  chapterObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const index = headings.indexOf(entry.target)
        if (entry.isIntersecting) visible.add(index)
        else visible.delete(index)
      }
      if (visible.size) selectedChapter.value = String(Math.min(...visible))
    },
    { rootMargin: '0px 0px -65% 0px', threshold: 0 }
  )
  headings.forEach((heading) => chapterObserver.observe(heading))
}
onMounted(buildOutline)

// 跨文件返回時，瀏覽器先復位再換字型。避免正文排版過渡期間重複補償捲動。
const initialTypesetting = ref(true)

let chapterFrame = 0
let chapterDisposed = false
onBeforeUnmount(() => {
  chapterDisposed = true
  cancelAnimationFrame(chapterFrame)
  chapterObserver?.disconnect()
})
const goToChapter = async (id) => {
  const currentId = articleId.value
  selectedChapter.value = id
  await nextTick()
  if (chapterDisposed || articleId.value !== currentId) return
  cancelAnimationFrame(chapterFrame)
  chapterFrame = requestAnimationFrame(() => {
    chapterFrame = requestAnimationFrame(() => {
      chapterFrame = 0
      // 每次從目前正文找標題，避免重讀文章後使用已移除的 DOM 參照。
      if (id === '') return
      const target = content.value?.querySelectorAll('h2, h3')[Number(id)]
      if (!target) return
      const offset =
        window.innerWidth < 768
          ? 12
          : (parseFloat(
              getComputedStyle(document.documentElement).getPropertyValue('--site-nav-height')
            ) || 64) + 12
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset)
      target.tabIndex = -1
      target.focus({ preventScroll: true })
      window.scrollTo({ top, behavior: 'instant' })
    })
  })
}

// [SEO] 為了在伺服器端渲染 (SSR) 期間就能拿到該文章資料以產生正確的 Meta，
// 我們使用 useAsyncData 獨立向 Supabase 請求單篇文章資料。
const articleRequest = useLazyAsyncData(
  () => `article-${articleId.value}`,
  async () => {
    const id = articleId.value
    // 若 Store 已經有了，可以直接用 (CSR 場景)
    if (store.articlesList && store.articlesList.length > 0) {
      const found = store.articlesList.find((a) => a.ID === id)
      if (found?.Content && articleIsVisible(found.Status, articlePreview))
        return {
          ...found,
          Content: autoLinkGenes(
            reviewedArticleContent(id, found.Content),
            store.genePages.map((g) => g.Name)
          )
        }
    }

    // 若 Store 沒有 (SSR 場景或直接進入內頁)，則直接去資料庫撈
    const read = (table) =>
      withRetry(
        (signal) =>
          supabase
            .from(table)
            .select(
              'id,title,category,summary,content,image_url,author,status,publish_date,keywords,faq,updated_at'
            )
            .eq('id', id)
            .in('status', articleStatuses(articlePreview))
            .abortSignal(signal)
            .maybeSingle(),
        { retries: 0, timeoutMs: 8000, label: 'article' }
      )
    let result = await read(articlePreview ? 'articles' : 'site_public_articles')
    // 草稿保密後，本機匿名讀取不繞過權限；已發布內容仍可正常閱讀。
    if (articlePreview && result.error?.code === '42501')
      result = await read('site_public_articles')
    const { data, error } = result

    if (error) throw new Error('文章暫時無法載入，請稍後重試。')
    if (!data || !articleIsVisible(data.status, articlePreview)) return null

    // 自動把內文中的基因名連到 /genes/<name>（GEO topic cluster）
    let geneNames = []
    if (store.genePages && store.genePages.length > 0) {
      geneNames = store.genePages.map((g) => g.Name).filter(Boolean)
    } else {
      geneNames = await readOptionalGeneNames(supabase)
    }
    const { content, sections } = articleSections(
      autoLinkGenes(reviewedArticleContent(id, data.content), geneNames)
    )

    return {
      ID: data.id,
      Status: data.status,
      Title: data.title,
      Category: data.category,
      Summary: reviewedArticleSummary(data.id, data.summary),
      Content: content,
      Sections: sections,
      ImageURL: data.image_url,
      Author: data.author?.trim() || 'Gencko Studio',
      PublishDate: data.publish_date || data.created_at,
      UpdatedAt: data.updated_at || null,
      Keywords: data.keywords || '',
      // 後台填 faq JSONB 後自動產生 FAQPage JSON-LD（AEO snippet 命中關鍵）
      // 格式：[{"q":"問題","a":"答案"}, ...]
      Faq: Array.isArray(data.faq) ? data.faq : []
    }
  }
)
const { data: articleData, pending, error: articleError, refresh: retryArticle } = articleRequest
const readingArticle = computed(() =>
  articleData.value?.ID === articleId.value ? articleData.value : null
)

watch(articleId, () => {
  progressTracked = false
  store.readingProgress = 0
  selectedChapter.value = ''
  outline.value = []
  cancelAnimationFrame(chapterFrame)
  chapterFrame = 0
  chapterObserver?.disconnect()
})

// 重試成功後同步閱讀狀態並重新建立目錄。
watch(
  readingArticle,
  async (article) => {
    if (import.meta.client) store.readingArticle = article || null
    await nextTick()
    buildOutline()
  },
  { immediate: true }
)

const fmtDate = (d) => {
  try {
    return new Date(d).toISOString().split('T')[0]
  } catch (e) {
    return ''
  }
}

if (articlePreview)
  watch(
    () => store.currentUser?.auctionAdmin,
    () => {
      articleData.value = null
      void retryArticle()
    }
  )

// 清單背景更新後同步已開啟的正文；下架時不能繼續顯示舊內容。
watch(
  () => store.articlesList,
  (rows) => {
    if (!store.articlesLoaded || store.articlesError || pending.value || !readingArticle.value)
      return
    const latest = rows.find((article) => article.ID === articleId.value)
    if (!latest) {
      articleData.value = null
      return
    }
    if (
      latest.UpdatedAt !== readingArticle.value.UpdatedAt ||
      latest.Status !== readingArticle.value.Status
    )
      void retryArticle()
  }
)

const summary = computed(() => articleText(readingArticle.value?.Summary))
const coverUrl = computed(() => getCleanUrl(readingArticle.value?.ImageURL))

const siteData = computed(() => {
  if (readingArticle.value) {
    const art = readingArticle.value
    const imgUrl = coverUrl.value
    const artUrl = absUrl('/articles/' + encodeURIComponent(art.ID))
    const brandAuthor = /^gencko(?: breeding)?(?: studio)?$/i.test(art.Author)
    const description = summary.value || art.Title

    // 沒有真實發佈日期時省略，不把抓取當下時間當作文章更新。
    const isoDate = seoDate(art.PublishDate)

    // 純文字內文 + 字數（截 5000 字避免 schema.org payload 過大）
    const plainBody = articleText(art.Content)
    const wordCount = plainBody ? plainBody.replace(/\s+/g, '').length : 0
    const articleBodyTrimmed = plainBody.length > 5000 ? plainBody.slice(0, 5000) + '…' : plainBody

    // 關鍵字陣列化（schema.org 推薦陣列形式）
    const kwArray = (art.Keywords || '')
      .split(/[,，、\s]+/)
      .map((k) => k.trim())
      .filter(Boolean)

    const blogPosting = {
      '@type': 'BlogPosting',
      '@id': `${artUrl}#article`,
      headline: art.Title,
      url: artUrl,
      ...(imgUrl ? { image: [imgUrl] } : {}),
      ...(art.Sections?.length
        ? {
            hasPart: art.Sections.map((section) => ({
              '@type': 'WebPageElement',
              '@id': artUrl + '#' + encodeURIComponent(section.id),
              name: section.name
            }))
          }
        : {}),
      datePublished: isoDate,
      dateModified: seoDate(art.UpdatedAt) || undefined,
      author: [
        brandAuthor
          ? { '@type': 'Organization', '@id': ORG_AT_ID, name: art.Author, url: absUrl('/') }
          : { '@type': 'Person', name: art.Author }
      ],
      publisher: getPublisher(),
      mainEntityOfPage: { '@type': 'WebPage', '@id': artUrl },
      inLanguage: 'zh-TW',
      about: GECKO_TAXONS,
      description,
      articleSection: art.Category || undefined,
      articleBody: articleBodyTrimmed || undefined,
      wordCount: wordCount || undefined,
      keywords: kwArray.length ? kwArray : undefined,
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: summary.value ? ['h1', '.reader-summary'] : ['h1']
      }
    }

    // 問答未顯示在本文，不輸出隱藏的 FAQ 標記；可見問答由 FAQ 頁負責。
    const webPageLd = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': artUrl,
      url: artUrl,
      name: art.Title,
      inLanguage: 'zh-TW',
      isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
      ...(imgUrl ? { primaryImageOfPage: { '@type': 'ImageObject', url: imgUrl } } : {}),
      datePublished: isoDate,
      dateModified: seoDate(art.UpdatedAt) || undefined,
      mainEntity: blogPosting
    }

    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '首頁',
          item: 'https://www.genckobreeding.com/home'
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: SITE_NAV_LABELS['/articles'],
          item: 'https://www.genckobreeding.com/articles'
        },
        { '@type': 'ListItem', position: 3, name: art.Title, item: artUrl }
      ]
    }

    return {
      title: art.Title,
      desc: description,
      keywords: art.Keywords || 'Gencko, 豹紋守宮, 肥尾守宮, 守宮品系, 守宮新手飼養',
      img: imgUrl,
      url: artUrl,
      section: art.Category || '',
      isoDate,
      authorName: art.Author || 'Gencko Breeding Studio',
      tags: kwArray,
      script:
        art.Status === 'Draft'
          ? []
          : [
              { type: 'application/ld+json', innerHTML: serializeJsonLd(webPageLd) },
              { type: 'application/ld+json', innerHTML: serializeJsonLd(breadcrumb) }
            ]
    }
  }

  // Fallback if not found
  return {
    title: articleError.value ? '文章暫時無法載入' : '文章不存在',
    desc: articleError.value ? '請檢查連線後再試一次。' : '找不到此文章',
    keywords: '',
    img: 'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85',
    url: `https://www.genckobreeding.com/articles/${encodeURIComponent(articleId.value)}`,
    section: '',
    isoDate: '',
    authorName: '',
    tags: [],
    script: []
  }
})

useHead({
  title: computed(() => siteData.value.title),
  meta: [
    { name: 'description', content: computed(() => siteData.value.desc) },
    { name: 'keywords', content: computed(() => siteData.value.keywords) },
    // Open Graph
    { property: 'og:title', content: computed(() => siteData.value.title) }, // 全域 titleTemplate 會處理品牌後綴，這裡不再手動加
    { property: 'og:description', content: computed(() => siteData.value.desc) },
    { property: 'og:image', content: computed(() => siteData.value.img) },
    { property: 'og:url', content: computed(() => siteData.value.url) },
    { property: 'og:type', content: 'article' },
    // Article-specific OG（FB / LinkedIn 爬蟲使用）
    { property: 'article:published_time', content: computed(() => siteData.value.isoDate) },
    { property: 'article:author', content: computed(() => siteData.value.authorName) },
    { property: 'article:section', content: computed(() => siteData.value.section) },
    { property: 'article:tag', content: computed(() => siteData.value.tags.join(', ')) },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: computed(() => siteData.value.title) },
    { name: 'twitter:description', content: computed(() => siteData.value.desc) },
    { name: 'twitter:image', content: computed(() => siteData.value.img) }
  ],
  link: [{ rel: 'canonical', href: computed(() => siteData.value.url) }],
  script: computed(() => siteData.value.script)
})

const goBack = () => {
  store.readingArticle = null
  const previous = window.history.state.back
  if (previous && previous.split('?')[0] === '/articles') router.back()
  else router.push('/articles')
}

// 🌟 相關文章：同分類優先，其次任意文章，排除自身，最多 4 篇
const relatedArticles = computed(() => {
  if (!readingArticle.value || !store.articlesList.length) return []
  const self = readingArticle.value.ID
  const cat = readingArticle.value.Category
  const selfKws = (readingArticle.value.Keywords || '')
    .toLowerCase()
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)

  const scored = store.articlesList
    .filter((a) => a.ID !== self)
    .map((a) => {
      let score = 0
      if (a.Category === cat) score += 3
      const aKws = (a.Keywords || '')
        .toLowerCase()
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
      score += selfKws.filter((k) => aKws.includes(k)).length
      return { ...a, _score: score }
    })
    .sort((a, b) => b._score - a._score || (b.ImageURL ? 1 : 0) - (a.ImageURL ? 1 : 0))
  return scored.slice(0, 4)
})

// 同篇錨點與延伸閱讀共用此元件。歷史索引區分重複網址，僅在本文就緒後補位。
if (import.meta.client) {
  const readings = new Map()
  let position = history.state?.position
  let target = null
  let frame = 0
  let observer

  function cancelReading() {
    cancelAnimationFrame(frame)
    observer?.disconnect()
    target = null
  }

  // 初次載入和同篇切換時，瀏覽器或路由仍可能在正文排版後貼頂。
  function checkHeading() {
    if (!target?.id || !content.value || route.fullPath !== target.path) return
    const heading = Array.from(content.value.querySelectorAll('h2, h3')).find(
      (item) => item.id === target.id
    )
    if (heading && Math.abs(heading.getBoundingClientRect().top) <= 1) alignReading()
  }

  function alignReading(event) {
    if (
      event?.type === 'load' &&
      event.target !== document &&
      !content.value?.contains(event.target)
    )
      return
    if (!target || !content.value || pending.value || !readingArticle.value) return
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const body = content.value
        if (
          !body ||
          !target ||
          target.path !== route.fullPath ||
          position !== history.state?.position
        )
          return
        if (target.top != null) {
          // 圖片延遲時共用路由可能只捲到暫時的上限，待原高度恢復再一次定位。
          if (body.clientWidth === target.width && body.offsetHeight < target.height) return
          if (window.scrollY !== target.top)
            window.scrollTo({ top: target.top, behavior: 'instant' })
        } else {
          const headings = Array.from(body.querySelectorAll('h2, h3'))
          const index = headings.findIndex((heading) => heading.id === target.id)
          if (index < 0) return cancelReading()
          const heading = headings[index]
          const offset = parseFloat(getComputedStyle(heading).scrollMarginTop)
          const top = Math.max(0, window.scrollY + heading.getBoundingClientRect().top - offset)
          if (Math.abs(window.scrollY - top) > 0.5) window.scrollTo({ top, behavior: 'instant' })
          selectedChapter.value = String(index)
        }
        if (
          document.readyState === 'complete' &&
          Array.from(body.querySelectorAll('img')).every(
            (img) => img.complete || img.loading === 'lazy'
          )
        ) {
          if (target.id) observer?.disconnect()
          else cancelReading()
        }
      })
    })
  }

  function prepareReading() {
    position = history.state?.position
    if (!target || target.path !== route.fullPath || !content.value) return
    observer?.disconnect()
    observer = new ResizeObserver(alignReading)
    observer.observe(content.value)
    alignReading()
  }

  function anchorTarget(to) {
    if (!to.hash) return null
    try {
      const id = decodeURIComponent(to.hash.slice(1))
      return id ? { path: to.fullPath, id } : null
    } catch {
      return null
    }
  }

  onBeforeRouteUpdate((to, from) => {
    cancelReading()
    const next = history.state?.position
    if (Number.isInteger(position) && readingArticle.value && !pending.value) {
      readings.set(position, {
        path: from.fullPath,
        top: window.scrollY,
        width: content.value?.clientWidth,
        height: content.value?.offsetHeight
      })
    }
    const saved = readings.get(next)
    target = next !== position && saved?.path === to.fullPath ? saved : anchorTarget(to)
  })
  watch([() => route.fullPath, content, pending, readingArticle], prepareReading, { flush: 'post' })

  const resumeAnchoring = () => {
    if (!chapterDisposed) initialTypesetting.value = false
  }
  const onReadingInput = () => {
    resumeAnchoring()
    cancelReading()
  }
  const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown']
  onMounted(() => {
    document.fonts.ready.then(resumeAnchoring)
    // 重整與跨文件返回沿用瀏覽器的閱讀位置，避免把使用者拉回網址中的舊章節。
    const navigation = performance.getEntriesByType('navigation')[0]
    if (navigation?.type !== 'reload' && navigation?.type !== 'back_forward') {
      target = anchorTarget(route)
      prepareReading()
    }
    for (const event of inputs) window.addEventListener(event, onReadingInput, { passive: true })
    window.addEventListener('load', alignReading, true)
    window.addEventListener('scroll', checkHeading, { passive: true })
  })
  onBeforeRouteLeave(cancelReading)
  onBeforeUnmount(() => {
    cancelReading()
    for (const event of inputs) window.removeEventListener(event, onReadingInput)
    window.removeEventListener('load', alignReading, true)
    window.removeEventListener('scroll', checkHeading)
  })
}

useContentResponse(readingArticle, pending, articleError, articleRequest)
useHead(() => ({
  meta:
    readingArticle.value?.Status === 'Draft'
      ? [{ name: 'robots', content: 'noindex, nofollow' }]
      : []
}))
</script>

<template>
  <div class="site-document-page field-note" @focusin="revealReaderFocus">
    <div v-if="pending" class="detail-read-state" style="text-align: center; color: #888">
      <div class="loader" style="margin: 0 auto 20px auto"></div>
      <p>文章載入中...</p>
    </div>

    <div v-else-if="articleError" class="reader-load-error" role="alert">
      <h2>文章暫時無法載入</h2>
      <p>請檢查連線後再試一次。</p>
      <div class="reader-error-actions">
        <button type="button" class="btn-app" @click="retryArticle()">重新載入文章</button>
        <button type="button" class="btn-app" @click="goBack">返回列表</button>
      </div>
    </div>
    <div
      v-else-if="!readingArticle"
      class="detail-read-state"
      style="text-align: center; color: #888"
    >
      <h2>找不到此文章或文章已下架</h2>
      <button
        type="button"
        @click="goBack"
        class="btn-app btn-app--ghost btn-app--md btn-app--pill"
        style="margin: var(--site-section-space) auto; justify-content: center"
      >
        返回列表
      </button>
    </div>

    <div v-else class="article-page" data-testid="article-reader-shell">
      <article class="reader-container">
        <header class="reader-header">
          <div class="route">
            <button
              type="button"
              @click="goBack"
              class="btn-app btn-app--ghost btn-app--md btn-app--pill"
            >
              返回列表
            </button>
            <span>GENCKO　/　FIELD JOURNAL</span>
          </div>
          <div class="reader-meta">
            <span v-if="readingArticle.Status === 'Draft'" class="article-draft-badge">
              草稿預覽
            </span>
            <span class="reader-category">{{ readingArticle.Category }}</span>
            <time :datetime="readingArticle.PublishDate">
              {{ fmtDate(readingArticle.PublishDate) }}
            </time>
            <span>{{ readingArticle.Author }}</span>
          </div>
          <h1>{{ readingArticle.Title }}</h1>
          <p v-if="summary" class="reader-summary">{{ summary }}</p>
        </header>
        <div class="spread">
          <aside>
            <div v-if="coverUrl" class="article-hero-image">
              <ArticleImage
                :src="coverUrl"
                :alt="readingArticle.Title"
                sizes="(min-width: 1600px) 1600px, 94vw"
                loading="eager"
                retryable
              />
            </div>
            <nav class="reader-context-nav" aria-label="文章延伸路徑">
              <NuxtLink class="btn-app btn-app--ghost btn-app--sm" no-prefetch to="/articles">
                知識文章
              </NuxtLink>

              <NuxtLink class="btn-app btn-app--ghost btn-app--sm" no-prefetch to="/care">
                飼養指南
              </NuxtLink>

              <NuxtLink class="btn-app btn-app--ghost btn-app--sm" no-prefetch to="/genes">
                基因圖鑑
              </NuxtLink>

              <NuxtLink class="btn-app btn-app--ghost btn-app--sm" no-prefetch to="/hospital">
                特寵醫院
              </NuxtLink>
            </nav>
          </aside>
          <div class="reader-reading-track" aria-hidden="true"><span /></div>
          <nav
            v-if="outline.length > 1"
            ref="chapterBar"
            class="reader-outline"
            aria-label="文章章節"
          >
            <button
              class="ui-press ui-compact"
              v-for="(item, index) in outline"
              :key="item.id"
              type="button"
              :aria-current="selectedChapter === item.id ? 'location' : undefined"
              :title="item.label"
              @click="goToChapter(item.id)"
            >
              <b aria-hidden="true" :data-number="String(index + 1).padStart(2, '0')" />
              <span>{{ item.label }}</span>
            </button>
          </nav>
          <div
            ref="content"
            class="reader-content"
            :class="{ 'reader-typesetting': initialTypesetting }"
            v-html="readingArticle.Content"
          ></div>
        </div>

        <!-- 🌟 E-E-A-T 作者資訊卡：提升 AI 引用可信度 & 品牌識別 -->
        <div class="author-card credits" itemscope itemtype="https://schema.org/Organization">
          <img
            src="/logo.png"
            alt="Gencko Studio Logo"
            class="author-avatar"
            itemprop="logo"
            loading="lazy"
          />
          <div class="author-info">
            <div class="author-name" itemprop="name">Gencko Studio</div>
            <div class="author-role">專業豹紋守宮（Eublepharis macularius）繁育工作室</div>
            <p class="author-bio" itemprop="description">
              致力於豹紋守宮與肥尾守宮的科學化選育，提供基因計算工具、飼養知識專欄與線上競標服務。
            </p>
            <div class="author-links">
              <a
                href="https://www.instagram.com/gencko_breeding"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-app btn-app--ghost btn-app--sm"
                itemprop="sameAs"
              >
                Instagram
              </a>
              <a
                href="https://www.facebook.com/profile.php?id=61579393505049"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-app btn-app--ghost btn-app--sm"
                itemprop="sameAs"
              >
                Facebook
              </a>
            </div>
          </div>
        </div>
      </article>
      <!-- 🌟 相關文章（內部連結 + SEO 停留時間）-->
      <section v-if="relatedArticles.length > 0" class="more-notes">
        <h2 class="related-title">延伸閱讀</h2>
        <div class="note-grid">
          <NuxtLink
            no-prefetch
            v-for="art in relatedArticles"
            :key="art.ID"
            :to="`/articles/${art.ID}`"
            class="related-art-card ui-card"
            style="text-decoration: none; color: inherit"
          >
            <div class="related-art-img-wrap">
              <ArticleImage
                :src="art.ImageURL ? getCleanUrl(art.ImageURL, 700) : undefined"
                :alt="art.Title"
              />
            </div>
            <div class="related-art-info">
              <span v-if="art.Status === 'Draft'" class="article-draft-badge">草稿預覽</span>
              <span class="related-art-cat">{{ art.Category }}</span>
              <div class="note-title">
                <span>{{ art.Title }}</span>
                <span class="outward" aria-hidden="true">↗</span>
              </div>
            </div>
          </NuxtLink>
        </div>
      </section>

      <button
        type="button"
        @click="goBack"
        class="btn-app btn-app--ghost btn-app--md btn-app--pill"
        style="margin: var(--site-section-space) auto; justify-content: center"
      >
        返回列表
      </button>
    </div>
  </div>
</template>

<style scoped>
.field-note {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: var(--site-card-pad);
  padding-block: var(--site-page-top-space) var(--site-section-space);
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
#main-content .field-note .article-page .reader-container,
.field-note .article-page {
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0;
}
.route,
.reader-meta,
.reader-context-nav,
.credits,
.author-links,
.note-title {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.route,
.note-title {
  justify-content: space-between;
}
.route span,
.reader-category,
.related-art-cat,
.outward,
.reader-outline b {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.reader-category {
  margin: 0;
  font-size: 15px;
}
.reader-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 0 var(--site-grid-gap);
  margin-bottom: var(--site-stack-gap);
}
.reader-header .route {
  gap: var(--site-grid-gap);
}
.reader-header .reader-meta {
  justify-content: flex-end;
  gap: var(--site-grid-gap);
}
.reader-header h1,
.reader-summary {
  grid-column: 1/-1;
}
.reader-header h1 {
  margin: 0;
  text-wrap: balance;
}
.reader-meta,
.reader-summary,
.author-bio {
  color: var(--txt-muted);
}
.reader-summary {
  font-size: clamp(17px, 1.35vw, 24px);
  margin: 0;
  border-inline-start: 3px solid var(--pri);
  padding-inline-start: var(--site-card-pad);
  max-width: 62em;
}
.spread {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  align-items: start;
  gap: clamp(16px, 2vw, 36px);
}
.spread aside {
  position: sticky;
  top: calc(var(--site-nav-height, 64px) + var(--site-grid-gap));
  grid-column: 2;
  grid-row: 1;
  min-width: 0;
}
.article-hero-image {
  aspect-ratio: 1.6;
  overflow: hidden;
  border-radius: 22px;
  background: var(--soft);
}
.article-hero-image :deep(img),
.related-art-img-wrap :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.reader-context-nav {
  margin-block: var(--site-grid-gap) 0;
  gap: 4px;
  justify-content: space-evenly;
  background: var(--soft);
  padding: 6px;
  border-radius: 14px;
}
#main-content .article-page .spread .reader-content {
  width: 100%;
  grid-column: 1;
  grid-row: 1;
  max-width: 46em;
  margin: 0 auto;
  padding: 0;
  min-width: 0;
  color: var(--txt);
  font-size: clamp(17px, 1.31vw, 23px);
  line-height: 1.9;
}
.reader-content :deep(:is(h2, h3)) {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + 12px);
  line-height: 1.5;
}
#main-content .spread .reader-content :deep(h2) {
  border-inline-start: 4px solid var(--pri);
  padding-inline-start: var(--site-card-pad);
  margin-block: 1em 0.45em;
}
#main-content .spread .reader-content :deep(h3) {
  margin-block: 0.9em 0.4em;
  font-weight: 700;
}
#main-content .spread .reader-content :deep(:first-child:is(h2, h3)) {
  margin-top: 0;
}
@media (scripting: enabled) {
  .reader-typesetting {
    overflow-anchor: none;
  }
}

.reader-content :deep(a) {
  text-decoration: underline;
  text-underline-offset: 0.18em;
}
.reader-content :deep(table) {
  overscroll-behavior-inline: contain;
}
.reader-content :deep(:is(td, th)) {
  min-width: 6em;
}
.reader-content :deep(figcaption) {
  line-height: 1.65;
  text-align: center;
}
#main-content .spread .reader-content :deep(h2)::before {
  display: none;
}
.reader-content :deep(:is(h2, h3):focus-visible) {
  outline: 2px solid var(--pri);
  outline-offset: 3px;
}
.reader-content :deep(:is(p, ul, ol)) {
  margin: 0 0 0.75em;
}
.reader-content :deep(:is(ul, ol)) {
  padding-inline-start: 1.35em;
}
.reader-content :deep([style*='color: #666']),
.reader-content :deep([style*='color:#666']) {
  color: var(--txt-muted) !important;
}
.reader-content :deep(li::marker),
.reader-content :deep(a) {
  color: var(--pri);
}
.reader-content :deep(blockquote) {
  margin: 1em 0;
  padding: 1em;
  background: var(--tint);
  border-inline-start: 3px solid var(--pri);
}
.reader-content :deep(img) {
  max-width: 100%;
  height: auto;
}
.reader-content :deep(figure) {
  margin: 1em 0;
}
.reader-content :deep(pre) {
  overflow: auto;
}
.credits {
  margin: var(--site-section-space) 0;
  background: var(--soft);
  padding: var(--pad);
  border-radius: 22px;
  gap: var(--site-grid-gap);
}
.author-avatar {
  width: 76px;
  border-radius: 50%;
}
.author-info {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  min-width: 0;
}
.author-name {
  font-size: 22px;
  font-weight: 750;
}
.author-bio {
  margin: 5px 0;
  font-size: 15px;
}
.author-links {
  grid-row: 1/4;
  grid-column: 2;
  margin-left: 16px;
}
.related-title {
  margin: 0 0 var(--site-stack-gap);
}
.note-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: var(--site-grid-gap);
}
.note-grid .related-art-card {
  display: block;
  padding: 0;
  box-shadow: none;
  border: none;
  background: transparent;
}
.related-art-img-wrap {
  overflow: hidden;
  aspect-ratio: 1.8;
  background: var(--soft);
  border-radius: 16px;
}
.related-art-info {
  padding: var(--site-stack-gap) 0;
}
.note-title {
  font-size: 18px;
  font-weight: 700;
  flex-wrap: nowrap;
}
.outward {
  font-size: 18px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .related-art-img-wrap :deep(img) {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .related-art-card:hover :deep(img) {
    transform: scale(1.05);
  }
  .related-art-card:hover .note-title {
    color: var(--pri);
  }
}
@media (max-width: 900px) {
  .reader-header,
  .author-info {
    display: block;
  }
  .reader-header .reader-meta {
    justify-content: flex-start;
    margin: 0;
    font-size: 14px;
  }
  .spread {
    display: block;
  }
  .spread aside {
    position: static;
    margin-bottom: var(--site-grid-gap);
  }
  .article-hero-image {
    aspect-ratio: 2.65;
    max-height: 230px;
    border-radius: 16px;
  }
  .reader-context-nav {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .credits {
    align-items: start;
    gap: 12px;
  }
  .author-avatar {
    width: 44px;
  }
  .author-links {
    margin: 8px 0 0;
    gap: 0;
  }
  .note-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--site-grid-gap);
  }
  .note-title {
    font-size: 16px;
  }
  .outward {
    display: none;
  }
  .route span {
    font-size: 10px;
  }
  .route {
    gap: 4px;
  }
}
@media (max-width: 767px) {
  .reader-content :deep(:is(h2, h3)) {
    scroll-margin-top: 12px;
  }
  #main-content .field-note .reader-header .reader-meta {
    font-size: 14px !important;
  }
  .reader-summary {
    padding-inline-start: 10px;
  }
  .author-links {
    gap: var(--site-stack-gap);
  }
  .credits .author-info {
    min-width: min(100%, 210px);
  }
  .note-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .note-grid .related-art-card {
    display: grid;
    grid-template-columns: clamp(88px, 25vw, 144px) minmax(0, 1fr);
    align-items: center;
    gap: var(--site-card-pad);
    padding-block: var(--site-stack-gap);
    border-bottom: 1px solid var(--bd);
  }
  .related-art-img-wrap {
    aspect-ratio: 1.6;
    border-radius: 12px;
  }
  .related-art-info {
    padding: 0;
  }
}
@media (max-height: 650px) {
  .spread aside {
    position: static;
  }
}
.reader-error-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
/* 為底部章節列預留空間，讓頁尾操作仍可完整捲入畫面。 */
:global(.cont:has(.reader-outline)) {
  --article-chapter-max-height: min(25dvh, 112px);
  overflow-x: clip;
  padding-bottom: calc(var(--page-dock-bottom, 0px) + var(--article-chapter-max-height) + 16px);
}
.field-note :deep(:focus-visible:not(.reader-outline button)) {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + env(safe-area-inset-top, 0px) + 12px);
  scroll-margin-bottom: calc(
    var(--page-dock-bottom, 0px) + var(--article-chapter-max-height, 0px) + 15px
  );
}
@media (max-width: 767px) {
  .field-note :deep(:focus-visible:not(.reader-outline button)) {
    scroll-margin-top: 12px;
  }
}
.reader-outline {
  position: fixed;
  inset-inline: 0;
  bottom: calc(var(--page-dock-bottom, 0px) + 3px);
  z-index: 900;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 120px), 1fr));
  align-items: stretch;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 6px var(--site-content-gutter, 16px);
  gap: 6px;
  max-height: var(--article-chapter-max-height);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  font-size: 0.86rem;
  background: var(--card-bg-solid);
  border-block: 1px solid var(--bd);
}
.reader-outline button {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 6px 12px;
  color: var(--txt-muted);
  background: transparent;
  border: 1px solid var(--bd);
  border-radius: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  font: inherit;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--motion-duration-fast) var(--motion-ease-out),
    background-color var(--motion-duration-fast) var(--motion-ease-out),
    color var(--motion-duration-fast) var(--motion-ease-out);
}
.reader-outline b {
  flex: none;
  white-space: nowrap;
}
.reader-outline b::before {
  content: attr(data-number);
}
.reader-outline button > span {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.reader-outline button[aria-current] {
  border-color: var(--pri);
  background: color-mix(in srgb, var(--pri) 7%, var(--card-bg-solid));
  color: var(--pri);
}
.reader-outline button:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: -2px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .reader-outline button:hover {
    border-color: var(--pri);
    color: var(--pri);
  }
}
@media (prefers-reduced-motion: reduce) {
  .reader-outline button {
    transition: none;
  }
}
</style>
<style scoped>
/* 正文自己的時間軸：封面、頁尾與延伸閱讀不會灌入閱讀進度。 */
.reader-reading-track {
  display: none;
}
@supports (animation-timeline: view()) and (timeline-scope: --reading-body) {
  .reader-container {
    timeline-scope: --reading-body;
  }
  .reader-content {
    view-timeline-name: --reading-body;
    view-timeline-axis: block;
  }
  .reader-reading-track {
    display: block;
    position: fixed;
    inset-inline: 0;
    bottom: var(--page-dock-bottom);
    z-index: 1000;
    height: 3px;
    background: var(--bd);
  }
  .reader-reading-track > span {
    display: block;
    height: 100%;
    background: var(--pri);
    transform-origin: left;
    animation: reading-body-progress linear both;
    animation-timeline: --reading-body;
    animation-range: contain 0% contain 100%;
  }
  @keyframes reading-body-progress {
    from {
      transform: scaleX(0);
    }
    to {
      transform: scaleX(1);
    }
  }
}
</style>

<style scoped>
.detail-read-state {
  padding: var(--site-section-space) 0;
}
@media (max-width: 767px) {
  /* 載入與查無資料沿用相同緊湊節奏，保留清楚的返回操作。 */
  .detail-read-state {
    padding: 16px 0;
    color: var(--txt) !important;
    opacity: 1 !important;
  }
  .detail-read-state h2 {
    font-size: 20px;
    line-height: 1.4;
    margin: 0 0 8px;
  }
  .detail-read-state p {
    margin: 6px 0;
  }
  .detail-read-state .loader {
    margin-bottom: 10px !important;
  }
  .detail-read-state :deep(.nav-action-row),
  .detail-read-state > button {
    margin: 10px auto 0 !important;
  }
  /* 這些入口已整合在手機底部導覽，正文前不再重複占一排。 */
  .reader-context-nav {
    display: none;
  }
}
</style>
