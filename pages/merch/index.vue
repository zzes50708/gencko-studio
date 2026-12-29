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

import {
  accessoryPrices,
  axes,
  checkSpace,
  defaultConfiguration,
  dimensions,
  estimate,
  initialPlan,
  draftKey,
  money,
  preset,
  toInput,
  type Space
} from '~/utils/cabinet/planning'
import { cabinetShareLink, readCabinetShare } from '~/utils/cabinet/share'
import { cabinetTextExport } from '~/utils/cabinet/export'
import {
  CABINET_FINISH,
  SPECIAL_FINISH_NOTE,
  calculateCabinet,
  type CabinetConfiguration,
  type CabinetInput
} from '~/utils/cabinet/config'
import { onMounted, nextTick } from 'vue'

const selectedTemplateId = ref('a4')
const mobileCabinet = useMediaQuery('(max-width: 767px), (pointer: coarse), (hover: none)')
const studio = useRoute().query.studio === '1'
let previousOverflow = ''
const studioDialog = ref<HTMLDialogElement | null>(null)
const launchBlocked = ref(false)
let editor: Window | null = null
let returnTimer: ReturnType<typeof setTimeout> | undefined
function receiveConfirmation(event: MessageEvent) {
  if (
    event.origin !== location.origin ||
    !window.opener ||
    event.source !== window.opener ||
    event.data?.type !== 'cabinet-received' ||
    !returnTimer
  )
    return
  window.close()
}
// 配置面板與頁面各自捲動，鍵盤切換時需避開固定導覽和生成列。
function revealControl(event: FocusEvent) {
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
  if (target.matches('button, a, input, textarea, select')) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}

