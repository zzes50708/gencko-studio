<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { reviewedArticleSummary } from '~/utils/reviewed-article-summary'
import { GECKO_TAXONS } from '~/utils/seo-schemas'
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
      const lenis = window.__lenis
      if (lenis) {
        lenis.resize()
        lenis.scrollTo(top, { immediate: true, force: true })
      } else window.scrollTo({ top, behavior: 'instant' })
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
    const linkedContent = autoLinkGenes(reviewedArticleContent(id, data.content), geneNames)

    return {
      ID: data.id,
      Status: data.status,
      Title: data.title,
      Category: data.category,
      Summary: reviewedArticleSummary(data.id, data.summary),
      Content: linkedContent,
      ImageURL: data.image_url,
      Author: data.author || 'Gencko Studio',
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

// HTML → 純文字（給 articleBody / wordCount 用，AI 可直接吃）
const htmlToText = (html) => {
  if (!html) return ''
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}
const summary = computed(() => htmlToText(readingArticle.value?.Summary))
const coverUrl = computed(() => getCleanUrl(readingArticle.value?.ImageURL))

const siteData = computed(() => {
  if (readingArticle.value) {
    const art = readingArticle.value
    const imgUrl = coverUrl.value
    const artUrl = `https://www.genckobreeding.com/articles/${art.ID}`

    // 沒有真實發佈日期時省略，不把抓取當下時間當作文章更新。
    const isoDate = seoDate(art.PublishDate)

    // 純文字內文 + 字數（截 5000 字避免 schema.org payload 過大）
    const plainBody = htmlToText(art.Content)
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
      image: [imgUrl],
      datePublished: isoDate,
      dateModified: seoDate(art.UpdatedAt) || undefined,
      author: [
        {
          '@type': !art.Author || /gencko/i.test(art.Author) ? 'Organization' : 'Person',
          name: art.Author || 'Gencko Breeding Studio',
          url: 'https://www.genckobreeding.com/about'
        }
      ],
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
      },
      mainEntityOfPage: { '@type': 'WebPage', '@id': artUrl },
      inLanguage: 'zh-TW',
      about: GECKO_TAXONS,
      description: art.Summary,
      articleSection: art.Category || undefined,
      articleBody: articleBodyTrimmed || undefined,
      wordCount: wordCount || undefined,
      keywords: kwArray.length ? kwArray : undefined,
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', '.reader-content']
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
      primaryImageOfPage: { '@type': 'ImageObject', url: imgUrl },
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
      desc: art.Summary || 'Gencko Breeding Studio 專業爬蟲與守宮飼養專欄。',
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

useContentResponse(readingArticle, pending, articleError, articleRequest)
useHead(() => ({
  meta:
    readingArticle.value?.Status === 'Draft'
      ? [{ name: 'robots', content: 'noindex, nofollow' }]
      : []
}))
</script>

<template>
  <div class="site-document-page">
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
        style="margin: 20px auto; justify-content: center"
      >
        返回列表
      </button>
    </div>

    <div v-else class="article-page" data-testid="article-reader-shell">
      <div class="article-document-meta" aria-label="文章閱讀說明">
        <span>GENCKO FIELD JOURNAL</span>
        <span>READ / SAVE / APPLY</span>
      </div>
      <article class="reader-container">
        <header class="reader-header">
          <span v-if="readingArticle.Status === 'Draft'" class="article-draft-badge">草稿預覽</span>
          <div class="reader-category">{{ readingArticle.Category }}</div>
          <h1>{{ readingArticle.Title }}</h1>
          <div class="reader-meta">
            <time :datetime="readingArticle.PublishDate">
              {{ fmtDate(readingArticle.PublishDate) }}
            </time>
            <span>{{ readingArticle.Author }}</span>
            <span>GENCKO FIELD NOTE</span>
          </div>
          <p v-if="summary" class="reader-summary">{{ summary }}</p>
        </header>
        <div class="reader-actions">
          <button
            type="button"
            @click="goBack"
            class="btn-app btn-app--ghost btn-app--md btn-app--pill"
          >
            返回列表
          </button>
          <nav class="reader-context-nav" aria-label="文章延伸路徑">
            <NuxtLink no-prefetch to="/articles">知識文章</NuxtLink>
            <span aria-hidden="true">/</span>
            <NuxtLink no-prefetch to="/care">飼養指南</NuxtLink>
            <span aria-hidden="true">/</span>
            <NuxtLink no-prefetch to="/genes">基因圖鑑</NuxtLink>
            <span aria-hidden="true">/</span>
            <NuxtLink no-prefetch to="/hospital">特寵醫院</NuxtLink>
          </nav>
        </div>
        <div v-if="coverUrl" class="article-hero-image">
          <ArticleImage
            :src="coverUrl"
            :alt="readingArticle.Title"
            sizes="(min-width: 1600px) 1600px, 94vw"
            loading="eager"
            retryable
          />
        </div>
        <div class="reader-reading-track" aria-hidden="true"><span /></div>
        <nav v-if="outline.length > 1" class="reader-outline" aria-label="文章章節">
          <button
            v-for="item in outline"
            :key="item.id"
            type="button"
            :aria-current="selectedChapter === item.id ? 'location' : undefined"
            :title="item.label"
            @click="goToChapter(item.id)"
          >
            <span>{{ item.label }}</span>
          </button>
        </nav>
        <div ref="content" class="reader-content" v-html="readingArticle.Content"></div>

        <!-- 🌟 E-E-A-T 作者資訊卡：提升 AI 引用可信度 & 品牌識別 -->
        <div class="author-card" itemscope itemtype="https://schema.org/Organization">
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
                class="author-link"
                itemprop="sameAs"
              >
                Instagram
              </a>
              <a
                href="https://www.facebook.com/profile.php?id=61579393505049"
                target="_blank"
                rel="noopener noreferrer"
                class="author-link"
                itemprop="sameAs"
              >
                Facebook
              </a>
              <NuxtLink no-prefetch to="/about" class="author-link">關於我們</NuxtLink>
            </div>
          </div>
        </div>
      </article>
      <!-- 🌟 相關文章（內部連結 + SEO 停留時間）-->
      <section v-if="relatedArticles.length > 0" class="related-articles-section">
        <h2 class="related-title">延伸閱讀</h2>
        <div class="related-articles-grid">
          <NuxtLink
            no-prefetch
            v-for="art in relatedArticles"
            :key="art.ID"
            :to="`/articles/${art.ID}`"
            class="related-art-card"
            style="text-decoration: none; color: inherit"
          >
            <div class="related-art-img-wrap">
              <ArticleImage
                :src="art.ImageURL ? getCleanUrl(art.ImageURL, 300) : undefined"
                :alt="art.Title"
              />
            </div>
            <div class="related-art-info">
              <span v-if="art.Status === 'Draft'" class="article-draft-badge">草稿預覽</span>
              <span class="related-art-cat">{{ art.Category }}</span>
              <div class="related-art-title editorial-card-title">
                <span>{{ art.Title }}</span>
                <span class="editorial-card-arrow" aria-hidden="true">↗</span>
              </div>
            </div>
          </NuxtLink>
        </div>
      </section>

      <button
        type="button"
        @click="goBack"
        class="btn-app btn-app--ghost btn-app--md btn-app--pill"
        style="margin: 20px auto; justify-content: center"
      >
        返回列表
      </button>
    </div>
  </div>
</template>

<style scoped>
.article-page {
  max-width: 1180px;
  margin: 0 auto;
  padding: 8px 18px 48px;
}

.article-document-meta {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 0 0 14px;
  border-bottom: 1px solid var(--bd);
  color: var(--txt-muted);
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.article-document-meta span:first-child {
  color: var(--pri);
}

.reader-context-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  color: var(--txt-muted);
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.reader-context-nav a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-min-height);
  color: var(--txt);
  text-decoration: none;
}

.reader-container {
  position: relative;
  max-width: 900px;
  margin: 0 auto;
  overflow: clip;
  border: 1px solid var(--bd);
  border-radius: calc(var(--radius-lg) + 8px);
  background: var(--card-bg);
  box-shadow: var(--shadow-card);
}

.article-hero-image {
  position: relative;
  width: 100%;
  min-height: 0;
  max-height: none;
  overflow: hidden;
  border-bottom: 1px solid var(--bd);
}

.article-hero-image::after {
  content: '';
  position: absolute;
  inset: auto 0 0;
  height: 45%;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.5));
  pointer-events: none;
}

