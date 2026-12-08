<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { geneInheritanceSummary, reviewedGeneContent } from '~/utils/reviewed-gene-content'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useHead, useLazyAsyncData, useRoute, useSupabaseClient } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { sourceSegments } from '~/utils/source-links'

const route = useRoute()
const store = useMainStore()
const supabase = useSupabaseClient()
const isHydrated = ref(false)

onMounted(() => {
  isHydrated.value = true
})

const geneName = computed(() => String(route.params.id || '').trim())
const zeroGeneNote = computed(() =>
  geneName.value === '零'
    ? '購買或配對前，請確認 Zero 與無紋的個體紀錄及繁殖者採用的遺傳模型。'
    : ''
)

// [SEO] 為了在 SSR 期間取得資料，我們使用 useAsyncData。
// 若 Store 中已經存在該筆資料，則直接拿來用；否則向資料庫查詢。
const geneRequest = useLazyAsyncData(
  () => `gene-${geneName.value}`,
  async (_nuxt, { signal }) => {
    const name = geneName.value
    if (store.genePages && store.genePages.length > 0) {
      const found = store.genePages.find((g) => g.Name === name)
      if (found) return reviewedGeneContent(found)
    }

    const { data, error } = await supabase
      .from('site_public_genetic_pages')
      .select('*')
      .eq('name', name)
      .abortSignal(signal)
      .maybeSingle()

    if (error) throw new Error('基因資料暫時無法載入')
    if (!data) return null

    return reviewedGeneContent({
      Name: data.name,
      ImageURL: data.image_url,
      Warning: data.warning,
      Brief: data.brief,
      Detail: data.detail,
      Source: data.source,
      // 🌟 新增欄位（後台未填則為 null，JSON-LD 會自動省略對應屬性）
      EnglishName: data.english_name || null,
      InheritanceMode: data.inheritance_mode || null,
      DiscoveryYear: data.discovery_year || null,
      OriginalBreeder: data.original_breeder || null
    })
  }
)
const { data: geneData, pending, error: geneError, refresh: refreshGene } = geneRequest
const viewingGene = computed(() =>
  geneData.value?.Name === geneName.value ? geneData.value : null
)