const studioHref = computed(() => {
  const target = new URL(cabinetShareLink(toInput(configuration.value), location.origin))
  target.searchParams.set('studio', '1')
  return target.href
})
function openMobileCabinet() {
  if (editor && !editor.closed) {
    try {
      if (
        editor.location.pathname === '/merch' &&
        new URLSearchParams(editor.location.search).get('studio') === '1' &&
        editor.location.hash === new URL(studioHref.value).hash
      ) {
        editor.focus()
        return
      }
    } catch {
      /* 已移至其他網站時另開配置頁。 */
    }
  }
  editor = window.open(studioHref.value, '_blank')
  launchBlocked.value = !editor
}
// 只接受本頁開啟的同源工作區，傳遞白名單配置，不傳需求表內容。
function receivePlan(event: MessageEvent) {
  if (event.origin !== location.origin || !event.source || event.data?.type !== 'cabinet-plan')
    return
  // 原分頁重整後 Window 參照會消失，僅重新配對由本頁開啟的同源模擬器。
  const source = event.source as Window
  if (!editor) {
    try {
      if (
        source.opener !== window ||
        source.location.pathname !== '/merch' ||
        new URLSearchParams(source.location.search).get('studio') !== '1'
      )
        return
      editor = source
    } catch {
      return
    }
  }
  if (editor !== source) return
  const input = typeof event.data.hash === 'string' && readCabinetShare(event.data.hash)
  if (!input) return
  configuration.value = calculateCabinet(input).configuration
  restore.value = { input }
  // 分享網址優先於分頁草稿，兩者必須對應同一次回傳，且不帶入需求欄位。
  const hash = new URL(cabinetShareLink(input, location.origin)).hash
  if (location.hash !== hash)
    history.replaceState(history.state, '', location.pathname + location.search + hash)
  try {
    sessionStorage.setItem(draftKey, JSON.stringify(input))
  } catch {
    /* 仍保留在畫面 */
  }
  if (event.data.finish) {
    source.postMessage({ type: 'cabinet-received' }, location.origin)
    void finishPlan()
  }
}
function syncEditor(finish = false) {
  const target = new URL(cabinetShareLink(toInput(configuration.value), location.origin))
  if (window.opener && !window.opener.closed) {
    window.opener.postMessage({ type: 'cabinet-plan', hash: target.hash, finish }, location.origin)
  }
  if (finish) {
    clearTimeout(returnTimer)
    // 從書籤直接開啟、原分頁已關閉或瀏覽器禁止自動關閉時仍能帶回配置。
    target.searchParams.set('inquiry', '1')
    if (window.opener && !window.opener.closed)
      returnTimer = setTimeout(() => location.replace(target.href), 1500)
    else location.replace(target.href)
  } else if (location.hash !== target.hash) {
    history.replaceState(history.state, '', location.pathname + location.search + target.hash)
  }
}
const configuration = ref(defaultConfiguration())
const previewFinish = CABINET_FINISH.color
const needs = ref({
  species: '',
  quantity: '' as string | number,
  budget: '',
  note: '',
  finish: ''
})
const space = ref<Space>({ width: '', height: '', depth: '' })
const fit = computed(() => checkSpace(configuration.value, space.value))
const capacity = computed(() => configuration.value.rows * configuration.value.columns)
const countNotice = computed(() => {
  const n = Number(needs.value.quantity)
  if (needs.value.quantity === '') return ''
  if (!Number.isSafeInteger(n) || n < 1) return '數量請填正整數'
  return n > capacity.value ? '若每隻使用一抽，尚缺 ' + (n - capacity.value) + ' 抽。' : ''
})
const price = computed(() => estimate(configuration.value))
const restore = ref<{ input: CabinetInput } | null>(null)
const saved = ref<CabinetConfiguration[]>([])
const inquiryPanel = ref<HTMLElement | null>(null)
const examples = (['a6', 'a4', 'a3', 'acrylic-m'] as const).map(
  (id) => calculateCabinet(preset(id)).configuration
)
const savedNote = ref('')
function removeComparison(index: number) {
  saved.value.splice(index, 1)
  savedNote.value = ''
}
function compare() {
  const cfg = configuration.value
  if (saved.value.some((c) => JSON.stringify(c) === JSON.stringify(cfg))) {
    savedNote.value = '這組配置已在比較中'
    return
  }
  if (saved.value.length >= 3) {
    savedNote.value = '最多比較三組，請先移除其中一組。'
    return
  }
  saved.value.push(cfg)
  savedNote.value = '已加入比較'
}
function usePlan(c: CabinetConfiguration) {
  restore.value = { input: toInput(c) }
  configuration.value = c
  if (mobileCabinet.value) openMobileCabinet()
  else document.getElementById('cabinet-configurator')?.scrollIntoView({ block: 'start' })
}
onMounted(() => {
  const plan = initialPlan(location.hash)
  if (mobileCabinet.value || studio) {
    configuration.value = calculateCabinet(plan.input).configuration
    restore.value = { input: plan.input }
  }
  if (studio) {
    window.addEventListener('message', receiveConfirmation)
    studioDialog.value?.showModal()
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    window.addEventListener('message', receivePlan)
    if (new URLSearchParams(location.search).has('inquiry')) void finishPlan()
  }
})
onBeforeUnmount(() => {
  clearTimeout(returnTimer)
  window.removeEventListener('message', receiveConfirmation)
  window.removeEventListener('message', receivePlan)
  if (studio) document.body.style.overflow = previousOverflow
})
async function finishPlan() {
  if (studio) return syncEditor(true)
  await nextTick()
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      inquiryPanel.value?.focus({ preventScroll: true })
      inquiryPanel.value?.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
  )
}
const copyStatus = ref('')
let copyRequest = 0
const summaryField = ref<HTMLTextAreaElement | null>(null)
function updateConfiguration(value: CabinetConfiguration) {
  configuration.value = value
  if (studio) syncEditor()
}
const inquiry = computed(() =>
  [
    '客製化爬蟲設備需求',
    MERCH_AVAILABILITY,
    ...cabinetTextExport(configuration.value).text.split('\n').slice(1, -2),
    '配置：每層 ' +
      configuration.value.columns +
      ' 抽 × ' +
      configuration.value.rows +
      ' 層，共 ' +
      capacity.value +
      ' 抽',
    '特殊貼皮需求：' + (needs.value.finish || '無') + '（以實際樣本確認）',
    '物種與數量：' +
      (needs.value.species || '待討論') +
      (needs.value.quantity ? '，' + needs.value.quantity + ' 隻' : ''),
    countNotice.value,
    '可用空間（寬×深×高 cm）：' + fit.value.map((i) => space.value[i.key] || '待確認').join(' × '),
    ...fit.value.filter((i) => i.warning).map((i) => '空間提醒：' + i.label + i.message),
    '預算範圍：' + (needs.value.budget || '待討論'),
    '其他需求：' + (needs.value.note || '無'),
    '以上僅為規劃討論，非正式訂單。'
  ]
    .filter(Boolean)
    .join('\n')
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
      content: `${MERCH_AVAILABILITY} Gencko 與 Honeycomb 蜂巢工作室協作的客製化爬蟲設備配置預覽，採用清水模紋理貼皮，可模擬盒款、層數與設備。`
    },
    { name: 'keywords', content: '客製化爬蟲設備, 訂製爬櫃, 爬蟲櫃, 爬缸, A4爬櫃, A6爬櫃' },
    { property: 'og:title', content: '客製化爬蟲設備｜規劃中・尚未販售' },
    {
      property: 'og:description',
      content: MERCH_AVAILABILITY
    },
    { property: 'og:type', content: 'website' },
    { property: 'og:image', content: 'https://www.genckobreeding.com/cabinet/merch-preview.png' },
    { property: 'og:image:alt', content: '木製爬櫃配置示例，A4 盒四層八抽' },
    { name: 'twitter:image', content: 'https://www.genckobreeding.com/cabinet/merch-preview.png' },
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
    <dialog
      v-if="studio"
      ref="studioDialog"
      class="mobile-cabinet-dialog"
      aria-label="3D 客製模擬系統"
      @cancel.prevent="finishPlan"
    >
      <CabinetConfigurator3D
        v-if="restore"
        v-model="selectedTemplateId"
        :restore="restore"
        @change="updateConfiguration"
        @finish="finishPlan"
      />
    </dialog>
    <template v-else>
      <header class="cabinet-hero">
        <div>
          <span class="eyebrow">GENCKO　/　HABITAT STUDIO</span>
          <h1 class="page-title">客製化爬蟲設備</h1>
          <p class="cabinet-note">
            Gencko × Honeycomb 蜂巢工作室　選擇盒款、排列與設備，預覽木製爬櫃。
          </p>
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
              type="button"
              class="btn-app btn-app--primary"
              aria-describedby="studio-hint"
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
          <div
            class="drawing"
            aria-hidden="true"
            :style="{ color: configuration.boxColor === 'smoke' ? '#524e4b' : 'var(--txt)' }"
          >
            <svg
              viewBox="0 0 170 162"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linejoin="round"
            >
              <defs>
                <linearGradient id="tray-glaze" x2="0" y2="1">
                  <stop stop-color="#ffffff" stop-opacity=".9" />
                  <stop offset=".18" stop-color="#9da3a6" stop-opacity=".8" />
                  <stop
                    offset=".83"
                    :stop-color="configuration.boxColor === 'smoke' ? '#414749' : '#dadbd9'"
                  />
                  <stop offset="1" stop-color="#818889" />
                </linearGradient>
              </defs>
              <g :fill="previewFinish" stroke="#777" stroke-width=".8">
                <path d="M16 26L51 8H154L119 26Z M119 26L154 8V124L119 145Z" />
                <path d="M119 26L154 8V124L119 145Z" fill="#191f25" opacity=".21" />
                <path d="M16 26H119V145H16ZM16 44H119" />
                <path d="M23 32H43V38H23Z" fill="#212123" />
                <path d="M26 35H35" stroke="#f46d32" stroke-width="2" />
                <path v-if="configuration.storageHeight" d="M16 122H119M58 129H76" />
                <path
                  v-if="configuration.wheelHeight"
                  stroke-width="7"
                  stroke="#38393b"
                  d="M23 145V154M112 145V154M146 129V138"
                />
              </g>
              <svg
                x="21"
                y="49"
                width="93"
                :height="configuration.storageHeight ? 70 : 91"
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
                    fill="url(#tray-glaze)"
                    stroke="#73787b"
                    stroke-width=".6"
                    vector-effect="non-scaling-stroke"
                  />
                  <path d="M6 6H44" stroke="#73787b" stroke-dasharray="1 1.5" />
                  <path
                    v-if="
                      configuration.ledEnabled &&
                      Math.floor((n - 1) / configuration.columns) < configuration.ledLayers &&
                      configuration.ledRowEnabled[Math.floor((n - 1) / configuration.columns)]
                    "
                    d="M5 17H45"
                    stroke="#fff5c8"
                    stroke-width="3"
                  />
                </g>
              </svg>
            </svg>
          </div>
          <div class="model-stats">
            <span>{{ configuration.boxLabel || '盒款待確認' }}</span>
            <b>{{ configuration.columns }} 抽 × {{ configuration.rows }} 層</b>
            <span>共 {{ configuration.columns * configuration.rows }} 抽</span>
            <span v-if="configuration.dimensions">
              寬 × 深 × 高　{{ dimensions(configuration) }}
            </span>
            <small v-else class="plan-help">開啟配置後可選盒款與尺寸</small>
          </div>
        </div>
        <ClientOnly>
          <div v-if="mobileCabinet" class="studio-launch">
            <p id="studio-hint" class="cabinet-note">在新分頁旋轉、縮放模型，完成後會帶回配置。</p>
            <button type="button" class="btn-app btn-app--secondary" @click="openMobileCabinet">
              開啟 3D 模擬器 ↗
            </button>
            <p v-if="launchBlocked" role="alert">
              瀏覽器已阻擋新分頁。可允許後再試，或
              <a :href="studioHref" class="btn-app btn-app--secondary">在此分頁開啟模擬器</a>
            </p>
          </div>
          <CabinetConfigurator3D
            v-else
            v-model="selectedTemplateId"
            @change="updateConfiguration"
            :restore="restore ?? undefined"
            @finish="finishPlan"
          />
          <template #fallback>
            <p class="cabinet-note">正在準備配置預覽；也可以直接填寫下方訂製需求。</p>
          </template>
        </ClientOnly>
      </section>

      <section class="plan-sheet" aria-label="我的配置摘要">
        <div>
          <span class="eyebrow">02 / YOUR CONFIGURATION</span>
          <h2>我的配置摘要</h2>
          <strong>
            {{ configuration.boxLabel }}　{{ configuration.rows }} 層 · {{ capacity }} 抽
          </strong>
          <p>寬 × 深 × 高　{{ dimensions(configuration) }}</p>
          <p>
            {{ configuration.finish }} ·
            {{ configuration.boxColor === 'smoke' ? '霧黑' : '透白' }}盒 ·
            {{ configuration.heatingMat === 'korea' ? '韓國' : '美國' }}加熱墊
          </p>
          <div class="cabinet-hero__actions">
            <button class="btn-app btn-app--secondary" @click="compare">
              加入比較 {{ saved.length }} / 3
            </button>
            <button class="btn-app btn-app--primary" @click="finishPlan">整理訂製需求</button>
          </div>
          <small role="status">{{ savedNote }}</small>
        </div>
        <div>
          <span class="eyebrow">配件試算 · 規劃參考</span>
          <p v-for="line in price.items" :key="line.label" class="cost-row">
            <span>{{ line.label }}　{{ money(line.rate) }} × {{ line.count }}</span>
            <b>{{ money(line.count * line.rate) }}</b>
          </p>
          <p v-if="!price.items.length">尚未選擇有參考單價的配件。</p>
          <p class="cost-row">
            <strong>已知配件小計</strong>
            <strong class="notice ui-number">{{ money(price.total) }}</strong>
          </p>
          <p class="cabinet-note">另行報價　{{ price.other }}。小計僅供參考，非完整售價。</p>
        </div>
        <div v-if="saved.length" class="compare-list">
          <article v-for="(c, index) of saved" :key="index">
            <strong>方案 {{ index + 1 }}　{{ c.boxLabel }} · {{ c.columns * c.rows }} 抽</strong>
            <p>{{ c.rows }} 層 × {{ c.columns }} 抽 · {{ dimensions(c) }}</p>
            <p>
              {{ c.finish }} · {{ c.boxColor === 'smoke' ? '霧黑' : '透白' }}盒 ·
              {{ c.heatingMat === 'korea' ? '韓國' : '美國' }}加熱墊
            </p>
            <p v-for="line of estimate(c).items" :key="line.label">
              {{ line.label }} × {{ line.count }}
            </p>
            <p>{{ estimate(c).summary }}</p>
            <button class="btn-app btn-app--secondary" @click="usePlan(c)">
              套用方案 {{ index + 1 }}
            </button>
            <button class="btn-app btn-app--text" @click="removeComparison(index)">移除</button>
          </article>
        </div>
      </section>
      <HomeReveal
        as="section"
        :lift="false"
        id="cabinet-systems"
        class="cabinet-systems"
        aria-labelledby="cabinet-systems-title"
      >
        <div class="cabinet-section-head">
          <span>03 / DEFINE THE SYSTEM</span>
          <h2 id="cabinet-systems-title">木製爬櫃標準配置</h2>
        </div>
        <div class="standard-grid">
          <article>
            <svg class="guide-mark" viewBox="0 0 32 32" aria-hidden="true">
              <path d="M4 4h24v24H4zM4 12h24M4 20h24M13 8h6m-6 8h6m-6 8h6" />
            </svg>
            <span>01</span>
            <h3>貼皮木製櫃體</h3>
            <p>層板與櫃壁厚 2 公分。每層飼養區上半部有背板，下半部留空。</p>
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
            <p>標配{{ CABINET_FINISH.name }}，實際色號以樣本為準。{{ SPECIAL_FINISH_NOTE }}。</p>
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
      <section class="example-plans" aria-labelledby="cabinet-cases-title">
        <h2 id="cabinet-cases-title">配置範例</h2>
        <p class="cabinet-note">以下為可調整的模擬範本，實際製作案例尚未刊登。</p>
        <div class="cabinet-hero__actions">
          <button
            class="btn-app btn-app--secondary"
            v-for="c in examples"
            :key="c.boxVariant"
            @click="usePlan(c)"
          >
            {{ c.boxLabel }} · {{ c.rows * c.columns }} 抽　{{ dimensions(c) }}
          </button>
        </div>
      </section>
      <HomeReveal
        as="section"
        :lift="false"
        id="cabinet-process"
        class="planning"
        aria-labelledby="cabinet-process-title"
      >
        <div class="cabinet-section-head">
          <span>04 / HOW WE PLAN</span>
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
            <span>核對貼皮樣本、內嵌式溫控及選用的加熱墊。</span>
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
          <span>05 / YOUR PROJECT</span>
          <h2 id="cabinet-inquiry-title">整理訂製需求</h2>
        </div>
        <p>填寫你已經確定的需求，複製摘要後透過 Gencko LINE 討論；不確定的項目可以留白。</p>
        <div ref="inquiryPanel" tabindex="-1" class="cabinet-inquiry-grid">
          <div class="cabinet-fields">
            <label>
              飼養物種
              <input v-model="needs.species" maxlength="120" placeholder="例如：豹紋守宮" />
            </label>
            <label>
              數量（隻）
              <input
                type="number"
                min="1"
                step="1"
                v-model="needs.quantity"
                placeholder="例如 12"
              />
              <span role="status" class="notice">{{ countNotice }}</span>
            </label>
            <fieldset class="fit-check">
              <legend>可用空間（cm）</legend>
              <div class="fit-grid">
                <label v-for="i in fit" :key="i.key">
                  {{ axes[i.key] }}度
                  <input
                    v-model="space[i.key]"
                    type="number"
                    step="any"
                    min="0"
                    inputmode="decimal"
                    placeholder="待確認"
                    :aria-label="'可用' + i.label + '度'"
                  />
                  <small :class="{ notice: i.warning }">
                    櫃{{ i.label }} {{ configuration.dimensions[i.key] }} cm
                    <br />
                    {{ i.message }}
                  </small>
                </label>
              </div>
              <p class="cabinet-note">
                請另留搬運及抽取空間。飼養盒長
                {{ configuration.boxDimensions.length }} cm，示意拉出約
                {{ Number((configuration.boxDimensions.length * 0.9).toFixed(1)) }}
                cm，實際淨空需確認。
              </p>
            </fieldset>
            <label>
              預算範圍
              <input
                v-model="needs.budget"
                maxlength="80"
                placeholder="例如：希望先了解不同配置的報價"
              />
            </label>
            <label>
              特殊貼皮需求
              <input v-model="needs.finish" maxlength="120" :placeholder="SPECIAL_FINISH_NOTE" />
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
      <p class="cabinet-note">目前僅提供木製爬櫃規劃，爬缸服務後續開放。</p>
    </template>
  </div>