.article-hero-image img {
  display: block;
  width: 100% !important;
  max-width: none;
  height: auto !important;
  object-fit: contain;
}
/* 正文維持可讀字級，透過章節與段落節奏縮短閱讀高度。 */
@media (max-width: 767px) {
  .reader-content {
    padding-block: 12px 6px;
  }
  .reader-content :deep(h2) {
    margin-block: 24px 10px;
  }
  .reader-content :deep(h3) {
    margin-block: 18px 8px;
  }
  .reader-content :deep(h2:first-child),
  .reader-content :deep(h3:first-child) {
    margin-top: 8px;
  }
  .reader-content :deep(p),
  .reader-content :deep(ul),
  .reader-content :deep(ol) {
    margin-bottom: 12px;
  }
  .reader-content :deep(p),
  .reader-content :deep(li) {
    line-height: 1.75;
  }
  .reader-content :deep(blockquote) {
    margin-block: 14px;
    padding: 10px 12px;
  }
  .reader-content :deep(img),
  .reader-content :deep(table) {
    margin-block: 16px;
  }
  .author-card {
    padding-block: 12px;
    margin-top: 16px;
  }
  .related-articles-section {
    margin-top: 16px;
  }
}

.reader-header {
  max-width: 720px;
  margin: 0 auto;
  padding: clamp(28px, 6vw, 68px) clamp(20px, 6vw, 72px) 26px;
  border-bottom: 1px solid var(--bd);
}

