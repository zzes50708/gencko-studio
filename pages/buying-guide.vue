<script setup lang="ts">
import HomeReveal from '~/components/home/HomeReveal.vue'
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { ref, onMounted, onUnmounted } from 'vue'

const store = useMainStore()
const flowRoot = ref<HTMLElement | null>(null)
const activeStep = ref(0)
let stepObserver: IntersectionObserver | undefined
onMounted(() => {
  if (!flowRoot.value || !('IntersectionObserver' in window)) return
  const steps = [...flowRoot.value.querySelectorAll<HTMLElement>('.poster-node')]
  const visible = new Set<number>()
  stepObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const index = steps.indexOf(entry.target as HTMLElement)
        if (entry.isIntersecting) visible.add(index)
        else visible.delete(index)
      }
      if (visible.size) {
        // 頁尾可能無法再向上對齊；明確跳轉且仍可見的焦點步驟優先。
        const focused = steps.findIndex((step) => step.matches(':focus'))
        if (focused >= 0 && visible.has(focused)) {
          activeStep.value = focused
          return
        }
        const readingTop = window.innerWidth < 768 ? 14 : 102
        const readingBottom = window.innerHeight * 0.55
        let best = activeStep.value
        let largest = -1
        for (const index of visible) {
          const rect = steps[index]?.getBoundingClientRect()
          if (!rect) continue
          const coverage = Math.max(
            0,
            Math.min(rect.bottom, readingBottom) - Math.max(rect.top, readingTop)
          )
          if (coverage > largest) {
            largest = coverage
            best = index
          }
        }
        activeStep.value = best
      }
    },
    {
      rootMargin: `${window.innerWidth < 768 ? '-14px' : '-102px'} 0px -45% 0px`,
      threshold: [0, 0.1, 0.25, 0.5, 1]
    }
  )
  steps.forEach((step) => stepObserver?.observe(step))
})
onUnmounted(() => stepObserver?.disconnect())
function jumpToStep(event: MouseEvent, index: number) {
  const target = flowRoot.value?.querySelector<HTMLElement>(
    `#purchase-step-${String(index + 1).padStart(2, '0')}`
  )
  if (!target) return
  activeStep.value = index
  event.preventDefault()
  const top = Math.max(
    0,
    target.getBoundingClientRect().top + window.scrollY - (window.innerWidth < 768 ? 12 : 100)
  )
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const lenis = (window as any).__lenis
  if (lenis) {
    lenis.resize()
    lenis.scrollTo(top, { immediate: reduced, force: true, duration: 0.65 })
  } else window.scrollTo({ top, behavior: reduced ? 'instant' : 'smooth' })
  target.focus({ preventScroll: true })
}

const pageUrl = 'https://www.genckobreeding.com/buying-guide'

// 輕量 inline SVG（stroke 用 currentColor，隨主題變色）
const icons = {
  pick: '<path d="M12 20s-7-4.2-7-9.3A3.4 3.4 0 0 1 12 7a3.4 3.4 0 0 1 7 3.7C19 15.8 12 20 12 20z"/>',
  chat: '<path d="M4 5h16v11H9l-4 3v-3H4z"/><path d="M8 9h8"/><path d="M8 12h5"/>',
  deal: '<path d="M9 12l2 2 4-4"/><path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v9h14v-9"/>',
  rest: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'
}

const flowLabels = ['挑選', '詢問', '確認', '到家前', '到家後']

// 在對應步驟提供聯絡與購買規定入口，沿用現有官方資訊。
const flowNodes = [
  {
    no: '01',
    icon: icons.pick,
    group: '買前',
    title: '找找喜歡的守宮',
    body: '找外觀喜歡、狀況良好、價格能接受的守宮',
    to: '/shop',
    linkLabel: '去逛守宮'
  },
  {
    no: '02',
    icon: icons.chat,
    group: '私訊',
    title: '私訊官方',
    body: '附上個體 ID 詢問是否仍可購買、近期狀態及基因紀錄，並確認下方購買與售後規定。',
    to: store.lineLink,
    external: true,
    linkLabel: '聯絡官方 LINE'
  },
  {
    no: '03',
    icon: icons.deal,
    group: '購買',
    title: '確保已經了解規定',
    body: '先閱讀購買與售後規定，付款方式、交易時間與保留安排請向工作室確認。',
    to: '/faq?category=purchase',
    linkLabel: '查看購買與售後規定'
  },
  {
    no: '04',
    icon: icons.home,
    group: '到家前',
    title: '先把環境備好',
    body: '環境布置好、熱區冷區準備好、食物營養品準備好。',
    to: '/care',
    linkLabel: '看飼養頁'
  },
  {
    no: '05',
    icon: icons.rest,
    group: '到家後',
    title: '讓寶寶先休息',
    body: '開箱全程錄影，先確認個體外觀與狀態再安置；到貨有異常請於收件後 24 小時內聯絡官方 LINE。餵食與適應安排依交接說明。'
  }
]

