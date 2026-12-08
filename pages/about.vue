<script setup lang="ts">
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import {
  absUrl,
  SITE_DESCRIPTION,
  SITE_SLOGAN,
  STUDIO_EVIDENCE_ID,
  STUDIO_EVIDENCE_PATH
} from '~/utils/site-constants'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { useHead } from '#imports'
import BrandServiceScrollScene from '~/components/BrandServiceScrollScene.vue'
import { useMainStore } from '~/stores/useMainStore'
import { PURCHASE_POLICY, purchaseRuleHref } from '~/utils/customer-guidance'

// ── 關閉頁面轉場：防止 page-enter-from { opacity:0 } 透出前一頁白色 ──
definePageMeta({ pageTransition: false, layoutTransition: false })

const store = useMainStore()
const aboutUrl = 'https://www.genckobreeding.com/about'
const aboutDescription =
  'Gencko Studio 是 2025 年創立於三重的守宮選育工作室。認識品牌與服務，查看個體照片、基因標示、建檔紀錄、證書與售後聯絡方式。'
const aboutImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'

// Organization 完整定義（與全站 nuxt.config.ts 一致，AboutPage 為其主要描述頁）
const aboutOrganization = {
  '@type': 'Organization',
  '@id': 'https://www.genckobreeding.com/#organization',
  name: 'Gencko Breeding Studio',
  alternateName: ['Gencko Studio'],
  url: 'https://www.genckobreeding.com',
  logo: {
    '@type': 'ImageObject',
    url: 'https://cdn.jsdelivr.net/gh/zzes50708/gencko-assets@main/img/11.png',
    width: 512,
    height: 512
  },
  image: aboutImg,
  description: SITE_DESCRIPTION,
  slogan: SITE_SLOGAN,
  foundingDate: '2025',
  foundingLocation: { '@type': 'Place', name: '三重，台灣' },
  founder: {
    '@type': 'Person',
    name: 'Gino',
    jobTitle: '創辦人 / 主理人',
    worksFor: { '@id': 'https://www.genckobreeding.com/#organization' }
  },
  areaServed: { '@type': 'Country', name: 'Taiwan' },
  knowsAbout: [
    '豹紋守宮（Leopard Gecko）',
    '肥尾守宮（African Fat-Tail Gecko）',
    '爬蟲繁育',
    '守宮基因選育',
    '守宮品系',
    '守宮新手飼養',
    'Eublepharis macularius',
    'Hemitheconyx caudicinctus'
  ],
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Gencko 服務目錄',
    itemListElement: [
      { '@type': 'Offer', name: '守宮個體選購', url: 'https://www.genckobreeding.com/shop' },
      { '@type': 'Offer', name: '基因計算機', url: 'https://www.genckobreeding.com/calculator' },
      { '@type': 'Offer', name: '守宮基因圖鑑', url: 'https://www.genckobreeding.com/genes' },
      { '@type': 'Offer', name: '新手飼養教學', url: 'https://www.genckobreeding.com/care' },
      { '@type': 'Offer', name: '飼養知識專欄', url: 'https://www.genckobreeding.com/articles' },
      { '@type': 'Offer', name: '線上競標', url: 'https://www.genckobreeding.com/auction' },
      { '@type': 'Offer', name: '健康評估', url: 'https://www.genckobreeding.com/health' },
      { '@type': 'Offer', name: '飼養前評估', url: 'https://www.genckobreeding.com/qs' },
      { '@type': 'Offer', name: '特寵醫院查詢', url: 'https://www.genckobreeding.com/hospital' }
    ]
  },
  sameAs: [
    'https://www.instagram.com/gencko_breeding',
    'https://www.facebook.com/profile.php?id=61579393505049',
    'https://line.me/R/ti/p/@219abdzn'
  ],
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer service',
    availableLanguage: ['Chinese', 'zh-TW']
  }
}

const aboutBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/about'], item: aboutUrl }
  ]
}

const aboutPageLd = {
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  '@id': aboutUrl,
  url: aboutUrl,
  name: '關於｜Gencko Breeding Studio 台灣豹紋守宮專業選育工作室',
  description: aboutDescription,
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: aboutImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['.scene-title', '.scene-desc', '#studio-evidence']
  },
  about: aboutOrganization,
  mainEntity: aboutOrganization,
  hasPart: {
    '@type': 'WebPageElement',
    '@id': absUrl(STUDIO_EVIDENCE_PATH),
    url: absUrl(STUDIO_EVIDENCE_PATH),
    name: '品牌證據與服務'
  },
  mentions: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO]
}

