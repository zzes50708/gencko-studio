<script setup>
import { GENES_DB } from '~/utils/genes-db'
import { GENE_ALIASES } from '~/utils/gene-reference'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { geneInheritanceSummary, reviewedGeneContent } from '~/utils/reviewed-gene-content'
import {
  getOrgRef,
  getPublisher,
  TAXON_LEOPARD_GECKO,
  TAXON_FAT_TAIL_GECKO
} from '~/utils/seo-schemas'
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
  document.addEventListener('focusin', revealGeneFocus)
})
onBeforeUnmount(() => document.removeEventListener('focusin', revealGeneFocus))

// 鍵盤移動時就近避開固定導覽，不改變詞條的前進與返回邏輯。
function revealGeneFocus({ target }) {
  if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
  // 最後一張卡片的下一站是頁尾，兩者都需要避開手機底欄。
  if (target.closest('[data-gene-entry]') || target.matches('.site-footer a')) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}

const geneName = computed(() => String(route.params.id || '').trim())
const entry = computed(() => {
  for (const [species, groups] of Object.entries(GENES_DB)) {
    for (const [mode, names] of Object.entries(groups)) {
      const index = names.indexOf(geneName.value)
      if (index >= 0)
        return {
          species,
          mode,
          related: [...names.slice(index + 1), ...names.slice(0, index)].slice(0, 3)
        }
    }
  }
  return null
})
const aliases = computed(() => GENE_ALIASES[geneName.value] || [])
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