const checkpoints = [
  {
    title: '私訊前',
    rows: ['想問哪一隻', '守宮的基因與特性都了解了嗎']
  },
  {
    title: '購買時',
    rows: ['保留天數、付款方式講定', '確認寄出日期跟包裝方式']
  },
  {
    title: '到家後',
    rows: ['到家後先安置，適應與餵食安排依個體交接說明。', '拍照錄影，有疑慮第一時間詢問不要拖']
  }
]

useHead({
  title: '購買流程｜從挑選到帶回家，會經過這幾步',
  meta: [
    {
      name: 'description',
      content: '找喜歡的守宮、私訊問清楚、準備環境和到家適應，購買守宮的流程一頁看懂。'
    },
    { property: 'og:title', content: '購買流程｜從挑選到帶回家，會經過這幾步' },
    {
      property: 'og:description',
      content: '流程一項一項看，要做什麼一目了然。'
    },
    { property: 'og:url', content: pageUrl }
  ],
  link: [{ rel: 'canonical', href: pageUrl }]
})
</script>

<template>
  <div ref="flowRoot" class="site-document-page flow-page">
    <div class="flow-document-meta" aria-label="購買流程說明">
      <span>GENCKO PURCHASE NOTES</span>
      <span>PREPARE / REVIEW / DECIDE</span>
    </div>
    <PageHero layout="stack" kicker="BUYING FLOW" title="買守宮，流程長這樣">
      <nav class="hero-strip" aria-label="購買流程步驟">
        <template v-for="(item, idx) in flowLabels" :key="item">
          <a
            class="hero-strip-item"
            :href="`#purchase-step-${String(idx + 1).padStart(2, '0')}`"
            :aria-current="Math.min(activeStep, flowLabels.length - 1) === idx ? 'step' : undefined"
            @click="jumpToStep($event, idx)"
          >
            {{ item }}
          </a>
          <span v-if="idx < flowLabels.length - 1" class="hero-strip-line">
            <span class="hero-strip-arrow">→</span>
          </span>
        </template>
      </nav>
    </PageHero>

    <nav
      class="purchase-decision-path"
      data-testid="purchase-decision-path"
      aria-label="購買決策入口"
    >
      <NuxtLink no-prefetch to="/why-gencko">了解品牌與資料</NuxtLink>
      <NuxtLink no-prefetch to="/faq?category=purchase">閱讀購買問答</NuxtLink>
      <NuxtLink no-prefetch to="/care">準備飼養環境</NuxtLink>
      <NuxtLink no-prefetch to="/shop" class="is-primary">查看可選個體</NuxtLink>
    </nav>

    <ContentPurchasePolicy />
    <section class="content-grid">
      <Timeline :nodes="flowNodes" :active-step="activeStep + 1" />

      <HomeReveal as="section" :lift="false" class="check-panel card">
        <div class="panel-head">
          <div class="panel-kicker">CHECKPOINT</div>
          <h2 class="sec-title">三個檢查點</h2>
        </div>

        <div class="check-grid">
          <article v-for="item in checkpoints" :key="item.title" class="check-card">
            <div class="check-title">{{ item.title }}</div>
            <div class="check-list">
              <div v-for="row in item.rows" :key="row" class="check-item">
                <span class="check-badge" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="3"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M5 12l5 5L20 6" />
                  </svg>
                </span>
                <span>{{ row }}</span>
              </div>
            </div>
          </article>
        </div>
      </HomeReveal>
    </section>
  </div>
</template>