</template>

<style scoped>
.cabinet-page :deep(.cabinet-workspace .toolbar-actions select) {
  width: auto;
  max-width: 140px;
  flex: 0 1 auto;
}
.cabinet-page :deep(.cabinet-workspace .workspace-view select) {
  width: auto;
  max-width: 116px;
}
.cabinet-page :deep(.cabinet-workspace .toolbar-actions .btn-app--primary),
.cabinet-page :deep(.cabinet-workspace .mobile-confirm .btn-app--primary) {
  color: white;
  background: var(--pri);
  border-color: var(--pri);
}
.cabinet-page :deep(.cabinet-workspace .toolbar-actions button) {
  min-width: 44px;
}
.cabinet-page :deep(.cabinet-workspace .toolbar-actions) {
  align-items: center;
  justify-content: flex-end;
}
.cabinet-page :deep(.cabinet-workspace .workspace-view) {
  justify-content: flex-end;
  max-width: 100%;
}
@media (max-width: 767px), (pointer: coarse), (hover: none) {
  .cabinet-page :deep(.cabinet-workspace .toolbar-actions select) {
    flex: 1 1 auto;
    max-width: 140px;
  }
  .cabinet-page :deep(.cabinet-workspace .workspace-view) {
    justify-content: center;
  }
  .cabinet-page :deep(.cabinet-workspace .workspace-view select) {
    width: 84px;
  }
}