useHead({
  title: '關於我們｜Gencko Breeding Studio 台灣豹紋守宮專業選育工作室',
  meta: [
    {
      name: 'description',
      content: aboutDescription
    },
    {
      name: 'keywords',
      content: 'Gencko, Gencko Breeding Studio, 豹紋守宮工作室, 台灣守宮選育, 三重守宮, Gino'
    },
    // Open Graph
    {
      property: 'og:title',
      content: '關於我們｜Gencko Breeding Studio 台灣豹紋守宮專業選育工作室'
    },
    {
      property: 'og:description',
      content: aboutDescription
    },
    { property: 'og:image', content: aboutImg },
    { property: 'og:image:alt', content: 'Gencko Breeding Studio - 台灣豹紋守宮專業選育工作室' },
    { property: 'og:url', content: aboutUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    {
      name: 'twitter:title',
      content: '關於我們｜Gencko Breeding Studio 台灣豹紋守宮專業選育工作室'
    },
    {
      name: 'twitter:description',
      content: aboutDescription
    },
    { name: 'twitter:image', content: aboutImg }
  ],
  link: [{ rel: 'canonical', href: aboutUrl }],
  script: [
    { type: 'application/ld+json', innerHTML: JSON.stringify(aboutPageLd) },
    { type: 'application/ld+json', innerHTML: JSON.stringify(aboutBreadcrumbLd) }
  ]
})
</script>

<template>
  <div class="about-page">
    <section
      :id="STUDIO_EVIDENCE_ID"
      class="site-document-page studio-evidence"
      aria-labelledby="studio-evidence-title"
      tabindex="-1"
    >
      <h1 id="studio-evidence-title" class="page-title">品牌證據與服務</h1>
      <div class="evidence-grid">
        <section>
          <h2>購買前可查什麼</h2>
          <p>商品頁列出個體 ID、已公開的個體照片、基因標示與建檔紀錄。已有公開證書的個體，可用完整 ID 查詢。</p>
          <NuxtLink no-prefetch to="/certificates" class="btn-app btn-app--primary btn-app--sm">
            查詢個體證書
          </NuxtLink>
          <NuxtLink no-prefetch to="/shop/all" class="btn-app btn-app--text">
            查看個體資料 →
          </NuxtLink>
        </section>
        <section>
          <h2>哪些需向工作室確認</h2>
          <p>附上個體 ID，向官方 LINE 確認供售狀態、目前餌料及未公開的親代或健康資料。</p>
          <p>{{ PURCHASE_POLICY.evidence }}</p>
        </section>
        <section>
          <h2>交接後如何聯絡</h2>
          <p>交接或售後問題請附個體 ID 聯絡官方 LINE。{{ PURCHASE_POLICY.preparation }}</p>
          <p>健康異常請聯絡可收診的爬蟲獸醫。</p>
          <a
            :href="store.lineLink"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-app btn-app--text"
          >
            聯絡官方 LINE ↗
          </a>
          <a :href="purchaseRuleHref('unboxing')" class="btn-app btn-app--text">
            查看購買與售後規定 →
          </a>
        </section>
      </div>
    </section>
    <div class="about-scene">
      <BrandServiceScrollScene />
    </div>
  </div>
</template>

<style scoped>
.studio-evidence {
  padding: 24px clamp(14px, 4vw, 36px) 36px;
  scroll-margin-top: calc(var(--site-nav-height, 64px) + 12px);
  background: var(--card-bg-solid);
  overflow-wrap: anywhere;
}
.about-scene {
  position: relative;
  isolation: isolate;
  contain: layout paint;
  min-height: 100vh;
  min-height: 100svh;
}
.evidence-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-block: 24px;
}
.evidence-grid section {
  border-block-start: 1px solid var(--bd);
  padding: 14px 0;
}
.evidence-grid h2 {
  margin: 0 0 8px;
  font-size: 1.1rem;
}
.evidence-grid p {
  margin: 0 0 10px;
}
@media (max-width: 767px) {
  .studio-evidence {
    padding-block-start: 24px;
    scroll-margin-top: 12px;
  }
  .evidence-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
