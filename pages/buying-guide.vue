<script setup lang="ts">
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { PURCHASE_POLICY } from '~/utils/customer-guidance'
import { STUDIO_EVIDENCE_PATH } from '~/utils/site-constants'

const store = useMainStore()
const pageUrl = 'https://www.genckobreeding.com/buying-guide'

useHead({
  title: '購買流程｜從挑選到帶回家，會經過這幾步',
  meta: [
    {
      name: 'description',
      content: '找喜歡的守宮、私訊問清楚、準備環境和到家適應，購買守宮的流程一頁看懂。'
    },
    { property: 'og:title', content: '購買流程｜從挑選到帶回家，會經過這幾步' },
    { property: 'og:description', content: '流程一項一項看，要做什麼一目了然。' },
    { property: 'og:url', content: pageUrl }
  ],
  link: [{ rel: 'canonical', href: pageUrl }]
})
</script>

<template>
  <div class="site-document-page buying-guide">
    <header class="buying-header">
      <h1 class="page-title">買守宮，流程長這樣</h1>
      <ol class="purchase-steps" aria-label="購買流程步驟">
        <li id="purchase-step-01" tabindex="-1">
          <h2>挑選個體</h2>
          <NuxtLink no-prefetch to="/shop" class="btn-app btn-app--text">
            查看可選個體 →
          </NuxtLink>
        </li>
        <li id="purchase-step-02" tabindex="-1">
          <h2>附個體 ID 向官方 LINE 確認</h2>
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
          <h2>安排付款與交接</h2>
          <p>確認付款方式、交付日期與收件安排。</p>
        </li>
      </ol>
      <aside id="purchase-step-05" class="receipt-summary" aria-label="收件提醒" tabindex="-1">
        <ul>
          <li>
            <strong>收件{{ PURCHASE_POLICY.recording }}</strong>。
          </li>
          <li>
            <strong>異常於{{ PURCHASE_POLICY.reportDeadline }}回報</strong>，並保留開箱影片與照片。
          </li>
        </ul>
      </aside>
    </header>

    <ContentPurchasePolicy />

    <nav id="purchase-step-04" tabindex="-1" class="buying-related" aria-label="購買相關資源">
      <NuxtLink no-prefetch to="/care" class="btn-app btn-app--text">準備飼養環境 →</NuxtLink>
      <NuxtLink no-prefetch to="/faq?category=purchase" class="btn-app btn-app--text">
        閱讀購買問答 →
      </NuxtLink>
      <NuxtLink no-prefetch :to="STUDIO_EVIDENCE_PATH" class="btn-app btn-app--text">
        了解品牌與資料 →
      </NuxtLink>
    </nav>
  </div>
</template>

<style scoped>
.buying-guide {
  padding-inline: clamp(10px, 3vw, 24px);
  overflow-wrap: anywhere;
}
.buying-guide [id] {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + 16px);
}
.buying-header {
  padding-block: clamp(12px, 2vw, 24px);
}
.purchase-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 24px;
  padding-inline-start: 1.4em;
  margin-block: 16px 12px;
}
.purchase-steps li::marker {
  color: var(--pri);
  font-weight: 800;
}
.purchase-steps h2 {
  margin: 0;
  font-size: 1rem;
}
.purchase-steps p {
  margin: 6px 0 0;
}
.receipt-summary {
  padding: 12px 16px 4px;
  border-inline-start: 3px solid var(--pri);
  background: var(--card-bg-solid);
}
.receipt-summary ul {
  margin: 0;
  padding-inline-start: 1.25em;
}
.buying-related {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  padding-block: 12px;
  border-block-start: 1px solid var(--bd);
}
@media (max-width: 767px) {
  .purchase-steps {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .buying-guide [id] {
    scroll-margin-top: 12px;
  }
}
</style>
