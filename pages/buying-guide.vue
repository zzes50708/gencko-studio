<script setup lang="ts">
import { onMounted } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useHead, useNuxtApp } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { PURCHASE_POLICY, PURCHASE_RULES, purchaseRuleHref } from '~/utils/customer-guidance'
import { absUrl } from '~/utils/site-constants'
import {
  guideArticle,
  getBreadcrumb,
  getBreadcrumbForPath,
  getSocialMeta,
  getWebPage
} from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'

const store = useMainStore()
const pageUrl = absUrl('/buying-guide')
const title = '購買流程｜從挑選到帶回家，會經過這幾步'
const summary =
  '向 GENCKO 購買守宮，先記下商城的個體 ID，透過官方 LINE 確認近況與售價，再約定付款方式、宅配或面交時間。'
const description = summary
const steps = [
  { title: '挑選個體', done: '查看品系與個體紀錄，記下想詢問的編號。' },
  { title: '附個體 ID 向官方 LINE 確認', done: '詢問目前能否購買，索取近期照片與進食紀錄。' },
  { title: '安排付款與交接', done: '確認付款方式、交付日期與收件安排。' }
]
const guide = getWebPage({
  url: pageUrl,
  name: title,
  mainEntity: guideArticle(pageUrl, '買守宮，流程長這樣', summary, steps),
  hasPart: PURCHASE_RULES.map((rule) => ({
    '@type': 'WebPageElement',
    '@id': absUrl(purchaseRuleHref(rule.id)),
    name: rule.situation,
    text: `${rule.action} ${rule.condition}`
  }))
})

useHead({
  title,
  meta: [
    { name: 'description', content: description },
    ...getSocialMeta({ title, description: '流程一項一項看，要做什麼一目了然。', url: pageUrl })
  ],
  link: [{ rel: 'canonical', href: pageUrl }],
  script: [{ ...guide, description }, getBreadcrumb(getBreadcrumbForPath('/buying-guide'))].map(
    (item) => ({ type: 'application/ld+json', innerHTML: serializeJsonLd(item) })
  )
})

const purchaseFaq = '/faq?category=purchase'
const nuxtApp = useNuxtApp()

// 只將閱讀位置留在出發的指南紀錄。問答展開會改寫自己的網址，跨文件返回時仍可取回原位置。
onBeforeRouteLeave((to, from) => {
  if (from.fullPath !== '/buying-guide' || to.fullPath !== purchaseFaq) return
  const entry = window.history.state
  if (entry?.current !== from.fullPath) return
  try {
    window.history.replaceState({ ...entry, purchaseGuideY: window.scrollY }, '')
  } catch {
    // 瀏覽器限制歷史寫入時仍允許正常換頁。
  }
})

onMounted(() => {
  const entry = window.history.state
  if (
    nuxtApp.isHydrating ||
    entry?.current !== '/buying-guide' ||
    entry.forward !== purchaseFaq ||
    !Number.isFinite(entry.purchaseGuideY)
  )
    return
  window.scrollTo({ top: entry.purchaseGuideY, behavior: 'instant' })
})