// HTML/段落 → 純文字（給 articleBody / wordCount 用）
const toPlainText = (s) => {
  if (!s) return ''
  return String(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

if (import.meta.client) {
  watch(viewingGene, (gene) => (store.viewingGene = gene), { immediate: true })
  onBeforeUnmount(() => {
    if (store.viewingGene === viewingGene.value) store.viewingGene = null
  })
}

const geneWarningText = computed(() => {
  const warning = viewingGene.value?.Warning?.trim().replace(/^警語[：:]\s*/, '')
  const parts = [warning, zeroGeneNote.value].filter(Boolean)
  return parts.join('\n')
})
const brief = computed(() => viewingGene.value?.Brief?.trim() || '')
const inheritance = computed(() =>
  viewingGene.value ? geneInheritanceSummary(viewingGene.value) : ''
)
const detail = computed(() => viewingGene.value?.Detail?.trim() || '')
const source = computed(() => sourceSegments(viewingGene.value?.Source?.trim() || ''))
const imageUrl = computed(() => getCleanUrl(viewingGene.value?.ImageURL))

const siteData = computed(() => {
  if (viewingGene.value) {
    const g = viewingGene.value
    const img = imageUrl.value
    const url = `https://www.genckobreeding.com/genes/${encodeURIComponent(g.Name)}`
    const desc = `${g.Name} 守宮基因介紹｜遺傳模式、外觀特徵與選育注意事項。${g.Brief || ''}`.trim()
    const altNameArr = g.EnglishName ? [g.EnglishName] : []
    const plainDetail = toPlainText(g.Detail)
    const fullBody = [g.Brief, plainDetail].filter(Boolean).join(' ')
    const articleBody = fullBody.length > 5000 ? fullBody.slice(0, 5000) + '…' : fullBody
    const wordCount = fullBody ? fullBody.replace(/\s+/g, '').length : 0

    // 後台填了哪些屬性，就掛哪些 additionalProperty
    const additionalProperty = []
    if (g.InheritanceMode)
      additionalProperty.push({
        '@type': 'PropertyValue',
        name: '遺傳模式',
        value: g.InheritanceMode
      })
    if (g.DiscoveryYear)
      additionalProperty.push({
        '@type': 'PropertyValue',
        name: '首次發現年份',
        value: String(g.DiscoveryYear)
      })
    if (g.OriginalBreeder)
      additionalProperty.push({
        '@type': 'PropertyValue',
        name: '原始繁殖者',
        value: g.OriginalBreeder
      })

    // DefinedTerm 作為主要主體（基因 = 術語定義，是最精準的語意）
    const definedTerm = {
      '@type': 'DefinedTerm',
      '@id': `${url}#term`,
      name: g.Name,
      ...(altNameArr.length ? { alternateName: altNameArr } : {}),
      ...(g.EnglishName ? { termCode: g.EnglishName } : {}),
      description: g.Brief || `${g.Name} 守宮基因介紹`,
      url: url,
      ...(img ? { image: img } : {}),
      inLanguage: 'zh-TW',
      inDefinedTermSet: {
        '@type': 'DefinedTermSet',
        name: 'Gencko 守宮基因圖鑑',
        url: 'https://www.genckobreeding.com/genes'
      },
      ...(additionalProperty.length ? { additionalProperty: additionalProperty } : {}),
      subjectOf: { '@id': `${url}#article` }
    }

    // Article 作為輔助主體（百科條目，給 AI 引用內文用）
    const article = {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: `${g.Name}${g.EnglishName ? `（${g.EnglishName}）` : ''} - 守宮基因圖鑑`,
      ...(img ? { image: [img] } : {}),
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
      },
      description: g.Brief || `${g.Name} 守宮基因介紹`,
      citation: source.value.filter((part) => part.href).map((part) => part.href),
      about: { '@id': `${url}#term` },
      mentions: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
      inLanguage: 'zh-TW',
      ...(articleBody ? { articleBody: articleBody } : {}),
      ...(wordCount ? { wordCount: wordCount } : {}),
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', '.brief-txt', '.detail-txt']
      },
      mainEntityOfPage: { '@id': url }
    }

    // WebPage 包覆兩個主體（DefinedTerm 為主體）
    const webPageLd = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': url,
      url: url,
      name: g.Name,
      inLanguage: 'zh-TW',
      isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
      primaryImageOfPage: img ? { '@type': 'ImageObject', url: img } : undefined,
      mainEntity: definedTerm,
      hasPart: article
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
          name: SITE_NAV_LABELS['/genes'],
          item: 'https://www.genckobreeding.com/genes'
        },
        { '@type': 'ListItem', position: 3, name: g.Name, item: url }
      ]
    }

    return {
      title: g.Name,
      desc,
      img,
      url,
      type: 'article',
      script: [
        { type: 'application/ld+json', innerHTML: serializeJsonLd(webPageLd) },
        { type: 'application/ld+json', innerHTML: serializeJsonLd(breadcrumb) }
      ]
    }
  }

  return {
    title: geneError.value ? '基因資料暫時無法載入' : '找不到此基因',
    desc: geneError.value ? '請稍後重試，或返回基因圖鑑。' : '資料庫中找不到該基因條目',
    img: 'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85',
    url: `https://www.genckobreeding.com/genes/${encodeURIComponent(geneName.value)}`,
    type: 'website',
    script: []
  }
})

