<script setup lang="ts">
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { PURCHASE_POLICY, PURCHASE_RULES, purchaseRuleHref } from '~/utils/customer-guidance'
import { absUrl } from '~/utils/site-constants'
import { guideArticle, getBreadcrumb, getBreadcrumbForPath, getSocialMeta, getWebPage } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'

const store = useMainStore()
const pageUrl = absUrl('/buying-guide')
const title = '購買流程｜從挑選到帶回家，會經過這幾步'
const summary = '向 GENCKO 購買守宮，先記下商城的個體 ID，透過官方 LINE 確認近況與售價，再約定付款方式、宅配或面交時間。'
const description = summary
const steps = [
  { title: '挑選個體', done: '查看品系與個體紀錄，記下想詢問的編號。' },
  { title: '附個體 ID 向官方 LINE 確認', done: '詢問目前能否購買，索取近期照片與進食紀錄。' },
  { title: '安排付款與交接', done: '確認付款方式、交付日期與收件安排。' },
]
const guide = getWebPage({
  url: pageUrl,
  name: title,
  mainEntity: guideArticle(pageUrl, '買守宮，流程長這樣', summary, steps),
  hasPart: PURCHASE_RULES.map(rule => ({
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
  script: [{ ...guide, description }, getBreadcrumb(getBreadcrumbForPath('/buying-guide'))]
    .map(item => ({ type: 'application/ld+json', innerHTML: serializeJsonLd(item) }))
})
</script>

<template>
  <div class="site-document-page buying-guide">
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
      <img src="/images/guide/hero-gecko.webp" alt="掌心上的橘色豹紋守宮" fetchpriority="high" />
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
      <NuxtLink no-prefetch to="/faq?category=purchase" class="ui-card">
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
  padding-block: clamp(18px, 2.1vw, 42px) 36px;
  overflow-wrap: anywhere;
  line-height: 1.7;
}
.welcome,
.handbook,
.order-flow,
.buying-related {
  display: grid;
  gap: clamp(14px, 1.5vw, 28px);
}
.welcome {
  grid-template-columns: 1.35fr 1fr;
  align-items: center;
}
.welcome img {
  width: 100%;
  height: clamp(220px, 17vw, 340px);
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
.welcome .page-title {
  margin: 8px 0 10px !important;
  font-size: clamp(28px, 3.25vw, 60px) !important;
  line-height: 1.3 !important;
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
  margin-top: 18px;
}
.receipt {
  background: var(--tint);
  border-radius: 18px;
  padding: 16px clamp(16px, 2vw, 38px);
  margin: 20px 0;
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
  padding: clamp(18px, 1.8vw, 36px);
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 8px;
}
.order-flow li::before {
  counter-increment: purchasePhase;
  content: 'STEP  ' counter(purchasePhase, decimal-leading-zero);
  border-bottom: 1px solid var(--bd);
  padding-bottom: 10px;
  width: 100%;
}
.order-flow h2,
.handbook :deep(h2) {
  font: 700 clamp(19px, 1.65vw, 32px)/1.45 var(--font-heading-zh);
  margin: 2px 0;
}
.order-flow p {
  margin-bottom: 8px;
}
.order-flow a {
  margin-top: auto;
}
.handbook {
  grid-template-columns: minmax(200px, 20%) minmax(0, 1fr);
  align-items: start;
  gap: 4vw;
  border-top: 1px solid var(--bd);
  margin: 32px 0;
  padding-top: 28px;
}
.lookup {
  position: sticky;
  top: 96px;
  align-items: stretch;
  flex-direction: column;
  gap: 6px;
}
.lookup p {
  margin-bottom: 10px;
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
#main-content .handbook :deep(.rules-table tbody) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  margin-top: 14px;
}
#main-content .handbook :deep(.rules-table tr[id]) {
  display: grid;
  grid-template-columns: 1fr 2.5fr 1.6fr;
  align-items: start;
  gap: 1.5vw;
  box-shadow: none;
  background: transparent;
  border: 0;
  border-top: 1px solid var(--bd);
  border-radius: 0;
  padding: 20px 0;
  line-height: 1.75;
}
#main-content .handbook :deep(.rules-table tr:target) {
  background: var(--tint);
  border-color: var(--pri);
  padding-inline: 12px;
}
.handbook :deep(.rules-table th[scope='row']) {
  font-weight: 700;
  font-size: 18px;
}
.handbook :deep(.mobile-label) {
  display: block;
  font: 700 13px/1.6 var(--font-body-zh);
  color: var(--txt-muted);
  margin-bottom: 5px;
}
.handbook :deep(th .mobile-label) {
  color: var(--pri);
}
.buying-related a {
  flex-direction: row;
  align-items: center;
  text-decoration: none;
  color: var(--txt);
  font: 700 19px/1.5 var(--font-heading-zh);
}
@media (max-width: 960px) {
  .handbook {
    grid-template-columns: 1fr;
    gap: 20px;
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
  .welcome,
  .order-flow,
  .buying-related {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .welcome img {
    height: clamp(128px, 38vw, 200px);
    border-radius: 16px;
  }
  .terms {
    gap: 4px;
    margin-top: 10px;
  }
  .receipt {
    margin: 12px 0;
    gap: 8px;
  }
  .receipt div {
    flex-basis: calc(100% - 36px);
  }
  .receipt a {
    margin-left: 32px;
  }
  .receipt svg {
    width: 24px;
  }
  .order-flow li {
    gap: 4px;
  }
  .order-flow p {
    margin: 0;
  }
  .handbook {
    margin: 22px 0;
    padding-top: 20px;
  }
  #main-content .handbook :deep(.rules-table tr[id]) {
    grid-template-columns: 1fr;
    gap: 12px;
    padding: 16px 0;
  }
  .buying-related a {
    font-size: 17px;
    padding: 16px;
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