.plan-sheet,
.compare-list,
.fit-grid {
  display: grid;
  gap: var(--gap);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.plan-sheet > div:not(.compare-list),
.compare-list article {
  background: var(--soft);
  padding: var(--pad);
  border-radius: var(--radius, 18px);
  min-width: 0;
}
.compare-list,
.fit-check {
  grid-column: 1/-1;
  min-width: 0;
  border: 0;
  padding: 0;
  margin: 0;
}
.compare-list,
.fit-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.fit-grid label,
.fit-grid input {
  min-width: 0;
  width: 100%;
}
.cost-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--bd);
  padding-block: 6px;
}
.notice {
  color: var(--pri);
  font-weight: 700;
}
.cabinet-inquiry-grid {
  scroll-margin-top: 84px;
}
.plan-sheet .cabinet-hero__actions,
.example-plans .cabinet-hero__actions {
  display: flex;
  flex-wrap: wrap;
  margin-top: 12px;
  justify-content: flex-start;
}
@media (max-width: 767px) {
  .plan-sheet,
  .compare-list {
    grid-template-columns: 1fr;
  }
  .fit-grid {
    gap: 6px;
  }
  .fit-grid small {
    font-size: 13px;
  }
}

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
.cabinet-page :deep(:is(.workspace-options, .workspace-light-control)) {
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
  background: #1a1b1e;
}
.cabinet-page
  :deep(
    .cabinet-workspace
      :is(
        .workspace-options,
        .workspace-light-control,
        .mobile-confirm,
        .workspace-footer,
        .mobile-dimensions
      )
  ) {
  background: var(--card-bg-solid);
  color: var(--txt);
  border-color: var(--bd);
}
.cabinet-page :deep(.cabinet-workspace :is(.field-note, .workspace-metrics small)) {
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
.cabinet-fields > label:last-child {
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

.studio-launch {
  display: grid;
  gap: 8px;
}
.cabinet-page .mobile-cabinet-dialog :deep(.cabinet-workspace:not(.is-expanded)) {
  border-radius: 0;
  padding-top: env(safe-area-inset-top);
  padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
  height: 100%;
  min-height: 0;
  border: 0;
  padding-bottom: env(safe-area-inset-bottom);
}

/* 桌面將規格移入工具列，第一屏同時容納選項與整座櫃體。 */
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  #main-content .cabinet-page .cabinet-hero {
    align-items: center;
    gap: 6px 16px;
    flex-wrap: nowrap;
  }
  .cabinet-hero > div:first-child {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 20px;
  }
  .cabinet-hero .eyebrow,
  .cabinet-3d-slot > .plan-preview {
    display: none;
  }
  #main-content .cabinet-page .cabinet-hero .page-title {
    font-size: clamp(22px, 2.15vw, 32px) !important;
    margin: 0 !important;
  }
  .cabinet-hero .cabinet-note {
    order: 2;
    flex-basis: 100%;
    margin: 0;
  }
  .cabinet-hero__actions {
    flex: none;
    flex-wrap: nowrap;
  }
  #main-content .cabinet-page > .cabinet-3d-slot {
    display: block;
    margin-top: 10px !important;
  }
  .cabinet-3d-slot .model-head {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
@media (min-width: 768px) and (max-width: 1050px) and (hover: hover) and (pointer: fine) {
  .cabinet-hero .cabinet-note {
    display: none;
  }
  .cabinet-availability {
    flex-basis: 100%;
    font-size: 13px;
  }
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