useHead({
  title: computed(() => siteData.value.title),
  meta: [
    { name: 'description', content: computed(() => siteData.value.desc) },
    // Open Graph
    { property: 'og:title', content: computed(() => siteData.value.title) },
    { property: 'og:description', content: computed(() => siteData.value.desc) },
    { property: 'og:image', content: computed(() => siteData.value.img) },
    { property: 'og:url', content: computed(() => siteData.value.url) },
    { property: 'og:type', content: computed(() => siteData.value.type) },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: computed(() => siteData.value.title) },
    { name: 'twitter:description', content: computed(() => siteData.value.desc) },
    { name: 'twitter:image', content: computed(() => siteData.value.img) }
  ],
  link: [{ rel: 'canonical', href: computed(() => siteData.value.url) }],
  script: computed(() => siteData.value.script)
})

useContentResponse(viewingGene, pending, geneError, geneRequest)
</script>

<template>
  <div class="site-document-page gene-detail-wrapper">
    <div
      v-if="isHydrated && pending"
      class="detail-read-state"
      style="text-align: center; color: var(--txt); opacity: 0.6"
    >
      <div class="loader" style="margin: 0 auto 20px auto"></div>
      <p>基因資料載入中...</p>
    </div>

    <div v-else-if="geneError" class="gene-load-error" role="alert">
      <h2>基因資料暫時無法載入</h2>
      <p>請稍後重試，或返回圖鑑。</p>
      <button type="button" @click="refreshGene()">重新載入</button>
      <TheBackButton fallback="/genes" text="返回圖鑑列表" />
    </div>
    <div
      v-else-if="!viewingGene"
      class="detail-read-state"
      style="text-align: center; color: var(--txt); opacity: 0.6"
    >
      <h2>找不到「{{ geneName }}」的資料</h2>
      <p>可能該基因條目尚未建立或已被移除。</p>
      <TheBackButton
        fallback="/genes"
        text="返回圖鑑列表"
        style="justify-content: center; margin-top: 20px"
      />
    </div>

    <div v-else class="gene-container">
      <header class="gene-title-row">
        <h1 class="gene-title">{{ viewingGene.Name }}</h1>
      </header>
      <aside v-if="geneWarningText" class="warn-box" aria-labelledby="gene-warning-title">
        <span class="warn-icon" aria-hidden="true">⚠️</span>
        <div>
          <h2 id="gene-warning-title" class="gene-section-title">警語</h2>
          <span class="warn-text">{{ geneWarningText }}</span>
        </div>
      </aside>

      <section class="gene-summary" aria-label="詞條速讀">
        <dl class="gene-facts">
          <div>
            <dt>外觀辨識與簡述</dt>
            <dd class="brief-txt">{{ brief || '本詞條尚未提供外觀簡述。' }}</dd>
          </div>
          <div>
            <dt>遺傳資訊</dt>
            <dd>{{ inheritance || '本詞條未單獨標示遺傳模式。' }}</dd>
          </div>
          <div>
            <dt>判讀限制</dt>
            <dd>
              外觀、成年發色與帶因狀態需配合來源及繁殖紀錄確認。資料不足時，健康風險仍待確認。
            </dd>
          </div>
        </dl>
      </section>

      <nav class="gene-tool-nav" aria-label="基因詞條工具">
        <div class="gene-tools-actions">
          <TheBackButton fallback="/genes" text="返回圖鑑" />
          <NuxtLink no-prefetch to="/calculator" class="btn-app btn-app--primary">
            前往基因計算機
          </NuxtLink>
        </div>
      </nav>

      <div class="content-card">
        <div class="gene-layout" :class="{ 'gene-layout--text-only': !imageUrl }">
          <figure v-if="imageUrl" class="gene-observation">
            <button
              type="button"
              class="gene-image-button"
              :aria-label="`放大檢視${viewingGene.Name}外觀範例`"
              @click="
                store.openLightbox({ Name: viewingGene.Name, ImageURL: viewingGene.ImageURL })
              "
            >
              <ArticleImage
                :src="imageUrl"
                :alt="`${viewingGene.Name} 守宮外觀範例`"
                class="gene-img"
                loading="eager"
                decoding="async"
              />
              <span class="gene-zoom-label" aria-hidden="true">放大檢視 ↗</span>
            </button>
            <figcaption>外觀範例 · 可放大對照文字說明</figcaption>
          </figure>

          <div class="gene-text-content">
            <p v-if="viewingGene.DiscoveryYear" class="gene-discovery">
              發現年份 {{ viewingGene.DiscoveryYear }}
            </p>
            <section v-if="detail" class="detail-section">
              <h2 class="gene-section-title">詳細敘述</h2>
              <p class="detail-txt">{{ detail }}</p>
            </section>

            <section
              id="gene-sources"
              class="gene-sources"
              tabindex="-1"
              aria-labelledby="gene-sources-title"
            >
              <h2 id="gene-sources-title" class="gene-section-title">資料來源</h2>
              <div v-if="source.length" class="source-text">
                <template v-for="(part, index) in source" :key="index">
                  <a
                    v-if="part.href"
                    :href="part.href"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn-app btn-app--text"
                  >
                    {{ part.text }}
                  </a>
                  <span v-else>{{ part.text }}</span>
                </template>
              </div>
              <p v-else class="source-text">尚未提供資料來源。</p>
            </section>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gene-observation {
  min-width: 0;
  margin: 0;
  align-self: start;
  flex: 0 0 42%;
  width: 42%;
}
.gene-image-button {
  position: relative;
  display: block;
  width: 100%;
  min-height: 44px;
  padding: 6px;
  border: 1px solid var(--bd);
  background: var(--card-bg-solid);
  cursor: zoom-in;
}
.gene-image-button .gene-img {
  display: block;
  width: 100%;
  margin: 0;
  max-height: 65vh;
  object-fit: contain;
  border: 0;
}
.gene-image-button:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 4px;
}
.gene-zoom-label {
  position: absolute;
  bottom: 10px;
  right: 10px;
  padding: 8px 10px;
  background: var(--card-bg-solid);
  color: var(--txt);
  border: 1px solid var(--bd);
  font-size: 0.75rem;
}
.gene-observation figcaption {
  margin-top: 8px;
  color: var(--txt-muted);
  font-size: 0.75rem;
  line-height: 1.6;
}
@media (max-width: 768px) {
  .gene-observation {
    flex-basis: auto;
    width: 100%;
  }
}
@media (min-width: 769px) and (hover: hover) and (pointer: fine) {
  .gene-observation {
    position: sticky;
    top: calc(var(--site-nav-height, 64px) + 16px);
  }
  .gene-zoom-label {
    transition:
      transform 200ms var(--motion-ease-out),
      background-color 160ms ease,
      color 160ms ease;
  }
  .gene-image-button:is(:hover, :focus-visible) .gene-zoom-label {
    transform: translateY(-3px);
    background: var(--pri-btn);
    color: white;
    border-color: var(--pri-btn);
  }
}
@media (prefers-reduced-motion: reduce) {
  .gene-zoom-label {
    transition: none;
  }
  .gene-image-button:is(:hover, :focus-visible) .gene-zoom-label {
    transform: none;
  }
}
.gene-detail-wrapper {
  max-width: 1080px;
  margin: 0 auto;
  padding-top: 5px;
  padding-bottom: 20px;
}