// 連續切換焦點時，讓連結與外框都留在固定導覽之間。
function revealLink(event: FocusEvent) {
  const link = event.target
  if (link instanceof HTMLAnchorElement && link.matches(':focus-visible')) {
    link.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}
</script>

<template>
  <div class="site-document-page buying-guide" @focusin="revealLink">
    <header class="welcome">
      <div>
        <p class="label">GENCKO　/　購買指南</p>
        <h1 class="page-title">買守宮，流程長這樣</h1>
        <p>{{ summary }}</p>
        <div class="terms">
          <a class="btn-app btn-app--secondary btn-app--sm" href="#reservation">
            訂金 {{ PURCHASE_POLICY.depositPercent }}% · 保留
            {{ PURCHASE_POLICY.reservationDays }} 天
          </a>
          <a href="#delivery" class="btn-app btn-app--text btn-app--sm">宅配與面交 ↓</a>
        </div>
      </div>
      <div class="portrait">
        <img src="/images/guide/hero-gecko.webp" alt="掌心上的橘色豹紋守宮" fetchpriority="high" />
      </div>
    </header>
    <aside id="purchase-step-05" class="receipt" aria-label="收件提醒" tabindex="-1">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      >
        <rect x="2" y="5" width="14" height="14" rx="4" />
        <path d="M16 10 22 6V18L16 14Z" />
        <circle cx="7" cy="10" r="1" fill="currentColor" />
      </svg>
      <div>
        <strong>收件{{ PURCHASE_POLICY.recording }}</strong>
        <p>異常於{{ PURCHASE_POLICY.reportDeadline }}回報，並保留開箱影片與照片。</p>
      </div>
      <a href="#unboxing" class="btn-app btn-app--text btn-app--sm">開箱與回報 ↓</a>
    </aside>
    <ol class="order-flow" aria-label="購買流程步驟">
      <li id="purchase-step-01" tabindex="-1">
        <h2>{{ steps[0].title }}</h2>
        <p>{{ steps[0].done }}</p>
        <NuxtLink no-prefetch to="/shop" class="btn-app btn-app--text">查看可選個體 →</NuxtLink>
      </li>
      <li id="purchase-step-02" tabindex="-1">
        <h2>{{ steps[1].title }}</h2>
        <p>{{ steps[1].done }}</p>
        <a
          :href="store.lineLink"
          target="_blank"
          rel="noopener noreferrer"
          class="btn-app btn-app--primary btn-app--sm"
        >
          聯絡官方 LINE
        </a>
      </li>
      <li id="purchase-step-03" tabindex="-1">
        <h2>{{ steps[2].title }}</h2>
        <p>{{ steps[2].done }}</p>
        <a class="btn-app btn-app--text" href="#delivery">查看交付方式 ↓</a>
      </li>
    </ol>
    <div class="handbook">
      <nav aria-label="快速查找規定" class="lookup">
        <p class="label">INDEX　/　快速查找</p>
        <a
          v-for="rule in PURCHASE_RULES"
          :key="rule.id"
          :href="'#' + rule.id"
          class="btn-app btn-app--ghost btn-app--sm"
        >
          {{ rule.situation }}
          <span aria-hidden="true">↘</span>
        </a>
      </nav>
      <ContentPurchasePolicy />
    </div>
    <nav id="purchase-step-04" tabindex="-1" class="buying-related" aria-label="購買相關資源">
      <NuxtLink no-prefetch to="/care" class="ui-card">
        準備飼養環境
        <span aria-hidden="true">↗</span>
      </NuxtLink>
      <NuxtLink no-prefetch :to="purchaseFaq" class="ui-card">
        閱讀購買問答
        <span aria-hidden="true">↗</span>
      </NuxtLink>
      <NuxtLink no-prefetch to="/certificates" class="ui-card">
        查詢個體證書
        <span aria-hidden="true">↗</span>
      </NuxtLink>
    </nav>
  </div>
</template>

<style scoped>
.buying-guide {
  --paper: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  color: var(--txt);
  padding-top: var(--site-page-top-space);
  overflow-wrap: anywhere;
  line-height: 1.7;
}
.welcome,
.handbook,
.order-flow,
.buying-related {
  display: grid;
  gap: var(--site-grid-gap);
}
.welcome {
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
  align-items: start;
}
.welcome img {
  width: 100%;
  height: 100%;
  min-height: 0;
  position: absolute;
  inset: 0;
  border-radius: 24px;
  object-fit: cover;
  object-position: 50% 42%;
}
.buying-guide p {
  margin: 0;
}
.buying-guide .label,
.order-flow li::before {
  font: 700 12px/1.6 var(--font-body-zh);
  letter-spacing: 0.13em;
  color: var(--pri);
}
.portrait {
  position: relative;
  align-self: stretch;
}
.welcome .page-title {
  min-height: var(--site-page-heading-height);
  display: flex;
  align-items: center;
}
.welcome p:not(.label) {
  max-width: 46em;
}
.buying-guide a,
.buying-guide [tabindex],
.handbook :deep(tr[id]) {
  scroll-margin-block: calc(var(--site-nav-height, 64px) + 12px) 12px;
}
.terms,
.receipt,
.lookup {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.terms {
  margin-top: var(--site-stack-gap);
}
.receipt {
  background: var(--tint);
  border-radius: 18px;
  padding: var(--site-section-pad) var(--site-card-pad);
  margin: var(--site-section-space) 0;
}
.receipt svg {
  width: 32px;
  color: var(--pri);
}
.receipt div {
  flex: 1;
  min-width: 180px;
}
.receipt strong {
  font-size: 18px;
  color: var(--lens-ink);
}
.order-flow,
.buying-related {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 0;
  margin: 0;
  list-style: none;
}
.order-flow {
  counter-reset: purchasePhase;
}
.order-flow li,
.buying-related a {
  background: var(--paper);
  padding: var(--site-card-pad);
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 4px;
}
.order-flow li::before {
  counter-increment: purchasePhase;
  content: 'STEP  ' counter(purchasePhase, decimal-leading-zero);
  border-bottom: 1px solid var(--bd);
  padding-bottom: 4px;
  width: 100%;
}
.order-flow h2,
.handbook :deep(h2) {
  font: 700 clamp(18px, 1.45vw, 24px)/1.45 var(--font-heading-zh);
  margin: 2px 0;
}
.order-flow p {
  margin-bottom: 2px;
}
.order-flow a {
  margin-top: auto;
}
.handbook {
  grid-template-columns: minmax(200px, 20%) minmax(0, 1fr);
  align-items: start;
  gap: clamp(16px, 2vw, 32px);
  border-top: 1px solid var(--bd);
  margin: var(--site-section-space) 0;
  padding-top: var(--site-section-pad);
}
.lookup {
  position: sticky;
  top: calc(var(--site-nav-height, 64px) + 12px);
  align-items: stretch;
  flex-direction: column;
  gap: 4px;
}
.lookup p {
  margin-bottom: 2px;
}
.lookup a,
.buying-related a {
  justify-content: space-between;
}
.lookup span,
.buying-related span {
  color: var(--pri);
}
.handbook :deep(.purchase-policy) {
  margin: 0;
  min-width: 0;
}
#main-content .handbook :deep(.rules-table tbody tr:target) {
  background: var(--tint);
  box-shadow: inset 3px 0 var(--pri);
}
#main-content .handbook :deep(.rules-table th[scope='row']) {
  font: 700 17px/1.5 var(--font-heading-zh);
}
.handbook :deep(.rules-table thead) {
  background: var(--paper);
}
.handbook :deep(.rules-table td:last-child) {
  font-weight: 600;
}
.buying-related a {
  flex-direction: row;
  align-items: center;
  text-decoration: none;
  color: var(--txt);
  font: 700 19px/1.5 var(--font-heading-zh);
}
/* 桌機用同一列比較情況、做法和期限，行動版沿用逐項標籤。 */
@media (min-width: 768px) {
  #main-content .handbook :deep(.rules-table) {
    display: table;
  }
  #main-content .handbook :deep(.rules-table thead) {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip-path: none;
  }
  #main-content .handbook :deep(.rules-table tbody) {
    display: table-row-group;
  }
  #main-content .handbook :deep(.rules-table tbody tr) {
    display: table-row;
    border: 0;
    border-bottom: 1px solid var(--bd);
    background: transparent;
    box-shadow: none;
  }
  #main-content .handbook :deep(.rules-table tbody :is(th, td)) {
    display: table-cell;
    padding: 12px;
    background: transparent;
  }
  #main-content .handbook :deep(.rules-table .mobile-label) {
    display: none;
  }
}
@media (max-width: 960px) {
  .handbook {
    grid-template-columns: 1fr;
    gap: var(--site-section-space);
  }
  .lookup {
    position: static;
    flex-direction: row;
  }
  .lookup p {
    width: 100%;
    margin: 0;
  }
}
@media (max-width: 767px) {
  .order-flow,
  .buying-related {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .buying-guide a,
  .buying-guide [tabindex],
  .handbook :deep(tr[id]) {
    scroll-margin-block: 12px calc(var(--mobile-nav-height, 64px) + 12px);
  }
  .welcome {
    grid-template-columns: minmax(0, 1fr) 30%;
    gap: 6px 10px;
  }
  .welcome > div:first-child {
    display: contents;
  }
  .welcome .label,
  .welcome .page-title,
  .terms {
    grid-column: 1 / -1;
  }
  .portrait {
    grid-column: 2;
    grid-row: 3;
    min-height: 88px;
  }
  .welcome img {
    object-position: 100% 45%;
    border-radius: 14px;
  }
  .terms {
    gap: 4px;
    margin-top: 0;
  }
  .receipt {
    gap: 2px 8px;
  }
  .receipt div {
    flex-basis: calc(100% - 32px);
  }
  .receipt a {
    margin-left: 32px;
  }
  .receipt svg {
    width: 24px;
  }
  .order-flow li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: baseline;
    gap: 4px 10px;
  }
  .order-flow li::before {
    border: 0;
    padding: 0;
  }
  .order-flow p,
  .order-flow a {
    grid-column: 1 / -1;
    justify-self: start;
    margin: 0;
  }
  #main-content .handbook :deep(.rules-table tbody) {
    grid-template-columns: minmax(0, 1fr);
  }
  #main-content .handbook :deep(.rules-table tr[id]) {
    padding: var(--site-card-pad);
    border-radius: 14px;
    gap: 6px;
  }
  #main-content .handbook :deep(.rules-table th[scope='row']) {
    background: var(--tint);
    border-radius: 8px;
    padding: 6px 8px;
  }
  #main-content .handbook :deep(.rules-table .mobile-label) {
    display: inline;
    margin-right: 8px;
    font-weight: 700;
  }
  .buying-related a {
    font-size: 17px;
    padding: var(--site-card-pad);
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .order-flow li {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .order-flow li:hover {
    transform: translateY(-4px);
  }
}
</style>