// 詞條共用元件，路由可能在短暫的載入畫面上先執行復位。
// 只補回本次詞條互跳的歷史項目，離開詳情頁就釋放紀錄。
const genePhoto = ref(null)
if (import.meta.client) {
  const readings = new Map()
  let position = history.state?.position
  let restore = null
  let frame = 0

  let photoObserver

  function cancelRestore() {
    photoObserver?.disconnect()
    cancelAnimationFrame(frame)
    restore = null
  }

  onBeforeRouteUpdate((to, from) => {
    cancelRestore()
    const next = history.state?.position
    if (!Number.isInteger(position) || !Number.isInteger(next)) return
    if (viewingGene.value && !pending.value) {
      readings.set(position, { path: from.fullPath, top: window.scrollY })
    }

    // 只有前進或返回會在導覽守衛之前切換歷史索引。
    const saved = readings.get(next)
    if (next !== position && !to.hash && saved?.path === to.fullPath) restore = saved
  })

  watch(
    [() => route.fullPath, viewingGene, pending],
    ([path, gene, loading]) => {
      position = history.state?.position
      if (!restore || restore.path !== path || loading || !gene) return
      // 圖片尚未展開時，載入畫面的捲動上限與閱讀位置都不可靠。
      function align() {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            if (!restore || history.state?.position !== position || history.state?.current !== path)
              return
            const image = genePhoto.value?.querySelector('img')
            if (image && !image.complete && !image.offsetHeight) return
            if (window.scrollY !== restore.top)
              window.scrollTo({ top: restore.top, behavior: 'instant' })
            cancelRestore()
          })
        })
      }
      photoObserver?.disconnect()
      if (genePhoto.value) {
        photoObserver = new ResizeObserver(align)
        photoObserver.observe(genePhoto.value)
      }
      align()
    },
    { flush: 'post' }
  )

  const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'focusin']
  onMounted(() => {
    for (const event of inputs) window.addEventListener(event, cancelRestore, { passive: true })
  })
  onBeforeRouteLeave(cancelRestore)
  onBeforeUnmount(() => {
    cancelRestore()
    for (const event of inputs) window.removeEventListener(event, cancelRestore)
  })
}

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
    const species = entry.value?.species
    const taxon =
      species === '豹紋守宮'
        ? TAXON_LEOPARD_GECKO
        : species === '肥尾守宮'
          ? TAXON_FAT_TAIL_GECKO
          : undefined
    const english = g.EnglishName?.trim()
    const name = english && english !== g.Name ? `${g.Name}（${english}）` : g.Name
    const title = `${name}｜${species || '守宮'}基因圖鑑`
    const desc = `${species || '守宮'}「${g.Name}」：${brief.value || inheritance.value || '查看基因詞條與選育資料。'}`
    const altNameArr = english && english !== g.Name ? [english] : []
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
      description: g.Brief || `${g.Name} 守宮基因介紹`,
      url: url,
      ...(img ? { image: img } : {}),
      inLanguage: 'zh-TW',
      inDefinedTermSet: {
        '@type': 'DefinedTermSet',
        '@id': 'https://www.genckobreeding.com/genes#termset',
        name: 'Gencko 守宮基因辭典',
        url: 'https://www.genckobreeding.com/genes'
      },
      ...(additionalProperty.length ? { additionalProperty: additionalProperty } : {}),
      subjectOf: { '@id': `${url}#article` }
    }

    // Article 作為輔助主體（百科條目，給 AI 引用內文用）
    const article = {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: title,
      ...(img ? { image: [img] } : {}),
      author: getOrgRef(),
      publisher: getPublisher(),
      description: g.Brief || `${g.Name} 守宮基因介紹`,
      citation: source.value.filter((part) => part.href).map((part) => part.href),
      about: { '@id': `${url}#term` },
      ...(taxon ? { mentions: [taxon] } : {}),
      inLanguage: 'zh-TW',
      ...(articleBody ? { articleBody: articleBody } : {}),
      ...(wordCount ? { wordCount: wordCount } : {}),
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', '.brief-txt', '.inheritance-txt']
      },
      mainEntityOfPage: { '@id': url }
    }

    // WebPage 包覆兩個主體（DefinedTerm 為主體）
    const webPageLd = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': url,
      url: url,
      name: title,
      description: desc,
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
      title,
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
  <div class="site-document-page folio" data-gene-entry>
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
      <button class="btn-app btn-app--secondary" type="button" @click="refreshGene()">
        重新載入
      </button>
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

    <div v-else class="entry">
      <header class="mast">
        <div class="identity">
          <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
            <g v-for="n in 10" :key="n" :transform="'rotate(' + n * 18 + ' 50 50)'">
              <ellipse cx="50" cy="50" rx="22" ry="46" stroke="currentColor" stroke-width="1.3" />
            </g>
          </svg>
          <div>
            <p class="kicker">
              GENCKO　/　基因圖鑑
              <template v-if="entry">　·　{{ entry.species }}　·　{{ entry.mode }}</template>
            </p>
            <h1 class="gene-title">{{ viewingGene.Name }}</h1>
            <p v-if="aliases.length" class="aliases">{{ aliases.join('　/　') }}</p>
          </div>
        </div>
        <nav class="gene-tool-nav" aria-label="基因詞條工具">
          <div class="gene-tools-actions">
            <TheBackButton fallback="/genes" text="返回圖鑑" />
            <NuxtLink no-prefetch to="/calculator" class="btn-app btn-app--primary">
              前往基因計算機
            </NuxtLink>
          </div>
        </nav>
      </header>
      <aside v-if="geneWarningText" class="warn-box" aria-labelledby="gene-warning-title">
        <span class="warn-icon" aria-hidden="true">!</span>
        <div>
          <h2 id="gene-warning-title" class="gene-section-title">警語</h2>
          <span class="warn-text">{{ geneWarningText }}</span>
        </div>
      </aside>

      <section class="gene-summary" aria-label="詞條速讀">
        <dl class="gene-facts">
          <div>
            <dt data-number="01">外觀辨識與簡述</dt>
            <dd class="brief-txt">{{ brief || '本詞條尚未提供外觀簡述。' }}</dd>
          </div>
          <div>
            <dt data-number="02">遺傳資訊</dt>
            <dd class="inheritance-txt">{{ inheritance || '本詞條未單獨標示遺傳模式。' }}</dd>
          </div>
          <div>
            <dt data-number="03">判讀限制</dt>
            <dd>
              外觀、成年發色與帶因狀態需配合來源及繁殖紀錄確認。資料不足時，健康風險仍待確認。
            </dd>
          </div>
        </dl>
      </section>

      <div class="reading" :class="{ solo: !imageUrl || (!detail && !viewingGene.DiscoveryYear) }">
        <div
          v-show="detail || imageUrl || viewingGene.DiscoveryYear"
          class="gene-layout"
          :class="{ 'gene-layout--text-only': !imageUrl }"
        >
          <figure v-if="imageUrl" class="gene-observation">
            <div ref="genePhoto" class="gene-photo">
              <ArticleImage
                :src="imageUrl"
                :alt="`${viewingGene.Name} 守宮外觀範例`"
                class="gene-img"
                loading="eager"
                decoding="async"
                retryable
              />
              <button
                type="button"
                class="gene-image-button ui-press"
                :aria-label="`放大檢視${viewingGene.Name}外觀範例`"
                @click="
                  store.openLightbox({ Name: viewingGene.Name, ImageURL: viewingGene.ImageURL })
                "
              >
                <span class="gene-zoom-label" aria-hidden="true">放大檢視 ↗</span>
              </button>
            </div>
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
          </div>
        </div>
        <section
          id="gene-sources"
          class="references"
          tabindex="-1"
          aria-labelledby="gene-sources-title"
        >
          <h2 id="gene-sources-title" class="gene-section-title" aria-label="資料來源">
            資料來源：
          </h2>
          <div v-if="source.length" class="source-text">
            <template v-for="(part, index) in source" :key="index">
              <a
                v-if="part.href"
                :href="part.href"
                target="_blank"
                rel="noopener noreferrer"
                class="citation"
              >
                {{ part.text }}
              </a>
              <span v-else>{{ part.text }}</span>
            </template>
          </div>
          <p v-else class="source-text">尚未提供資料來源。</p>
        </section>
      </div>
      <section v-if="entry?.related.length" class="related">
        <h2>同類詞條</h2>
        <div class="links">
          <NuxtLink
            no-prefetch
            v-for="name in entry.related"
            :key="name"
            :to="'/genes/' + encodeURIComponent(name)"
            class="ui-card"
          >
            <span>
              {{ name }}
              <small>{{ GENE_ALIASES[name]?.[0] }}</small>
            </span>
            <span aria-hidden="true">↗</span>
          </NuxtLink>
        </div>
      </section>
    </div>
  </div>