<style scoped>
.flow-page :deep(.poster-node .node-card) {
  border: 1px solid var(--bd);
  border-radius: 8px;
  background: var(--card-bg-solid);
}
.flow-page :deep(.poster-node:focus .node-card),
.flow-page :deep(.poster-node:focus-within .node-card) {
  border-color: var(--pri);
}
.flow-page :deep(.poster-node:focus .node-no) {
  color: var(--pri);
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .flow-page :deep(.node-card:has(.node-link:hover)) {
    border-color: var(--pri);
  }
}
.hero-strip a {
  text-decoration: none;
}
.hero-strip a:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 3px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .hero-strip a:hover {
    color: var(--pri);
    text-decoration: underline;
    text-underline-offset: 5px;
  }
}
.flow-page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 4px 18px 48px;
}

.flow-document-meta {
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

.flow-document-meta span:first-child {
  color: var(--pri);
}

.card {
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.purchase-decision-path {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  overflow: hidden;
  margin-bottom: 18px;
  border: 1px solid var(--bd);
  border-radius: var(--radius-lg);
  background: var(--bd);
  box-shadow: var(--shadow-card);
}

.decision-path-copy,
.purchase-decision-path a {
  min-height: 76px;
  padding: 14px 16px;
  background: var(--card-bg-solid);
}

.decision-path-copy {
  display: grid;
  align-content: center;
  gap: 4px;
}

.decision-path-copy span {
  color: var(--pri);
  font-size: 0.68rem;
  font-weight: 900;
  letter-spacing: 0.14em;
}

.decision-path-copy strong {
  color: var(--txt);
}

.purchase-decision-path a {
  display: flex;
  align-items: center;
  color: var(--txt);
  font-size: 0.82rem;
  font-weight: 800;
  text-decoration: none;
}

.purchase-decision-path a.is-primary {
  background: var(--pri);
  color: #fff;
}

/* Hero 內的流程 pill 帶（slot 內容，樣式留在頁面） */
.hero-strip {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.hero-strip-item {
  display: inline-flex;
  align-items: center;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--bd);
  background: rgba(128, 128, 128, 0.05);
  color: var(--txt);
  font-weight: 800;
  font-size: 0.9rem;
}

.hero-strip-line {
  position: relative;
  width: 26px;
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--pri), rgba(232, 68, 10, 0.2));
}

.hero-strip-arrow {
  position: absolute;
  right: -3px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--pri);
  font-size: 0.85rem;
  line-height: 1;
}

/* ---------- Content grid ---------- */
.content-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
  gap: 16px;
  margin-bottom: 16px;
}

.panel-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--pri);
  font-weight: 900;
  font-size: 0.82rem;
  letter-spacing: 0.16em;
}

.panel-kicker::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--pri);
  box-shadow: 0 0 0 4px var(--pri-glow-soft);
}

/* ---------- Checkpoint panel ---------- */
.check-panel {
  display: grid;
  align-content: start;
  padding: 20px;
  background: var(--card-bg);
}

.panel-head {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
}

.sec-title,
.check-title {
  margin: 0;
  color: var(--txt);
  font-weight: 900;
}

.check-grid {
  display: grid;
  gap: 12px;
}

.check-card {
  display: grid;
  gap: 8px;
  padding: 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--bd);
  background: rgba(128, 128, 128, 0.05);
  transition:
    transform var(--transition),
    border-color var(--transition),
    box-shadow var(--transition);
}

.check-title {
  color: var(--pri);
  font-size: 0.98rem;
}

.check-list {
  display: grid;
  gap: 8px;
}

.check-item {
  display: grid;
  grid-template-columns: 24px 1fr;
  gap: 8px;
  align-items: center;
  color: var(--txt);
  font-weight: 700;
  font-size: 0.9rem;
}

.check-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  color: var(--ok-text);
  border: 2px solid var(--ok-text);
}

.check-badge svg {
  width: 12px;
  height: 12px;
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .purchase-decision-path a:not(.is-primary):hover {
    color: var(--pri);
    background: var(--pri-glow-soft);
  }

  .check-card:hover {
    border-color: var(--bd-hover);
    transform: translateY(-3px);
    box-shadow: var(--shadow-hover);
  }
}