.gene-tool-nav {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  align-items: center;
  margin-bottom: 16px;
  padding: 14px 16px;
  border: 1px solid var(--bd);
  border-radius: var(--radius-md);
  background: var(--card-bg);
}
.gene-tool-nav > div {
  display: grid;
  gap: 3px;
  color: var(--txt);
}
.gene-tool-nav span {
  color: var(--pri);
  font-size: 0.68rem;
  font-weight: 900;
  letter-spacing: 0.14em;
}

/* 🌟 卡片化內容 (適配日夜變數) */
.content-card {
  background: var(--card-bg);
  border: 1px solid var(--bd);
  border-radius: 16px;
  padding: 30px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.gene-title {
  font-size: 2.2rem;
  margin: 0 0 20px 0;
  color: var(--txt);
  line-height: 1.2;
  padding: 0;
}
.gene-title-row {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  align-items: end;
  margin-bottom: 20px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--bd);
}
.gene-title-row .gene-title {
  margin: 6px 0 0;
}
.gene-facts {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr);
  margin: 0;
  border-block: 1px solid var(--bd);
}
.gene-summary {
  margin-block: 12px;
}
.gene-facts > div {
  min-width: 0;
  padding: 12px;
}
.gene-facts > div + div {
  border-inline-start: 1px solid var(--bd);
}
.gene-facts dt {
  margin-bottom: 4px;
  color: var(--pri);
  font-size: 0.875rem;
  font-weight: 800;
}
.gene-facts dd {
  margin: 0;
  color: var(--txt);
  line-height: 1.65;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.warn-box {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  background: rgba(244, 67, 54, 0.1);
  border: 1px solid #f44336;
  color: var(--txt);
  padding: 15px;
  border-radius: 10px;
  margin-bottom: 25px;
  font-weight: bold;
  font-size: 0.95rem;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 10px;
  line-height: 1.5;
  overflow: hidden;
}

.warn-icon {
  font-size: 1.2rem;
  line-height: 1.5;
}

.warn-text {
  min-width: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
  word-break: normal;
}

.gene-layout {
  display: flex;
  gap: 30px;
  align-items: flex-start;
}

.gene-img {
  width: 45%;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid var(--bd);
  box-shadow: 0 5px 20px rgba(0, 0, 0, 0.1);
}

.gene-text-content {
  flex: 1;
  min-width: 0; /* 🌟 解決手機版 Flex 容器被文字撐破的黑魔法 */
  width: 100%;
}

h3,
.gene-section-title {
  color: var(--pri);
  font-size: 1.25rem;
  margin: 0 0 10px 0;
  font-weight: bold;
  line-height: 1.4;
}

p {
  color: var(--txt);
  opacity: 0.9;
  line-height: 1.7;
  font-size: 1.05rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-wrap: break-word;
  word-break: normal;
  text-align: justify;
}

.detail-section {
  margin-top: 25px;
}

.gene-sources {
  margin-top: 16px;
  scroll-margin-top: calc(var(--site-nav-height, 64px) + 12px);
}

.source-text {
  margin: 0;
  font-size: 0.85rem;
  color: var(--txt);
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.source-text a {
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
  text-align: left;
}
.gene-layout--text-only .gene-text-content {
  max-width: none;
}

/* 🌟 Mobile Responsive */
@media (max-width: 768px) {
  .gene-detail-wrapper {
    padding-top: 0;
  }

  .content-card {
    padding: 20px;
    border-radius: 12px;
  }

  .gene-tool-nav,
  .gene-title-row {
    align-items: stretch;
    flex-direction: column;
  }

  .gene-facts {
    grid-template-columns: minmax(0, 1fr);
  }
  .gene-facts > div + div {
    border-inline-start: 0;
    border-top: 1px solid var(--bd);
  }

  .gene-title {
    font-size: 1.8rem;
    margin-bottom: 15px;
    padding-bottom: 10px;
  }

  .gene-layout {
    flex-direction: column;
    gap: 20px;
  }

  .gene-img {
    width: 100%;
    max-height: 350px;
  }

  p {
    font-size: 1rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .loader {
    animation: none;
  }
}
/* 詞條頁維持閱讀節奏，不以浮誇容器搶走基因內容。 */
.gene-container,
.gene-tool-nav,
.gene-img,
.gene-text-content {
  border-radius: 0;
  box-shadow: none;
}

.gene-title,
.gene-section-title {
  font-family: 'Noto Serif TC', serif;
  letter-spacing: -0.035em;
}

.gene-img {
  aspect-ratio: 1;
  object-fit: cover;
}

/* 基因詞條採單篇閱讀版，讓來源、遺傳模式與影像成為同一份資料頁。 */
.gene-tool-nav,
.content-card,
.warn-box,
.gene-img {
  border-radius: 0;
  box-shadow: none;
}

.gene-tool-nav {
  margin-bottom: 28px;
  padding: 16px 0;
  border-width: 1px 0;
  background: transparent;
}

.content-card {
  padding: 0;
  border-width: 1px 0;
  background: transparent;
}

.gene-title-row {
  padding: 26px 0 18px;
}

.warn-box {
  padding: 14px 0 14px 14px;
  border-width: 1px 0 1px 3px;
  background: transparent;
}

.gene-layout {
  padding: 26px 0;
}

.gene-img {
  width: 45%;
}

@media (max-width: 768px) {
  .content-card,
  .gene-title-row,
  .gene-layout {
    padding-left: 0;
    padding-right: 0;
  }
}
/* 詞條以圖文與資料列呈現。 */
.gene-detail-wrapper {
  padding: 8px 18px 28px;
}
.content-card {
  border: 0;
  border-radius: 0;
  padding: 0;
  background: transparent;
  box-shadow: none;
}
.gene-title {
  font-family: var(--font-heading-zh);
  font-size: clamp(2rem, 4.5vw, 3.5rem);
  line-height: 1.3;
}
.gene-title-row {
  margin-bottom: 12px;
  padding: 0;
  gap: 20px;
}
.gene-tool-nav {
  padding: 12px 0;
  margin-block: 12px;
  background: transparent;
  border-radius: 0;
  box-shadow: none;
}
.gene-img {
  border-radius: 0;
  box-shadow: none;
  object-fit: contain;
}
.warn-box {
  border-radius: 0;
  box-shadow: none;
  margin-bottom: 0;
  padding: 12px 0 12px 12px;
}
.detail-section {
  margin-top: 20px;
  padding-top: 16px;
}
.brief-txt,
.detail-txt {
  font-family: var(--font-body-zh);
  line-height: 1.8;
}
.gene-layout {
  padding: 16px 0 0;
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
/* 標題先呈現，工具操作保留同列，窄螢幕可自然換行。 */
.gene-title-row {
  align-items: start;
  gap: 8px;
  margin-bottom: 8px;
}
.gene-tool-nav {
  display: block;
  margin: 0 0 12px;
  padding: 8px 0;
}
.gene-tool-nav > span {
  display: block;
  margin-bottom: 4px;
}
.gene-tool-nav .gene-tools-actions {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.gene-tools-actions :deep(.nav-action-row) {
  width: auto;
  margin-bottom: 0;
}
.gene-title {
  overflow-wrap: anywhere;
}
</style>

<style scoped>
.gene-load-error {
  padding: 24px 0;
}
.gene-load-error button {
  min-height: 44px;
  padding: 8px 14px;
  background: var(--card-bg-solid);
  color: var(--txt);
  border: 1px solid var(--bd);
  font: inherit;
}
@media (max-width: 767px) {
  /* 工具操作直接呈現，減少閱讀正文前的重複標籤與間距。 */
  .gene-tool-nav {
    padding-block: 6px;
    margin-bottom: 6px;
  }
  .gene-tool-nav > span {
    display: none;
  }
  .gene-tools-actions {
    gap: 6px;
  }
  .gene-layout {
    padding-top: 10px;
    gap: 12px;
  }
  .gene-section-title {
    margin-bottom: 6px;
  }
  .detail-section {
    margin-top: 12px;
    padding-top: 8px;
  }
  .source-text {
    margin-top: 14px;
    padding-top: 8px;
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
}
</style>