.reader-category {
  display: inline-flex;
  margin-bottom: 16px;
  padding: 5px 10px;
  border: 1px solid var(--bd-hover);
  border-radius: 999px;
  color: var(--pri);
  font-size: 0.75rem;
  font-weight: 900;
  letter-spacing: 0.1em;
}

.reader-header h1 {
  margin: 0;
  color: var(--txt);
  font-size: clamp(2rem, 5vw, 4.4rem);
  line-height: 1.08;
  letter-spacing: -0.045em;
}

.reader-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-top: 20px;
  color: var(--txt-muted);
  font-size: 0.78rem;
  font-weight: 700;
}

.reader-content {
  max-width: 720px;
  margin: 0 auto;
  padding: 34px clamp(20px, 6vw, 72px) 10px;
  color: var(--txt);
  font-size: clamp(1rem, 1.25vw, 1.08rem);
  line-height: 1.95;
}

.reader-content :deep(h2),
.reader-content :deep(h3) {
  color: var(--txt);
  line-height: 1.3;
  text-wrap: balance;
}

.reader-content :deep(h2) {
  margin: 2.4em 0 0.7em;
  padding-left: 14px;
  border-left: 4px solid var(--pri);
  font-size: clamp(1.35rem, 2.4vw, 1.9rem);
}

.reader-content :deep(h3) {
  margin: 2em 0 0.6em;
  font-size: clamp(1.12rem, 2vw, 1.4rem);
}

.reader-content :deep(p),
.reader-content :deep(ul),
.reader-content :deep(ol) {
  margin: 0 0 1.35em;
}

.reader-content :deep(blockquote) {
  margin: 2em 0;
  padding: 20px 24px;
  border: 0;
  border-left: 4px solid var(--pri);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
  background: var(--pri-glow-soft);
  color: var(--txt);
  font-weight: 700;
}

.reader-content :deep(img) {
  display: block;
  width: 100% !important;
  max-width: 100% !important;
  height: auto !important;
  margin: 28px auto;
  border-radius: var(--radius-lg);
}

.reader-content :deep(figure) {
  width: 100% !important;
  max-width: 100% !important;
  margin: 28px 0;
}

.reader-content :deep(figure img) {
  margin: 0;
}

/* ── 自動內部連結（基因名 → /genes/<name>）── */
.reader-content :deep(.auto-gene-link) {
  color: var(--pri);
  text-decoration: underline;
  text-decoration-style: dotted;
  text-underline-offset: 2px;
  font-weight: 600;
  transition: opacity 0.2s;
}