@media (max-width: 900px) {
  .purchase-decision-path {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .decision-path-copy {
    grid-column: 1 / -1;
  }

  .content-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .flow-page {
    font-size: 13px;
    padding: 4px 10px 32px;
  }

  .hero-strip-item {
    padding: 4px 10px;
    font-size: 0.8rem;
  }

  .hero-strip-line {
    width: 16px;
  }

  .check-panel {
    padding: 16px;
  }

  .sec-title,
  .check-title {
    font-size: 0.98rem;
  }

  .check-item {
    font-size: 0.82rem;
  }

  .purchase-decision-path a {
    min-height: var(--control-min-height);
    padding: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .check-card {
    transition: none;
  }

  .purchase-decision-path a {
    transition: none;
  }

  .check-card:hover {
    transform: none;
  }
}
/* 選購導讀以檢查清單的理性結構呈現，避免色塊壓過內容。 */
.buying-guide-page,
.buying-hero,
.decision-path,
.check-panel,
.check-card,
.buying-cta {
  border-radius: 0;
  box-shadow: none;
}

.buying-hero h1,
.check-title,
.decision-path-copy strong {
  font-family: 'Noto Serif TC', serif;
  letter-spacing: -0.03em;
}

.buying-hero,
.decision-path,
.check-panel {
  background-image: none;
}

.check-card,
.buying-cta {
  border-radius: 2px;
}

.flow-page,
.purchase-decision-path,
.check-panel,
.check-card {
  border-radius: 0;
  box-shadow: none;
}

.flow-page .sec-title,
.flow-page .check-title {
  font-family: 'Noto Serif TC', serif;
}

.hero-strip-item,
.purchase-decision-path a {
  border-radius: 2px;
}

/* 購買流程改為交易前檢查表，讓每一步的先後關係比色塊更清楚。 */
.hero-strip {
  gap: 0;
  padding: 12px 0;
  border-width: 1px 0;
}

.hero-strip-item,
.hero-strip-line {
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.hero-strip-item {
  padding: 0 12px 0 0;
  border: 0;
}

.hero-strip-line {
  width: 22px;
  background: var(--bd);
}

.purchase-decision-path {
  gap: 0;
  margin-bottom: 32px;
  border-width: 1px 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.decision-path-copy,
.purchase-decision-path a {
  border-right: 1px solid var(--bd);
  background: transparent;
}

.purchase-decision-path > :last-child {
  border-right: 0;
}

.purchase-decision-path a.is-primary {
  background: var(--pri);
}

.check-panel {
  padding: 26px 0;
  border-width: 1px 0;
  border-radius: 0;
  background: transparent;
}

.check-grid {
  gap: 0;
  border-top: 1px solid var(--bd);
}

.check-card {
  padding: 16px 0;
  border-width: 0 0 1px;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.check-badge,
.panel-kicker::before {
  border-radius: 0;
  box-shadow: none;
}

.check-badge {
  border: 0;
  background: var(--ok-text);
  color: #fff;
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .purchase-decision-path a:not(.is-primary):hover,
  .check-card:hover {
    transform: none;
    background: transparent;
    box-shadow: none;
  }
}

@media (max-width: 900px) {
  .decision-path-copy,
  .purchase-decision-path a {
    border-bottom: 1px solid var(--bd);
  }

  .purchase-decision-path > :last-child {
    border-bottom: 0;
  }
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .check-card:hover {
    transform: none;
    box-shadow: none;
  }
}
/* 流程與檢查點移除大型包框，只有操作入口保留按鈕。 */
.flow-page {
  padding: 8px 18px 28px;
}
.flow-page :deep(.page-hero) {
  padding: 22px 0;
  margin-bottom: 16px;
  border: 0;
}
.flow-page :deep(.page-title) {
  font-size: clamp(2rem, 4.5vw, 3.5rem);
  line-height: 1.35;
}
.purchase-decision-path {
  padding: 14px 0;
  margin-bottom: 20px;
  border: 0;
  border-block: 1px solid var(--bd);
  background: transparent;
  box-shadow: none;
  gap: 10px;
}
.purchase-decision-path a {
  border: 1px solid var(--txt);
  border-radius: 2px;
  min-height: 44px;
}
.check-panel {
  border: 0;
  padding: 0;
  background: transparent;
  box-shadow: none;
}
.check-group {
  border: 0;
  border-bottom: 1px solid var(--bd);
  padding: 14px 0;
  background: transparent;
}
.content-grid {
  margin-bottom: 20px;
  gap: 28px;
}
.flow-page :deep(.poster) {
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  border-radius: 0;
}
.flow-page :deep(.node-card) {
  padding: 16px;
  border-radius: 2px;
  padding: 12px 0;
  border: 0;
  border-bottom: 1px solid var(--bd);
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  transform: none;
}
.flow-page :deep(.node-no) {
  border-radius: 0;
  background: transparent;
  color: var(--pri);
  box-shadow: none;
}
.flow-page :deep(.node-line) {
  background: var(--bd);
}
.flow-page :deep(.node-link) {
  border: 1px solid var(--txt);
  border-radius: 2px;
  padding: 8px 14px;
  width: fit-content;
  color: var(--txt);
}
.check-grid {
  border: 0;
  gap: 0;
}
.check-card {
  border: 0;
  border-bottom: 1px solid var(--bd);
  border-radius: 0;
  padding: 14px 0;
  background: transparent;
  box-shadow: none;
}
.check-badge {
  background: transparent;
  color: var(--pri);
  border: 0;
  border-radius: 0;
}
.check-title {
  font-family: var(--font-heading-zh);
}
.flow-page :deep(.node-link) {
  justify-self: start;
}
.flow-page :deep(.page-hero) {
  background: transparent !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}
.flow-page :deep(.page-title) {
  border: 0;
  padding-left: 0;
  text-align: left;
}
.hero-strip {
  gap: 12px;
}
.hero-strip-line {
  min-width: 22px;
  margin: 0;
}
.purchase-decision-path a {
  min-height: 44px;
  padding: 10px 14px;
}
.flow-page :deep(.sec-title) {
  border: 0;
  padding-left: 0;
}
.flow-page :deep(.node-title),
.check-title {
  text-align: left;
}
.flow-page :deep(.page-hero) {
  background: transparent !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}
.flow-page :deep(.page-title) {
  border: 0;
  padding-left: 0;
  text-align: left;
}
.hero-strip {
  gap: 12px;
}
.hero-strip-line {
  min-width: 22px;
  margin: 0;
}
.purchase-decision-path a {
  min-height: 44px;
  padding: 10px 14px;
}
.flow-page :deep(.sec-title) {
  border: 0;
  padding-left: 0;
}
.flow-page :deep(.node-title),
.check-title {
  text-align: left;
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
.decision-path-copy {
  padding: 0;
  border: 0;
}
@media (max-width: 768px) {
  .purchase-decision-path .decision-path-copy {
    border: 0;
    padding: 0 0 10px;
  }
}
@media (max-width: 767px) {
  .purchase-decision-path {
    padding: 10px 0;
    gap: 6px;
    margin-block: 10px;
  }
  .purchase-decision-path .decision-path-copy {
    grid-column: 1 / -1;
    padding: 0;
    min-height: 26px;
  }
  .decision-path-copy span {
    display: none;
  }
  .decision-path-copy strong {
    font-size: 0.85rem;
  }
  .purchase-decision-path a {
    min-height: 44px;
    padding: 6px 8px;
    font-size: 0.8rem;
  }
}
</style>

<style scoped>
/* 流程維持原有順序與完整資訊，以緊湊節奏呈現。 */
@media (max-width: 767px) {
  .content-grid {
    gap: 16px;
    margin-bottom: 10px;
  }
  .flow-page :deep(.poster-node) {
    grid-template-columns: 36px minmax(0, 1fr);
    column-gap: 8px;
  }
  .flow-page :deep(.poster-node:not(:last-child)) {
    padding-bottom: 8px;
  }
  .flow-page :deep(.poster-node:not(:last-child) .node-pin::after) {
    margin-bottom: -8px;
  }
  .flow-page :deep(.node-no) {
    width: 32px;
    height: 32px;
    font-size: 12px;
  }
  .flow-page :deep(.node-card) {
    padding-block: 8px;
    gap: 4px;
  }
  .flow-page :deep(.node-title) {
    font-size: 16px;
    line-height: 1.4;
  }
  .flow-page :deep(.node-body) {
    font-size: 13px;
    line-height: 1.5;
  }
  .check-panel,
  .check-group,
  .check-card {
    padding-block: 10px;
  }
}
</style>

<style scoped>
.hero-strip-item[aria-current='step'] {
  color: var(--pri);
  text-decoration: underline;
  text-underline-offset: 6px;
}
.flow-page :deep(.poster-node.is-current .node-no) {
  background: var(--pri);
  border-color: var(--pri);
  color: white;
}
.flow-page :deep(.poster-node.is-current .node-card) {
  border-color: var(--pri);
  box-shadow: inset 3px 0 color-mix(in srgb, var(--pri) 65%, transparent);
}
.flow-page :deep(.node-card) {
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease;
}
@media (prefers-reduced-motion: reduce) {
  .flow-page :deep(.node-card) {
    transition: none;
  }
}
</style>