</template>
<style scoped>
.folio {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  color: var(--txt);
  padding-top: var(--site-page-top-space);
  overflow-wrap: anywhere;
}
.entry,
.reading,
.identity,
.gene-layout,
.gene-text-content,
.references,
.mast > * {
  min-width: 0;
}
.mast,
.identity,
.gene-tools-actions,
.warn-box,
.links a {
  display: flex;
  align-items: center;
  gap: var(--site-grid-gap);
}
.folio .gene-tools-actions :deep(.nav-action-row) {
  width: auto;
  margin: 0;
}
#main-content .folio .gene-layout .gene-text-content {
  max-width: none;
  margin: 0;
}
.mast {
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: var(--site-section-space);
  min-height: var(--site-page-heading-height);
}
#main-content .folio .gene-tool-nav {
  margin: 0;
}
.identity > div,
.warn-box > div,
.links a > span {
  min-width: 0;
}
.folio :deep(:focus-visible) {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + env(safe-area-inset-top, 0px) + 12px);
  scroll-margin-bottom: calc(var(--page-dock-bottom, 0px) + 12px);
}
@media (max-width: 767px) {
  :global(#main-content:has([data-gene-entry]) ~ .site-footer a:focus-visible) {
    scroll-margin-bottom: calc(var(--page-dock-bottom, 0px) + 12px);
  }
  .folio :deep(:focus-visible) {
    scroll-margin-top: 12px;
  }
}
.folio :is(button, a):focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 3px;
}
.folio :is(.links a, .gene-image-button):focus-visible {
  outline-offset: -4px;
}
.folio .gene-tools-actions :deep(.btn-app) {
  min-height: 44px;
}
.identity svg {
  width: clamp(42px, 5vw, 78px);
  color: var(--pri);
  flex: none;
}
.kicker,
.gene-facts dt::before {
  font: 700 12px/1.6 var(--font-body-zh);
  letter-spacing: 0.1em;
  color: var(--pri);
  margin: 0;
}
.folio .gene-title {
  margin: 4px 0 !important;
  line-height: var(--site-page-title-line) !important;
  font-size: var(--site-page-title-size) !important;
}
.aliases,
.links small,
figcaption {
  color: var(--txt-muted);
  font-size: 15px;
  margin: 0;
}
.gene-tools-actions {
  gap: 10px;
  flex-wrap: wrap;
}
.warn-box {
  border-inline-start: 4px solid var(--pri);
  padding: var(--site-section-pad) var(--site-card-pad);
  background: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  border-radius: 0 16px 16px 0;
  margin-bottom: var(--site-section-space);
  line-height: 1.75;
}
.warn-icon {
  font: italic 700 36px Georgia;
  color: var(--pri);
}
.folio h2 {
  font: 700 22px/1.5 var(--font-heading-zh);
  margin: 0 0 var(--site-stack-gap);
}
.folio .warn-box h2 {
  display: inline;
  margin-inline-end: 10px;
  color: var(--pri);
  font-size: 18px;
  margin-block: 0;
}
.gene-facts,
.links,
.reading {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--site-grid-gap);
  margin: 0;
}
#main-content .folio .gene-facts > div {
  border: 0;
  box-shadow: none;
  background: var(--soft);
}
.gene-facts > div,
.links a {
  background: var(--soft);
  border-radius: 20px;
  padding: var(--site-section-pad) var(--site-card-pad);
  min-width: 0;
}
.gene-facts dt::before {
  content: attr(data-number);
}
.gene-facts dt {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 17px;
  font-weight: 700;
  margin-bottom: var(--site-page-meta-gap);
}
.gene-facts dd,
.detail-txt,
.source-text,
.warn-text {
  white-space: pre-line;
  margin: 0;
  line-height: 1.85;
  font-size: 16px;
}
</style>
<style scoped>
.reading {
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  column-gap: clamp(16px, 2.5vw, 44px);
  row-gap: var(--site-section-space);
  margin: var(--site-section-space) 0;
  align-items: start;
}
.reading.solo {
  grid-template-columns: minmax(0, 1fr);
}
.gene-layout {
  display: contents;
}
.reading:not(.solo) .gene-observation {
  grid-row: 1 / span 2;
}
.reading:not(.solo) .references {
  grid-column: 2;
}
.gene-discovery {
  color: var(--txt-muted);
  margin: 0 0 var(--site-page-meta-gap);
}
.detail-txt {
  font-size: 17px;
  line-height: 1.9;
  max-width: 44em;
  white-space: pre-line;
}
.gene-text-content:empty {
  display: none;
}
.solo .gene-observation {
  max-width: 44rem;
  width: 100%;
  justify-self: center;
}
.references {
  border-top: 2px solid var(--pri);
  padding-top: var(--site-section-pad);
}
.source-text {
  color: var(--txt-muted);
  font-size: 15px;
}
.source-text span {
  display: block;
  white-space: normal;
  font-weight: 600;
  color: var(--txt);
}
.citation {
  margin: 4px 0;
  min-height: 44px;
  text-wrap: pretty;
  display: block;
  color: var(--pri);
  word-break: break-all;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.gene-observation {
  margin: 0;
  min-width: 0;
}
.gene-photo {
  position: relative;
  border-radius: 20px;
  background: var(--soft);
}
.gene-img {
  display: block;
  width: 100%;
  max-height: min(58svh, 560px);
  object-fit: contain;
  border-radius: inherit;
}
.gene-image-button {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
  cursor: zoom-in;
  padding: 0;
}
.gene-zoom-label {
  position: absolute;
  right: 10px;
  bottom: 10px;
  background: var(--card-bg-solid);
  color: var(--txt);
  padding: 8px 14px;
  border-radius: 30px;
}
.gene-photo :deep(.article-image-fallback) {
  display: grid;
}
.gene-photo :deep(.article-image-fallback + .gene-image-button),
.gene-observation:has(.article-image-fallback) figcaption {
  display: none;
}
figcaption {
  margin-top: var(--site-page-meta-gap);
}
.related {
  border-top: 1px solid var(--bd);
  padding-top: var(--site-section-pad);
}
.links a {
  justify-content: space-between;
  font-size: 19px;
  color: var(--txt);
  font-weight: 700;
  text-decoration: none;
}
.links small {
  display: block;
  font-weight: 400;
  margin-top: 4px;
}
.links a > span + span {
  color: var(--pri);
}
.detail-read-state,
.gene-load-error {
  text-align: center;
  padding: var(--site-section-space) 0;
}
</style>
<style scoped>
@media (max-width: 850px) {
  .gene-facts,
  .links,
  .reading {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .reading {
    gap: var(--site-section-space);
    margin: var(--site-section-space) 0;
  }
  .reading:not(.solo) .gene-observation,
  .reading:not(.solo) .references {
    grid-area: auto;
  }
  .mast,
  .identity {
    gap: var(--site-stack-gap);
  }
  .identity svg {
    width: 38px;
  }
  .gene-tool-nav {
    width: 100%;
  }
  .gene-tools-actions {
    display: grid;
    grid-template-columns: auto 1fr;
  }
  .folio .gene-tools-actions :deep(.btn-app) {
    padding-inline: 10px;
  }
  .gene-facts {
    gap: 0;
    border-radius: 16px;
    background: var(--soft);
  }
  #main-content .folio .gene-facts > div {
    border-radius: 0;
    background: transparent;
    padding: var(--site-section-pad) var(--site-card-pad);
  }
  #main-content .folio .gene-facts > div + div {
    border-top: 1px solid var(--bd);
  }
  .gene-facts dt,
  .gene-facts dd {
    display: inline;
  }
  .gene-facts dt {
    margin-inline-end: 10px;
  }
  .gene-facts dt::before {
    margin-right: 6px;
  }
  .gene-img {
    max-height: min(42svh, 380px);
  }
  .gene-facts dd {
    line-height: 1.75;
  }

  .kicker {
    font-size: 11px;
  }
  .gene-tools-actions {
    gap: 6px;
  }

  .links a {
    padding: 14px 18px;
  }
  .aliases {
    font-size: 13px;
  }
  .warn-icon {
    display: none;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .identity svg {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  @media (min-width: 768px) and (hover: hover) and (pointer: fine) {
    .identity:hover svg {
      transform: rotate(30deg);
    }
  }
}
</style>