/* ── E-E-A-T 作者資訊卡 ── */
.author-card {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  max-width: 720px;
  margin: 36px auto 0;
  padding: 20px;
  background: var(--card-bg);
  border: 1px solid var(--bd);
  border-radius: var(--radius-md);
  border-left: 3px solid var(--pri);
}
.author-avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  border: 2px solid var(--bd);
}
.author-info {
  flex: 1;
  min-width: 0;
}
.author-name {
  font-size: 1rem;
  font-weight: 900;
  color: var(--txt);
  margin-bottom: 2px;
}
.author-role {
  font-size: 0.78rem;
  color: var(--pri);
  font-weight: 600;
  margin-bottom: 8px;
}
.author-bio {
  font-size: 0.85rem;
  color: var(--txt);
  opacity: 0.75;
  line-height: 1.6;
  margin: 0 0 10px 0;
}
.author-links {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.author-link {
  font-size: 0.78rem;
  font-weight: bold;
  color: var(--txt);
  opacity: 0.6;
  text-decoration: none;
  border: 1px solid var(--bd);
  padding: 3px 10px;
  border-radius: 20px;
  transition: 0.2s;
}

@media (max-width: 768px) {
  .article-page {
    padding: 4px 10px 32px;
  }

  .reader-container {
    margin-top: 12px;
    border-radius: var(--radius-lg);
  }

  .article-hero-image,
  .article-hero-image img {
    min-height: 0;
    height: auto !important;
  }

  .reader-header {
    padding: 24px 18px 20px;
  }

  .reader-header h1 {
    font-size: clamp(1.8rem, 9vw, 2.8rem);
  }

  .reader-content {
    padding: 24px 18px 8px;
    line-height: 1.85;
  }

  .author-card {
    flex-direction: column;
    gap: 12px;
    padding: 14px;
  }
  .author-avatar {
    width: 44px;
    height: 44px;
  }
  .related-articles-grid {
    grid-template-columns: repeat(2, 1fr) !important;
    gap: 8px !important;
  }
  .related-art-title {
    font-size: 0.82rem !important;
  }
}

/* ── 延伸閱讀 ── */
.related-articles-section {
  margin-top: 32px;
}
.related-title {
  font-size: 1.1rem;
  font-weight: 900;
  color: var(--txt);
  border-left: 3px solid var(--pri);
  padding-left: 10px;
  margin-bottom: 14px;
}
.related-articles-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.related-art-card {
  background: var(--card-bg);
  border: 1px solid var(--bd);
  border-radius: var(--radius-md);
  overflow: hidden;
  transition:
    transform var(--transition),
    border-color var(--transition);
  cursor: pointer;
}
.related-art-img-wrap {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--card-bg);
}
.related-art-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--transition);
}
.related-art-img-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  background: rgba(128, 128, 128, 0.1);
}
.related-art-info {
  padding: 10px;
}
.related-art-cat {
  font-size: 0.68rem;
  color: var(--pri);
  font-weight: bold;
  background: var(--pri-glow-soft);
  padding: 2px 7px;
  border-radius: 10px;
  display: inline-block;
  margin-bottom: 5px;
}
.related-art-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--txt);
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.btn-app:focus-visible,
.author-link:focus-visible,
.related-art-card:focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 3px;
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .reader-context-nav a:hover {
    color: var(--pri);
  }
  .reader-content :deep(.auto-gene-link:hover) {
    opacity: 0.75;
  }

  .author-link:hover {
    opacity: 1;
    border-color: var(--pri);
    color: var(--pri);
  }

  .related-art-card:hover {
    transform: translateY(-3px);
    border-color: var(--bd-hover);
  }

  .related-art-card:hover .related-art-img-wrap img {
    transform: scale(1.04);
  }
}

@media (prefers-reduced-motion: reduce) {
  .reader-context-nav a,
  .reader-content :deep(.auto-gene-link),
  .author-link,
  .related-art-card,
  .related-art-img-wrap img {
    transition: none;
  }
}
/* 文章內容頁降低外框存在感，讓圖片與內文成為主體。 */
.article-page,
.article-hero-image,
.article-content,
.related-article-card {
  border-radius: 0;
  box-shadow: none;
}

.article-title,
.article-content h2,
.related-articles-section h2 {
  font-family: 'Noto Serif TC', serif;
  letter-spacing: -0.035em;
}

.article-hero-image {
  aspect-ratio: auto;
}

.article-hero-image img {
  object-fit: contain;
}

