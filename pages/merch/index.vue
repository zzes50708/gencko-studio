<script setup lang="ts">
import { getBreadcrumb, getBreadcrumbForPath } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { useCopyFeedback } from '~/composables/useCopyFeedback'
const beginCopy = useCopyFeedback()
import HomeReveal from '~/components/home/HomeReveal.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useHead } from '#imports'
import { SOCIAL_LINKS } from '~/utils/site-constants'
import { MERCH_AVAILABILITY } from '~/utils/merch-availability'

const selectedTemplateId = ref('a4')
const mobileCabinet = useMediaQuery('(max-width: 767px), (pointer: coarse), (hover: none)')
const mobileCabinetModal = useHistoryModal('mobile-cabinet', () => mobileCabinet.value)
const mobileCabinetDialog = mobileCabinetModal.dialog
const mobileCabinetContent = ref<HTMLElement | null>(null)
const mobileCabinetLaunch = ref<HTMLButtonElement | null>(null)
let mobileClosePointer: { id: number; x: number; y: number } | null = null
// 配置面板與頁面各自捲動，鍵盤切換時需避開固定導覽和生成列。
function revealControl(event: FocusEvent) {
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
  if (target.matches('button, a, input, textarea, select')) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}

function closeMobileCabinet() {
  if (mobileCabinetModal.isOpen.value) void mobileCabinetModal.close()
}
function startMobileClose(event: PointerEvent) {
  if (event.pointerType === 'touch' && event.isPrimary) event.preventDefault()
  mobileClosePointer =
    event.pointerType === 'touch' && event.isPrimary
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : null
}
function finishMobileClose(event: PointerEvent) {
  const start = mobileClosePointer
  mobileClosePointer = null
  // WebGL 手勢後部分瀏覽器會抑制相容 click；只接受原地輕點，不接受拖曳。
  if (
    start?.id === event.pointerId &&
    Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8
  )
    closeMobileCabinet()
}
function openMobileCabinet() {
  // 觸控瀏覽器不一定自動聚焦按鈕，先記住正確的返回位置。
  mobileCabinetLaunch.value?.focus({ preventScroll: true })
  mobileCabinetModal.open()
}
watch(mobileCabinet, (mobile) => {
  if (!mobile && mobileCabinetModal.isOpen.value) void mobileCabinetModal.close()
})
const equipment = ref<string[]>([])
type Configuration = {
  rows: number
  columns: number
  finish: string
  boxLabel?: string
  boxDimensions?: { length: number; width: number; height: number }
  boxColor?: string
  counts?: Record<string, number>
  ledLayers?: number
  heatingMat?: string
  ledColor?: string
  lightLevel?: number
  storageHeight?: number
  storageStyle?: 'drawer' | 'doors' | 'open'
  dimensions?: { width: number; height: number; depth: number }
  clearances?: { horizontal: number; vertical: number; depth: number; controlHeight: number }
}
const configuration = ref<Configuration>({ rows: 4, columns: 2, finish: '待選擇' })
const needs = ref({ species: '', space: '', budget: '', note: '', boxSize: '', finish: '' })
const copyStatus = ref('')
let copyRequest = 0
const summaryField = ref<HTMLTextAreaElement | null>(null)
const accessoryPrices = [
  ['溫度計', '200／個'],
  ['一般開關', '100／個'],
  ['金屬發光開關', '250／個'],
  ['額外內嵌式溫控', '600／個'],
  ['萬向輪', '100／個'],
  ['LED 間接照明', '依訂製報價'],
  ['抽屜與收納櫃', '依訂製報價'],
  ['三色可調 LED', '依訂製報價']
]
const equipmentNames: Record<string, string> = {
  thermometer: '溫度計',
  switch: '一般開關',
  metalSwitch: '金屬發光開關',
  extraThermostat: '額外內嵌式溫控',
  led: 'LED 間接照明',
  storage: '抽屜與收納櫃',
  rgbLed: '三色可調 LED',
  wheels: '萬向輪'
}
function updateConfiguration(value: Configuration & { capabilities: string[] }) {
  equipment.value = value.capabilities
  configuration.value = { ...value }
}
const equipmentSummary = computed(() => {
  const c = configuration.value
  const items = Object.entries(c.counts || {})
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${equipmentNames[key] || key} × ${count}`)
  if (c.ledLayers)
    items.push(
      `LED ${c.ledLayers} 層／${({ warm: '暖白', neutral: '自然白', cool: '冷白' } as Record<string, string>)[c.ledColor || 'warm']}`
    )
  if (c.storageHeight)
    items.push(
      `底部收納：${c.storageStyle === 'doors' ? '雙開門' : c.storageStyle === 'open' ? '無門' : '抽屜'}，內高 ${c.storageHeight} cm`
    )
  if (equipment.value.includes('wheels')) items.push('萬向輪組')
  return items.join('、') || '無額外加購'
})
const inquiry = computed(() =>
  [
    '客製化爬蟲設備需求',
    MERCH_AVAILABILITY,
    `款式：${configuration.value.boxLabel || '待選擇'}木製爬櫃`,
    `盒款：${configuration.value.boxLabel || '待選擇'}；盒色：${configuration.value.boxColor === 'smoke' ? '霧黑' : '透白'}`,
    configuration.value.boxDimensions
      ? `盒體長×寬×高：${configuration.value.boxDimensions.length} × ${configuration.value.boxDimensions.width} × ${configuration.value.boxDimensions.height} cm`
      : '盒體尺寸：待確認',
    configuration.value.dimensions
      ? `櫃體寬×高×深（規劃值）：${configuration.value.dimensions.width} × ${configuration.value.dimensions.height} × ${configuration.value.dimensions.depth} cm`
      : '櫃體尺寸：待確認',
    '層板與櫃壁厚度：2 cm',
    configuration.value.clearances
      ? `預留間隙（cm）：水平 ${configuration.value.clearances.horizontal}／垂直 ${configuration.value.clearances.vertical}／深度 ${configuration.value.clearances.depth}；控制區高 ${configuration.value.clearances.controlHeight}`
      : '',
    `配置：每層 ${configuration.value.columns} 抽 × ${configuration.value.rows} 層，共 ${configuration.value.columns * configuration.value.rows} 抽`,
    `標配：貼皮木製櫃體、內嵌式溫控、${configuration.value.heatingMat === 'korea' ? '韓國加熱墊' : '美國加熱墊'}`,
    `貼皮：${needs.value.finish || configuration.value.finish}（以實際樣本確認）`,
    `選配：${equipmentSummary.value}`,
    `物種與數量：${needs.value.species || '待討論'}`,
    `可用空間（寬×深×高 cm）：${needs.value.space || '待確認'}`,
    `預算範圍：${needs.value.budget || '待討論'}`,
    `其他需求：${needs.value.note || '無'}`,
    '以上僅為規劃討論，非正式訂單。'
  ].join('\n')
)
watch(
  inquiry,
  () => {
    copyRequest++
    copyStatus.value = ''
  },
  { flush: 'sync' }
)
onBeforeUnmount(() => {
  copyRequest++
})
async function copyInquiry() {
  const request = ++copyRequest
  const text = inquiry.value
  const trigger = document.activeElement
  copyStatus.value = ''
  const feedback = beginCopy()
  try {
    await navigator.clipboard.writeText(text)
    if (!feedback.current()) return
    if (request !== copyRequest) return
    feedback.success()
    copyStatus.value = '已複製，請開啟 Gencko LINE 並貼上需求。'
  } catch {
    if (!feedback.current()) return
    if (request !== copyRequest) return
    if (document.activeElement !== trigger) {
      copyStatus.value = '無法自動複製，請手動複製需求摘要。'
      return
    }
    summaryField.value?.focus({ preventScroll: true })
    summaryField.value?.select()
    try {
      if (!document.execCommand('copy')) throw new Error('複製失敗')
      feedback.success()
      copyStatus.value = '已複製，請開啟 Gencko LINE 並貼上需求。'
    } catch {
      copyStatus.value = '無法自動複製，已選取需求摘要，請手動複製。'
    }
  }
}

useHead({
  title: '客製化爬蟲設備｜規劃中・尚未販售',
  meta: [
    {
      name: 'description',
      content: `${MERCH_AVAILABILITY} Gencko 與 Honeycomb 蜂巢工作室協作的客製化爬蟲設備配置預覽，可模擬盒款、層數、貼皮與設備。`
    },
    { name: 'keywords', content: '客製化爬蟲設備, 訂製爬櫃, 爬蟲櫃, 爬缸, A4爬櫃, A6爬櫃' },
    { property: 'og:title', content: '客製化爬蟲設備｜規劃中・尚未販售' },
    {
      property: 'og:description',
      content: MERCH_AVAILABILITY
    },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: 'https://www.genckobreeding.com/merch' }
  ],
  link: [{ rel: 'canonical', href: 'https://www.genckobreeding.com/merch' }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(getBreadcrumb(getBreadcrumbForPath('/merch')))
    },
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: '客製化爬蟲設備規劃服務',
        description: MERCH_AVAILABILITY,
        url: 'https://www.genckobreeding.com/merch',
        provider: { '@type': 'Organization', name: 'Gencko Breeding Studio' },
        areaServed: { '@type': 'Country', name: 'Taiwan' },
        serviceType: '客製化爬蟲設備規劃'
      })
    }
  ]
})
</script>

<template>
  <div class="site-document-page cabinet-page" @focusin="revealControl">
    <header class="cabinet-hero">
      <div>
        <span class="eyebrow">GENCKO　/　HABITAT STUDIO</span>
        <h1 class="page-title">客製化爬蟲設備</h1>
        <aside class="cabinet-availability" role="note" aria-label="販售狀態與購買地區">
          <strong>規劃中・尚未開始販售</strong>
          <span>未來開放後僅限台灣地區購買。</span>
        </aside>
      </div>
      <div class="cabinet-hero__actions">
        <ClientOnly>
          <template #fallback>
            <span class="btn-app btn-app--primary" aria-hidden="true">開始配置</span>
          </template>
          <button
            v-if="mobileCabinet"
            ref="mobileCabinetLaunch"
            type="button"
            class="btn-app btn-app--primary"
            aria-haspopup="dialog"
            aria-controls="mobile-cabinet-dialog"
            @click="openMobileCabinet"
          >
            開始配置
          </button>
          <a v-else href="#cabinet-configurator" class="btn-app btn-app--primary">開始配置</a>
        </ClientOnly>
        <a href="#cabinet-inquiry" class="btn-app btn-app--secondary">整理需求</a>
      </div>
    </header>

    <section
      id="cabinet-configurator"
      class="cabinet-3d-slot"
      aria-labelledby="cabinet-3d-title"
      tabindex="-1"
    >
      <div class="cabinet-section-head model-head">
        <span>01 / CONFIGURE IN 3D</span>
        <h2 id="cabinet-3d-title">3D 客製模擬系統</h2>
      </div>
      <div class="plan-preview">
        <div class="drawing" aria-hidden="true">
          <svg
            viewBox="0 0 170 162"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linejoin="round"
          >
            <path d="M16 26L51 8H154L119 26Z M119 26L154 8V124L119 145Z" fill="var(--tint)" />
            <path d="M16 26H119V145H16ZM16 44H119M23 32H43V38H23Z" />
            <path stroke="var(--pri)" stroke-width="3" d="M28 35H38M50 35H55" />
            <svg
              x="21"
              y="49"
              width="93"
              height="91"
              :viewBox="'0 0 ' + configuration.columns * 50 + ' ' + configuration.rows * 24"
              preserveAspectRatio="none"
            >
              <g
                v-for="n in configuration.rows * configuration.columns"
                :key="n"
                :transform="
                  'translate(' +
                  ((n - 1) % configuration.columns) * 50 +
                  ' ' +
                  Math.floor((n - 1) / configuration.columns) * 24 +
                  ')'
                "
              >
                <rect
                  x="1"
                  y="1"
                  width="48"
                  height="22"
                  rx="2"
                  vector-effect="non-scaling-stroke"
                />
                <path d="M17 6H33" stroke="var(--pri)" vector-effect="non-scaling-stroke" />
              </g>
            </svg>
          </svg>
        </div>
        <div class="model-stats">
          <span>{{ configuration.boxLabel || '盒款待確認' }}</span>
          <b>{{ configuration.columns }} 抽 × {{ configuration.rows }} 層</b>
          <span>共 {{ configuration.columns * configuration.rows }} 抽</span>
          <span v-if="configuration.dimensions">
            寬 × 高 × 深　{{ configuration.dimensions.width }} ×
            {{ configuration.dimensions.height }} × {{ configuration.dimensions.depth }} cm
          </span>
          <small v-else class="plan-help">開啟配置後可選盒款與尺寸</small>
        </div>
      </div>
      <ClientOnly>
        <dialog
          ref="mobileCabinetDialog"
          id="mobile-cabinet-dialog"
          class="mobile-cabinet-dialog"
          aria-labelledby="mobile-cabinet-title"
          @cancel.prevent="mobileCabinetModal.close()"
        >
          <header>
            <h2 id="mobile-cabinet-title">3D 客製模擬系統</h2>
            <button
              type="button"
              aria-label="關閉模擬視窗"
              @pointerdown="startMobileClose"
              @pointerup="finishMobileClose"
              @pointercancel="mobileClosePointer = null"
              @click="closeMobileCabinet"
            >
              ×
            </button>
          </header>
          <div ref="mobileCabinetContent" class="mobile-cabinet-content" />
        </dialog>
        <Teleport v-if="mobileCabinetContent" :to="mobileCabinetContent" :disabled="!mobileCabinet">
          <CabinetConfigurator3D
            v-model="selectedTemplateId"
            :active="!mobileCabinet || mobileCabinetModal.isOpen.value"
            @change="updateConfiguration"
          />
        </Teleport>
        <template #fallback>
          <p class="cabinet-note">正在準備配置預覽；也可以直接填寫下方訂製需求。</p>
        </template>
      </ClientOnly>
    </section>

    <HomeReveal
      as="section"
      :lift="false"
      id="cabinet-systems"
      class="cabinet-systems"
      aria-labelledby="cabinet-systems-title"
    >
      <div class="cabinet-section-head">
        <span>02 / DEFINE THE SYSTEM</span>
        <h2 id="cabinet-systems-title">木製爬櫃標準配置</h2>
      </div>
      <div class="standard-grid">
        <article>
          <svg class="guide-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M4 4h24v24H4zM4 12h24M4 20h24M13 8h6m-6 8h6m-6 8h6" />
          </svg>
          <span>01</span>
          <h3>貼皮木製櫃體</h3>
          <p>爬櫃統一採木製貼皮櫃體，層板與櫃壁厚 2 公分，依盒體安排抽數與整體尺寸。</p>
        </article>
        <article>
          <svg class="guide-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M3 5h26v22H3zM7 9h18v9H7zM10 14l3-2 4 3 4-3M8 22h3m8 0h5" />
          </svg>
          <span>02</span>
          <h3>內嵌式溫控</h3>
          <p>標準配置包含內嵌式溫控；需增加控制分區時，再確認額外溫控數量。</p>
        </article>
        <article>
          <svg class="guide-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M3 22h26v5H3zM9 18C3 12 14 11 9 5m7 13c-6-6 5-7 0-13m7 13c-6-6 5-7 0-13" />
          </svg>
          <span>03</span>
          <h3>美國加熱墊</h3>
          <p>標準配置包含美國加熱墊；配置位置與溫控方式依實際製作規格確認。</p>
        </article>
        <article>
          <svg class="guide-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M4 3h8v25H4zM12 14l7-10 7 5-14 17M20 16h8v12H8M8 23v1M4 10h8M4 17h8" />
          </svg>
          <span>04</span>
          <h3>貼皮樣本確認</h3>
          <p>可先選擇外觀方向，正式花色、材質與色號需依實際樣本確認。</p>
        </article>
      </div>
    </HomeReveal>
    <section class="cabinet-price-reference" aria-labelledby="cabinet-price-title">
      <div>
        <span class="eyebrow">OPTIONS</span>
        <h3 id="cabinet-price-title">加購配件參考</h3>
        <p>以下僅為規劃階段參考，非正式售價，目前尚未開始販售；實際規格與價格以未來公告為準。</p>
      </div>
      <dl>
        <div v-for="item in accessoryPrices" :key="item[0]">
          <dt>{{ item[0] }}</dt>
          <dd>{{ item[1] }}</dd>
        </div>
      </dl>
    </section>
    <HomeReveal
      as="section"
      :lift="false"
      id="cabinet-process"
      class="planning"
      aria-labelledby="cabinet-process-title"
    >
      <div class="cabinet-section-head">
        <span>03 / HOW WE PLAN</span>
        <h2 id="cabinet-process-title">預計規劃流程</h2>
      </div>
      <ol>
        <li>
          <b>01 選盒款</b>
          <span>選擇塑膠盒或壓克力盒，確認型號與盒體外尺寸。</span>
        </li>
        <li>
          <b>02 安排櫃體</b>
          <span>確認每層抽數、層數及櫃體寬、深、高，保留抽取與搬運空間。</span>
        </li>
        <li>
          <b>03 確認標配與貼皮</b>
          <span>確認貼皮木櫃、內嵌式溫控、美國加熱墊及貼皮樣本。</span>
        </li>
        <li>
          <b>04 選配與報價</b>
          <span>未來開放販售後，確認設備、數量、製作圖與報價，再安排製作及交付。</span>
        </li>
      </ol>
      <p class="cabinet-note">
        3D
        模擬系統與案例內容將以正式標準尺寸、模組與設備規格為資料依據；示意畫面不取代正式製作圖與報價。
      </p>
    </HomeReveal>
    <HomeReveal
      as="section"
      :lift="false"
      id="cabinet-inquiry"
      class="cabinet-inquiry"
      aria-labelledby="cabinet-inquiry-title"
      tabindex="-1"
    >
      <div class="cabinet-section-head">
        <span>04 / YOUR PROJECT</span>
        <h2 id="cabinet-inquiry-title">整理訂製需求</h2>
      </div>
      <p>填寫你已經確定的需求，複製摘要後透過 Gencko LINE 討論；不確定的項目可以留白。</p>
      <div class="cabinet-inquiry-grid">
        <div class="cabinet-fields">
          <label>
            物種與數量
            <input v-model="needs.species" maxlength="120" placeholder="例如：豹紋守宮，共 12 隻" />
          </label>
          <label>
            可用空間（cm）
            <input
              v-model="needs.space"
              maxlength="120"
              placeholder="寬 × 深 × 高；尚未丈量可留白"
            />
          </label>
          <label>
            預算範圍
            <input
              v-model="needs.budget"
              maxlength="80"
              placeholder="例如：希望先了解不同配置的報價"
            />
          </label>
          <label>
            貼皮偏好
            <input
              v-model="needs.finish"
              maxlength="120"
              placeholder="花色方向或已確認的樣本色號"
            />
          </label>
          <label>
            其他需求
            <textarea
              v-model="needs.note"
              maxlength="1000"
              rows="3"
              placeholder="盒款、層數、材質偏好、交付地區或維護需求"
            />
          </label>
        </div>
        <div class="cabinet-inquiry-summary">
          <label for="cabinet-summary">需求摘要</label>
          <span class="eyebrow">　/　{{ configuration.rows * configuration.columns }} 抽</span>
          <textarea
            id="cabinet-summary"
            ref="summaryField"
            :value="inquiry"
            readonly
            rows="11"
            aria-describedby="cabinet-inquiry-status"
          />
          <div class="cabinet-hero__actions">
            <button
              type="button"
              class="cabinet-button cabinet-button--primary btn-app btn-app--primary"
              @click="copyInquiry"
            >
              複製需求摘要
            </button>
            <a
              :href="SOCIAL_LINKS.line"
              class="cabinet-button btn-app btn-app--secondary"
              target="_blank"
              rel="noopener noreferrer"
            >
              開啟 Gencko LINE ↗
            </a>
          </div>
          <p id="cabinet-inquiry-status" role="status">
            {{ copyStatus || '填寫內容不會自動送出；由你貼上需求後開始討論。' }}
          </p>
        </div>
      </div>
    </HomeReveal>
    <div class="updates">
      <aside class="cabinet-note">
        <strong id="cabinet-cases-title">實際案例</strong>
        <br />
        目前尚未刊登實作案例。
      </aside>
      <aside class="cabinet-note">
        <strong>爬缸規劃｜後續開放</strong>
        <br />
        爬缸的材質、通風與灑水規格另行整理，目前模擬器與標配僅適用於木製爬櫃。
      </aside>
    </div>
  </div>
</template>

<style scoped>
.cabinet-page {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: var(--site-card-pad);
  padding-block: var(--site-page-top-space) var(--site-section-space);
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
  --gap: var(--site-grid-gap);
}
.cabinet-page :deep(:is(a, button, input, textarea, select)) {
  scroll-margin-block: 76px calc(var(--mobile-nav-height, 0px) + 10px);
}
.mobile-cabinet-dialog :deep(.is-configuring .workspace-options) {
  scroll-padding-bottom: calc(100px + env(safe-area-inset-bottom));
}
#main-content .cabinet-page > section {
  margin-block: var(--site-section-space) 0 !important;
  padding-block: 0 !important;
}
#main-content .cabinet-page > .cabinet-price-reference {
  padding-block: var(--pad) !important;
}
.cabinet-section-head {
  display: flex;
  flex-direction: column;
  justify-content: center;
}
#main-content .cabinet-page .cabinet-section-head h2 {
  margin-block: 2px 6px !important;
}
.cabinet-page .eyebrow,
.cabinet-section-head > span {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
#main-content .cabinet-page .cabinet-hero,
.cabinet-availability,
.cabinet-hero__actions,
.model-stats,
.cabinet-price-reference dl > div {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 18px;
}
#main-content .cabinet-page .cabinet-hero {
  justify-content: space-between;
  padding: 0;
  border: 0;
  background: none;
}
.cabinet-availability {
  gap: 0 12px;
  color: var(--txt-muted);
  font-size: 15px;
}
.cabinet-availability strong,
.model-stats b,
.guide-mark,
.cabinet-price-reference dd,
.planning b {
  color: var(--pri);
}
.cabinet-hero__actions {
  gap: 10px;
}
.cabinet-hero__actions > * {
  min-height: 44px;
}
#cabinet-configurator,
#cabinet-inquiry {
  scroll-margin-top: 90px;
}
.cabinet-section-head h2,
.cabinet-price-reference h3 {
  margin: 4px 0 14px;
}
.cabinet-price-reference h3 {
  font: 700 clamp(22px, 2vw, 32px)/1.35 var(--font-heading-zh);
}
.cabinet-3d-slot {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 2px 12px;
}
.cabinet-3d-slot > :not(.model-head, .plan-preview) {
  grid-column: 1/-1;
  min-width: 0;
}
.model-stats {
  justify-content: end;
  font-size: 15px;
  gap: 6px 16px;
  color: var(--txt-muted);
}
.model-stats b {
  font-size: 18px;
}
.drawing,
.plan-help {
  display: none;
}
@media (max-width: 767px), (pointer: coarse), (hover: none) {
  .drawing,
  .plan-help {
    display: block;
  }
  .plan-preview {
    display: grid;
    grid-template-columns: minmax(82px, 32%) minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    padding: var(--pad);
    background: var(--soft);
    border-radius: 20px;
    grid-column: 1/-1;
  }
  .plan-preview .model-stats {
    display: grid;
    justify-content: start;
    gap: 2px;
    line-height: 1.5;
  }
}
.drawing > svg {
  display: block;
  width: 100%;
  max-height: 180px;
}
.cabinet-page :deep(.cabinet-workspace:not(.is-expanded)) {
  border-radius: 22px;
  overflow: hidden;
  border: 1px solid var(--bd);
}
.cabinet-page :deep(:is(.workspace-toolbar, .workspace-footer)) {
  background: var(--soft);
  border-color: var(--bd);
  color: var(--txt);
}
.cabinet-page :deep(.workspace-toolbar span) {
  color: var(--pri);
}
.cabinet-page
  :deep(:is(.workspace-options, .workspace-light-control, .workspace-size, .workspace-box-size)) {
  border-radius: 16px;
}
.cabinet-page :deep(.workspace-toolbar button) {
  border-radius: 24px;
}
.cabinet-page :deep(.cabinet-workspace) {
  background: var(--bg-dark);
  color: var(--txt);
}
.cabinet-page :deep(.cabinet-workspace .workspace-stage) {
  background: color-mix(in srgb, var(--bg-dark) 91%, var(--txt));
}
.cabinet-page
  :deep(
    .cabinet-workspace
      :is(
        .workspace-options,
        .workspace-light-control,
        .workspace-size,
        .workspace-box-size,
        .mobile-confirm,
        .workspace-footer,
        .mobile-dimensions
      )
  ) {
  background: var(--card-bg-solid);
  color: var(--txt);
  border-color: var(--bd);
}
.cabinet-page
  :deep(
    .cabinet-workspace
      :is(
        .field-note,
        .workspace-size span,
        .workspace-box-size span,
        .workspace-box-size small,
        .workspace-size small
      )
  ) {
  color: var(--txt-muted);
}
.cabinet-page :deep(.cabinet-workspace :is(legend, .light-control-heading > span)) {
  color: var(--pri);
}
.cabinet-page
  :deep(
    .cabinet-workspace
      :is(.toolbar-actions, .workspace-options, .workspace-view-stack)
      :is(input[type='number'], select, button:not(.sheet-handle))
  ) {
  background-color: var(--soft);
  color: var(--txt);
  border-color: var(--bd);
  border-radius: 12px;
}
.cabinet-page
  :deep(
    .cabinet-workspace
      :is(.workspace-options, .workspace-view-stack)
      button:is(.active, [aria-pressed='true'], [aria-checked='true'])
  ) {
  border-color: var(--pri);
  color: var(--pri);
  background-color: var(--tint);
}
.cabinet-page :deep(.cabinet-workspace input) {
  accent-color: var(--pri);
}
.standard-grid,
.planning ol,
.cabinet-price-reference,
.cabinet-price-reference dl,
.cabinet-inquiry-grid,
.cabinet-fields,
.updates {
  display: grid;
  gap: var(--gap);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.standard-grid,
.planning ol {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.standard-grid article,
.cabinet-inquiry-summary,
.cabinet-fields,
.cabinet-price-reference {
  background: var(--soft);
  border-radius: 20px;
  padding: var(--pad);
}
.guide-mark {
  width: 36px;
  height: 36px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.standard-grid article > span {
  float: right;
  color: var(--txt-muted);
  font-variant-numeric: tabular-nums;
}
.standard-grid h3 {
  margin: 6px 0 3px;
  font-size: 20px;
}
.standard-grid p,
.cabinet-price-reference p,
.planning li span,
.cabinet-note,
.cabinet-inquiry > p,
#cabinet-inquiry-status {
  color: var(--txt-muted);
  font-size: 15px;
  margin: 0;
}
.cabinet-price-reference {
  grid-template-columns: 1fr 2.3fr;
  gap: var(--site-grid-gap);
  margin-top: var(--gap);
  align-items: center;
}
.cabinet-price-reference dl {
  margin: 0;
  gap: 0 30px;
}
.cabinet-price-reference dl > div {
  justify-content: space-between;
  gap: 4px;
  border-bottom: 1px solid var(--bd);
  padding: 6px 0;
}
.cabinet-price-reference dd {
  margin: 0;
  font-weight: 650;
}
.planning,
.cabinet-inquiry,
.updates {
  margin-top: var(--site-section-space);
}
.planning ol {
  list-style: none;
  padding: 0;
  margin: 6px 0 10px;
}
.planning li {
  padding: 9px 0 0;
  border-top: 2px solid var(--bd);
  position: relative;
}
.planning li::before {
  content: '';
  position: absolute;
  top: -5px;
  width: 9px;
  height: 9px;
  border-radius: 100%;
  background: var(--pri);
}
.planning b {
  display: block;
  margin-bottom: 6px;
  font-size: 18px;
}
.cabinet-inquiry-grid {
  margin-top: var(--site-stack-gap);
}
.cabinet-fields {
  align-content: start;
  gap: 12px;
}
.cabinet-fields label:last-child {
  grid-column: 1/-1;
}
.cabinet-inquiry-grid label {
  font-weight: 650;
  min-width: 0;
}
.cabinet-inquiry-grid :is(input, textarea) {
  display: block;
  width: 100%;
  min-width: 0;
  border: 1px solid var(--bd);
  padding: 12px 14px;
  border-radius: 12px;
  color: var(--txt);
  font: 400 16px/1.6 var(--font-body-zh);
  margin-top: 6px;
  background: var(--bg-dark);
  resize: vertical;
}
.cabinet-fields textarea {
  min-height: 110px;
}
.cabinet-inquiry-summary textarea {
  height: 242px;
  margin-bottom: 14px;
}
#cabinet-inquiry-status {
  margin-top: 10px;
}
.updates {
  border-top: 1px solid var(--bd);
  padding-top: var(--site-section-space);
}
.updates strong {
  color: var(--txt);
  font-size: 17px;
}
@media (max-width: 1050px) {
  .standard-grid,
  .planning ol {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cabinet-price-reference,
  .cabinet-inquiry-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 767px) {
  .cabinet-page :deep(:is(a, button, input, textarea, select)) {
    scroll-margin-top: 8px;
  }
  .cabinet-3d-slot,
  .cabinet-fields,
  .updates,
  .cabinet-price-reference dl {
    grid-template-columns: 1fr;
  }
  .cabinet-hero__actions {
    width: 100%;
  }
  .cabinet-hero__actions > * {
    flex: auto;
  }
  .standard-grid article {
    padding: var(--pad);
  }
  .planning ol {
    gap: 10px;
  }
  .cabinet-price-reference h3 {
    margin-block: 0 4px;
  }
  .cabinet-inquiry-grid :is(input, textarea) {
    padding: 10px;
    margin-top: 3px;
  }
  .standard-grid h3,
  .planning b {
    font-size: 16px;
  }
  .standard-grid p,
  .planning li span {
    font-size: 14px;
  }
  .standard-grid article > span {
    display: none;
  }
  .guide-mark {
    width: 28px;
    height: 28px;
  }
  .cabinet-fields textarea {
    min-height: 100px;
  }
  .cabinet-inquiry-summary textarea {
    height: 310px;
  }
  .cabinet-inquiry-summary .cabinet-hero__actions {
    display: grid;
    grid-template-columns: 1fr;
  }
  #cabinet-inquiry {
    scroll-margin-top: 10px;
  }
}
@media (max-width: 540px) {
  .standard-grid,
  .planning ol {
    grid-template-columns: 1fr;
  }
  .standard-grid article {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 10px;
  }
  .standard-grid .guide-mark {
    grid-row: span 2;
  }
  .standard-grid h3 {
    margin: 0;
  }
  .planning li {
    padding: 0 0 0 14px;
    border-top: 0;
    border-left: 2px solid var(--bd);
  }
  .planning li::before {
    top: 8px;
    left: -5px;
  }
  .planning b {
    margin: 0;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .guide-mark {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .standard-grid article:hover .guide-mark {
    transform: translateY(-3px) scale(1.09);
  }
}
.mobile-cabinet-dialog {
  position: fixed;
  inset: 0;
  margin: 0;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  padding: 0;
  border: 0;
  background: var(--bg-dark);
  color: var(--txt);
  overflow: hidden;
}
.mobile-cabinet-dialog[open] {
  display: flex;
  flex-direction: column;
}
.mobile-cabinet-dialog::backdrop {
  background: var(--bg-dark);
}
.mobile-cabinet-dialog > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  padding: calc(6px + env(safe-area-inset-top)) 10px 6px;
  border-bottom: 1px solid var(--bd);
}
.mobile-cabinet-dialog h2 {
  margin: 0;
  font-size: 18px;
  line-height: 1.3;
}
.mobile-cabinet-dialog > header button {
  touch-action: manipulation;
  min-width: 44px;
  min-height: 44px;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 26px;
}
.mobile-cabinet-content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.mobile-cabinet-content :deep(.cabinet-workspace) {
  height: 100%;
  min-height: 0;
  border: 0;
  padding-bottom: env(safe-area-inset-bottom);
}
</style>

<style scoped>
/* 閱讀與服務操作的回饋，保留原有資料及判斷規則。 */

.cabinet-fields label {
  transition: color var(--motion-duration-ui) var(--motion-ease-out);
}
.cabinet-fields label:focus-within {
  color: var(--pri);
}
.cabinet-fields :is(input, textarea):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
.cabinet-inquiry-summary textarea:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .cabinet-fields label {
    transition: none;
  }
}
</style>