/* 閱讀頁移除裝飾膠囊與浮卡，讓標題、內文、作者資訊連成單一篇章。 */
.reader-container,
.reader-category,
.reader-content :deep(blockquote),
.reader-content :deep(img),
.author-card,
.author-link,
.related-art-card,
.related-art-img-wrap,
.related-art-cat {
  border-radius: 0;
  box-shadow: none;
}

.reader-category,
.related-art-cat {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--pri);
}

.reader-content :deep(blockquote) {
  background: transparent;
}

.author-card {
  padding: 20px 0;
  border-width: 1px 0 1px 3px;
  background: transparent;
}

.author-link {
  padding: 0 0 2px;
  border-width: 0 0 1px;
}

.related-articles-grid {
  gap: 0;
  border-top: 1px solid var(--bd);
  border-left: 1px solid var(--bd);
}

.related-art-card {
  border-width: 0 1px 1px 0;
  background: transparent;
}

.related-art-img-wrap {
  aspect-ratio: 1;
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .related-art-card:hover {
    transform: none;
    border-color: var(--pri);
  }
}
/* 閱讀頁保留正文內容格式，移除閱讀器與作者的外框。 */
.article-page {
  padding-top: 8px;
  padding-bottom: 24px;
}
.reader-container {
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  padding: 0;
}
.reader-header {
  padding-block: 18px;
  margin-bottom: 0;
  border-bottom: 0;
}
.reader-category {
  display: block;
  margin: 0;
  padding: 0;
  border: 0;
  line-height: 1.4;
}
.reader-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 16px;
  padding: 6px 0;
  border-bottom: 1px solid var(--bd);
}
.reader-actions > .btn-app {
  flex: none;
}
.reader-actions .reader-context-nav {
  margin: 0;
}
.reader-header h1 {
  font-family: var(--font-heading-zh);
  font-size: clamp(1.9rem, 4vw, 3.4rem);
  line-height: 1.4;
}
.reader-header,
.reader-content {
  overflow-wrap: anywhere;
}
.reader-summary {
  margin: 14px 0 0;
  color: var(--txt);
  line-height: 1.7;
}
.reader-content {
  width: 100%;
  max-width: none;
  margin-inline: 0;
}
.reader-content :deep(h2),
.reader-content :deep(h3) {
  font-family: var(--font-heading-zh);
  line-height: 1.5;
}
.reader-content :deep(p),
.reader-content :deep(li) {
  font-family: var(--font-body-zh);
  line-height: 1.8;
}
.reader-content :deep(a),
.author-link,
.reader-context-nav a {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.reader-content :deep(img) {
  width: 100% !important;
  max-width: 100%;
  height: auto !important;
  border-radius: 0;
}
.author-card {
  border: 0;
  border-block: 1px solid var(--bd);
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  padding: 18px 0;
  margin-top: 24px;
}
.related-articles-section {
  margin-top: 24px;
}
.related-art-card {
  border-radius: 0;
  box-shadow: none;
}
.related-art-title {
  font-family: var(--font-heading-zh);
  line-height: 1.5;
}
@media (max-width: 768px) {
  .reader-container {
    padding: 14px 0;
  }
}
/* 本頁返回與次要操作使用同一按鈕形式。 */
:deep(.app-back-btn),
.btn-app {
  border-radius: 2px;
  min-height: 44px;
  box-shadow: none;
  font-family: var(--font-body-zh);
}
:deep(.app-back-btn) {
  border: 1px solid var(--txt);
}

.reader-load-error {
  padding: 30px 0;
}
.reader-error-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
/* 為底部章節列預留空間，讓頁尾操作仍可完整捲入畫面。 */
:global(.cont:has(.reader-outline)) {
  --article-chapter-max-height: min(32dvh, 240px);
  overflow-x: clip;
  padding-bottom: calc(var(--page-dock-bottom, 0px) + var(--article-chapter-max-height) + 16px);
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
  border-radius: 4px;
  font: inherit;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--motion-duration-fast) var(--motion-ease-out),
    background-color var(--motion-duration-fast) var(--motion-ease-out),
    color var(--motion-duration-fast) var(--motion-ease-out);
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
.article-hero-image {
  aspect-ratio: 16 / 9;
  max-height: 460px;
  background: var(--card-bg);
}
.article-hero-image img {
  height: 100% !important;
  object-fit: cover;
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
  padding: 100px 0;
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
