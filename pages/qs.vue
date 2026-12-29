<script setup>
import { basicReadingList } from '~/utils/basic-reading'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { useHead } from '#imports'
import { QUIZ_DATA, QUIZ_DIMENSIONS, QUIZ_READINESS_ACTIONS, QUIZ_TRACKS } from '~/utils/quiz'
import { readinessConclusion } from '~/utils/assessment-safety'
import { useMainStore } from '~/stores/useMainStore'

const store = useMainStore()

const qsUrl = 'https://www.genckobreeding.com/qs'
const qsImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'

const qsPublisher = {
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
}

// HowTo：如何完成飼養前評估
const qsHowToLd = {
  '@type': 'HowTo',
  '@id': `${qsUrl}#howto`,
  name: '如何完成 Gencko 守宮飼養前自我評估',
  description: '4 步驟完成 6 維度 18 題評估，看清自己是否準備好飼養守宮。',
  image: qsImg,
  step: [
    {
      '@type': 'HowToStep',
      position: 1,
      name: '進入評估',
      text: '開啟評估頁即可依序作答。本評估完全免費、不需註冊。'
    },
    {
      '@type': 'HowToStep',
      position: 2,
      name: '回答 18 題',
      text: '依序回答時間承諾、心理接受、環境設備、知識儲備、預算資源、飼養目標 6 大維度共 18 題。每題請依當下實際狀況誠實作答，不需想像理想狀態。'
    },
    {
      '@type': 'HowToStep',
      position: 3,
      name: '查看準備缺口與下一步',
      text: '先確認關鍵缺口與補強入口，或查看適合的下一步。再參考總分、各維度分數和逐題紀錄。'
    },
    {
      '@type': 'HowToStep',
      position: 4,
      name: '依推薦路線補課',
      text: '依「飼養目標」維度推薦的學習路線（觀賞型 / 繁殖型 / 收藏型 / 嘗鮮型）連到對應的品系圖鑑、基因計算機或飼養教學文章。'
    }
  ]
}

// BreadcrumbList
const qsBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/qs'], item: qsUrl }
  ]
}

// WebPage 包覆，mainEntity = Quiz，hasPart = [HowTo, FAQPage]
const qsWebPageLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': qsUrl,
  url: qsUrl,
  name: '守宮飼養前自我評估',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: qsImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['.page-title']
  },
  publisher: qsPublisher,
  about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
  mainEntity: {
    '@type': 'Quiz',
    '@id': `${qsUrl}#quiz`,
    name: 'Gencko 守宮飼養前自我評估',
    description:
      '6 維度（時間承諾、心理接受、環境設備、知識儲備、預算資源、飼養目標）共 18 題，含風險分析、雷達圖與推薦學習路線。',
    educationalLevel: 'Beginner',
    learningResourceType: 'Self-Assessment',
    inLanguage: 'zh-TW',
    publisher: qsPublisher,
    numberOfQuestions: QUIZ_DATA.questions.length
  },
  hasPart: [qsHowToLd]
}

useHead({
  title: '飼養前自我評估｜6 維度 18 題守宮準備度測驗',
  meta: [
    {
      name: 'description',
      content:
        '飼養守宮前的自我評估問卷：時間承諾、心理接受、環境設備、知識儲備、預算資源、飼養目標 6 大維度共 18 題，含風險分析、雷達圖與個人化推薦學習路線。免費、不需註冊、不上傳資料。'
    },
    {
      name: 'keywords',
      content: '守宮飼養評估, 豹紋守宮新手, 守宮準備度, 守宮自我評估, 守宮入門測驗, 飼養前評估'
    },
    // Open Graph
    { property: 'og:title', content: '飼養前自我評估｜6 維度 18 題守宮準備度測驗' },
    {
      property: 'og:description',
      content: '6 維度 18 題守宮飼養準備度評估，含風險分析、雷達圖與個人化推薦學習路線。'
    },
    { property: 'og:image', content: qsImg },
    { property: 'og:image:alt', content: '守宮飼養前自我評估 - Gencko Breeding Studio' },
    { property: 'og:url', content: qsUrl },
    { property: 'og:type', content: 'article' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '飼養前自我評估｜6 維度 18 題守宮準備度測驗' },
    {
      name: 'twitter:description',
      content: '6 維度 18 題守宮飼養準備度評估，含風險分析、雷達圖與個人化推薦學習路線。'
    },
    { name: 'twitter:image', content: qsImg }
  ],
  link: [{ rel: 'canonical', href: qsUrl }],
  script: [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(qsWebPageLd) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(qsBreadcrumbLd) }
  ]
})

// ============ State ============
const STORAGE_KEY = 'gencko_qs_progress_v3'
const questions = QUIZ_DATA.questions
const basicDirectory =
  basicReadingList(
    '飼養前請逐項確認',
    questions.map((q) => ({ label: q.text })),
    true
  ) + '<p>啟用 JavaScript 即可作答並查看評估結果。</p>'

const results = QUIZ_DATA.results
const totalQs = questions.length

const step = ref(0)
const answers = ref({})
const finished = ref(false)
const editingResult = ref(false)
const questionHeading = ref(null)
const resultHeading = ref(null)
const reviewHeading = ref(null)
const trackHeading = ref(null)
const questionCard = ref(null)
const quizToolbar = ref(null)
const jumpWithinReport = (heading) => {
  heading?.scrollIntoView({ block: 'start', behavior: 'instant' })
  heading?.focus({ preventScroll: true })
}
const focusCurrent = async () => {
  await nextTick()
  const target = finished.value ? resultHeading.value : questionHeading.value
  target?.focus({ preventScroll: true })
  // 短螢幕先讓題幹與選項一起進入可視區，避免置中後選項落在進度列下。
  const card = questionCard.value?.getBoundingClientRect()
  const dock = quizToolbar.value?.getBoundingClientRect()
  if (card && dock && (card.top < 0 || card.bottom > dock.top)) {
    questionCard.value.scrollIntoView({ behavior: 'instant', block: 'start' })
    return
  }
  const rect = target?.getBoundingClientRect()
  if (rect && (rect.top < 96 || rect.bottom > window.innerHeight - 80)) {
    target.scrollIntoView({ behavior: 'instant', block: 'center' })
  }
}
const selectedOptionId = ref(null)

// 隨機選項順序：對每題 shuffle 一次後固定（不會每次 re-render 重洗）
const shuffleArr = (arr) => {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const shuffledOptions = ref({})
const buildShuffledOptions = () => {
  const out = {}
  questions.forEach((q) => {
    out[q.id] = shuffleArr(q.options)
  })
  shuffledOptions.value = out
}

const progress = computed(() => (Object.keys(answers.value).length / totalQs) * 100)
const findQuestionIdx = (qId) => questions.findIndex((q) => q.id === qId)

const stages = Object.entries(QUIZ_DIMENSIONS).map(([key, dimension]) => ({
  key,
  label: dimension.label,
  items: questions.filter((q) => q.dim === key)
}))
const currentQ = computed(() => questions[step.value])
const currentOptions = computed(
  () => shuffledOptions.value[currentQ.value?.id] || currentQ.value?.options || []
)

// ============ 選項點擊 ============
const makeAnswer = (q, opt) => ({
  qId: q.id,
  score: opt.score,
  dim: q.dim,
  optionId: opt.id,
  label: opt.label,
  question: q.text,
  risk: opt.risk,
  note: opt.note,
  trackTag: opt.trackTag
})
const selectOption = (qId, opt) => {
  const q = currentQ.value
  if (finished.value || q?.id !== qId) return
  selectedOptionId.value = opt.id
  answers.value[qId] = makeAnswer(q, opt)
  if (editingResult.value || step.value === totalQs - 1) {
    finished.value = true
    editingResult.value = false
  } else {
    step.value++
    selectedOptionId.value = answers.value[currentQ.value.id]?.optionId || null
  }
  saveProgress()
  void focusCurrent()
}

const prevStep = () => {
  if (step.value === 0) return
  step.value--
  selectedOptionId.value = answers.value[currentQ.value.id]?.optionId || null
  saveProgress()
  focusCurrent()
}

const resetQuiz = () => {
  editingResult.value = false
  answers.value = {}
  step.value = 0
  finished.value = false
  selectedOptionId.value = null
  buildShuffledOptions()
  clearProgress()
  focusCurrent()
}

const jumpToQuestion = (idx) => {
  if (idx < 0) return
  editingResult.value = true
  finished.value = false
  step.value = idx
  selectedOptionId.value = answers.value[currentQ.value.id]?.optionId || null
  saveProgress()
  focusCurrent()
}

const returnToResult = () => {
  editingResult.value = false
  finished.value = true
  saveProgress()
  focusCurrent()
}

// ============ localStorage ============
const saveProgress = (position = step.value) => {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        step: position,
        answers: answers.value,
        finished: finished.value,
        editingResult: editingResult.value,
        shuffled: shuffledOptions.value, // 連同隨機順序一起存，避免復原後順序變了
        ts: Date.now()
      })
    )
  } catch (e) {}
}
const loadProgress = () => {
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const data = JSON.parse(raw)
    const age = Date.now() - data?.ts
    if (!Number.isFinite(data?.ts) || age < 0 || age > 7 * 24 * 3600 * 1000) {
      localStorage.removeItem(STORAGE_KEY)
      return
    }
    // 草稿只提供選項識別碼與順序，題目文字、分數與風險以目前題庫為準。
    const restored = {}
    for (const q of questions) {
      const options = new Map(q.options.map((opt) => [opt.id, opt]))
      const chosen = options.get(data.answers?.[q.id]?.optionId)
      if (chosen) restored[q.id] = makeAnswer(q, chosen)
      const order = data.shuffled?.[q.id]
      if (!Array.isArray(order) || order.length !== options.size) continue
      const ids = order.map((opt) => opt?.id)
      if (new Set(ids).size === options.size && ids.every((id) => options.has(id))) {
        shuffledOptions.value[q.id] = ids.map((id) => options.get(id))
      }
    }
    const missing = questions.findIndex((q) => !restored[q.id])
    const limit = missing < 0 ? totalQs - 1 : missing
    answers.value = restored
    step.value = Number.isInteger(data.step) && data.step >= 0 ? Math.min(data.step, limit) : limit
    finished.value = missing < 0 && data.finished === true
    editingResult.value = missing < 0 && !finished.value && data.editingResult === true
    selectedOptionId.value = restored[currentQ.value.id]?.optionId || null
  } catch (e) {}
}
const clearProgress = () => {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch (e) {}
}

// ============ 計算結果 ============
const dimensionScores = computed(() => {
  const acc = {}
  Object.keys(QUIZ_DIMENSIONS).forEach((d) => {
    if (d === 'goal') return
    acc[d] = { sum: 0, count: 0 }
  })
  Object.values(answers.value).forEach((a) => {
    if (a.dim === 'goal' || !acc[a.dim]) return
    acc[a.dim].sum += a.score
    acc[a.dim].count++
  })
  const out = {}
  Object.keys(acc).forEach((d) => {
    out[d] = acc[d].count ? +(acc[d].sum / acc[d].count).toFixed(1) : 0
  })
  return out
})
const totalScore = computed(() => {
  let weighted = 0,
    totalW = 0
  Object.keys(dimensionScores.value).forEach((d) => {
    const w = QUIZ_DIMENSIONS[d].weight
    weighted += dimensionScores.value[d] * w
    totalW += w
  })
  return totalW ? Math.round((weighted / totalW) * 10) : 0
})
const result = computed(() => {
  return readinessConclusion(totalScore.value, criticals.value.length, results)
})
const weakestDim = computed(() => {
  const entries = Object.entries(dimensionScores.value)
  if (!entries.length) return null
  entries.sort((a, b) => a[1] - b[1])
  return entries[0][0]
})
const recommendedTrack = computed(() => {
  const tally = {}
  Object.values(answers.value).forEach((a) => {
    if (a.dim !== 'goal' || !a.trackTag) return
    tally[a.trackTag] = (tally[a.trackTag] || 0) + 1
  })
  const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1])
  return sorted.length ? QUIZ_TRACKS[sorted[0][0]] : QUIZ_TRACKS.viewer
})
const warnings = computed(() => Object.values(answers.value).filter((a) => a.risk === 'warn'))
const criticals = computed(() => Object.values(answers.value).filter((a) => a.risk === 'critical'))
const nextAction = computed(() => {
  const firstWarningAction = QUIZ_READINESS_ACTIONS[warnings.value[0]?.qId]
  if (firstWarningAction) return firstWarningAction
  if (!['S', 'A'].includes(result.value.grade)) return QUIZ_READINESS_ACTIONS.t2
  return recommendedTrack.value.links[0]
})
const learningLinks = computed(() =>
  recommendedTrack.value.links.filter((link) => link.href !== nextAction.value?.href)
)

// ============ Chart.js 雷達圖 ============
const radarRef = ref(null)
let chartInstance = null

const ensureChart = async () => {
  if (typeof window === 'undefined') return
  await nextTick()
  if (!radarRef.value) return
  const {
    Chart,
    RadialLinearScale,
    PointElement,
    LineElement,
    Filler,
    Tooltip,
    Legend,
    RadarController
  } = await import('chart.js')
  if (!finished.value || !radarRef.value) return
  Chart.register(
    RadialLinearScale,
    PointElement,
    LineElement,
    Filler,
    Tooltip,
    Legend,
    RadarController
  )

  const labels = []
  const data = []
  Object.keys(QUIZ_DIMENSIONS).forEach((d) => {
    if (d === 'goal') return
    labels.push(QUIZ_DIMENSIONS[d].label)
    data.push(dimensionScores.value[d])
  })

  const rootStyles = getComputedStyle(document.documentElement)
  const pri = (rootStyles.getPropertyValue('--pri') || '#ff4500').trim()
  const txtColor = (rootStyles.getPropertyValue('--txt') || '#222').trim()

  const hexToRgba = (hex, a) => {
    const m = hex.replace('#', '')
    const bigint = parseInt(
      m.length === 3
        ? m
            .split('')
            .map((c) => c + c)
            .join('')
        : m,
      16
    )
    const r = (bigint >> 16) & 255
    const g = (bigint >> 8) & 255
    const b = bigint & 255
    return `rgba(${r},${g},${b},${a})`
  }

  if (chartInstance) chartInstance.destroy()
  chartInstance = new Chart(radarRef.value, {
    type: 'radar',
    data: {
      labels,
      datasets: [
        {
          label: '維度分數',
          data,
          backgroundColor: hexToRgba(pri, 0.25),
          borderColor: pri,
          borderWidth: 2,
          pointBackgroundColor: pri,
          pointBorderColor: '#fff',
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: pri,
          pointRadius: 5,
          pointHoverRadius: 7
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx) => ` ${ctx.parsed.r} / 10` } }
      },
      scales: {
        r: {
          angleLines: { color: hexToRgba(txtColor.startsWith('#') ? txtColor : '#888888', 0.15) },
          grid: { color: hexToRgba(txtColor.startsWith('#') ? txtColor : '#888888', 0.12) },
          pointLabels: { color: txtColor, font: { size: 13, weight: '600' } },
          ticks: { display: false, stepSize: 2 },
          suggestedMin: 0,
          suggestedMax: 10
        }
      }
    }
  })
}

watch(finished, async (v) => {
  if (v) {
    saveProgress()
    await ensureChart()
  } else if (chartInstance) {
    chartInstance.destroy()
    chartInstance = null
  }
})

// 主題切換 watch：只追蹤 day-mode 是否實際改變，避免其他 class 變動誤觸
let themeObserver = null
let lastDayMode = null
onMounted(() => {
  // 預先產生的 HTML 與首次渲染都使用題庫順序，掛載後才洗牌或恢復草稿。
  buildShuffledOptions()
  loadProgress()
  if (typeof MutationObserver !== 'undefined') {
    lastDayMode = document.documentElement.classList.contains('day-mode')
    themeObserver = new MutationObserver(() => {
      const now = document.documentElement.classList.contains('day-mode')
      if (now !== lastDayMode) {
        lastDayMode = now
        if (finished.value && chartInstance) ensureChart()
      }
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    })
  }
})

onBeforeUnmount(() => {
  if (chartInstance) chartInstance.destroy()
  if (themeObserver) themeObserver.disconnect()
})
</script>

<template>
  <div
    :class="[
      'qs-container',
      {
        'qs-container--quiz': !finished,
        'qs-container--nav-hidden': store.navHidden && !finished
      }
    ]"
    class="site-document-page readiness"
  >
    <!-- ============ 問卷階段 ============ -->
    <div v-if="!finished" class="qs-questionnaire">
      <div ref="quizToolbar" class="qs-quiz-toolbar">
        <div class="qs-quiz-head">
          <NuxtLink
            no-prefetch
            to="/start-here"
            class="qs-toolbar-back btn-app btn-app--ghost btn-app--sm"
          >
            ← 返回
          </NuxtLink>
        </div>
        <div class="qs-progress-area">
          <div class="qs-progress-labels">
            <span>已答 {{ Object.keys(answers).length }}/{{ totalQs }}</span>
            <span>{{ Math.round(progress) }}%</span>
          </div>
          <div
            class="qs-progress-track"
            role="progressbar"
            aria-label="評估作答進度"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(progress)"
          >
            <div class="qs-progress-fill" :style="{ transform: `scaleX(${progress / 100})` }"></div>
          </div>
        </div>
        <div class="actions">
          <button
            type="button"
            v-if="step > 0 && !editingResult"
            aria-label="返回上一題"
            @click="prevStep"
            class="qs-nav-btn btn-app btn-app--text"
          >
            <span>上一題</span>
          </button>
          <button
            v-if="editingResult"
            type="button"
            class="qs-nav-btn btn-app btn-app--text"
            @click="returnToResult"
          >
            返回結果
          </button>
        </div>
      </div>

      <header class="read-head">
        <div>
          <p class="rubric">GENCKO　/　READINESS</p>
          <h1 class="page-title">飼養前自我評估</h1>
        </div>
      </header>
      <noscript v-if="basicDirectory" v-html="basicDirectory" />
      <ClientOnly>
        <section ref="questionCard" class="qs-card" :aria-labelledby="`qs-question-${currentQ.id}`">
          <div class="prompt">
            <div class="qs-question-meta">
              <svg class="dial" viewBox="0 0 100 100" aria-hidden="true">
                <path
                  v-for="(q, i) in questions"
                  :key="q.id"
                  :transform="'rotate(' + (360 * i) / totalQs + ' 50 50)'"
                  d="M50 5V17"
                  stroke-width="5"
                  stroke-linecap="round"
                  :stroke="answers[q.id] || i === step ? 'var(--pri)' : 'var(--bd)'"
                />
                <circle cx="50" cy="50" r="23" fill="none" stroke="var(--pri)" stroke-width="2" />
                <path d="M50 32Q43 50 50 68Q57 50 50 32" fill="var(--pri)" />
              </svg>
              <span class="qs-step-count">
                {{ String(step + 1).padStart(2, '0') }} / {{ totalQs }}
              </span>
              <span class="qs-dim-tag">
                {{ QUIZ_DIMENSIONS[currentQ.dim].label }}
              </span>
            </div>
            <h2
              ref="questionHeading"
              tabindex="-1"
              :id="`qs-question-${currentQ.id}`"
              class="qs-question-text"
              aria-live="polite"
            >
              {{ currentQ.text }}
            </h2>
            <p class="hint">
              {{
                currentQ.dim === 'goal'
                  ? '飼養目標只用於推薦學習路線，不計入總分。'
                  : '請依照目前的實際情況，選擇最符合的一項。'
              }}
            </p>
          </div>
          <div
            class="qs-options-grid ui-refresh"
            :key="currentQ.id"
            role="group"
            :aria-label="currentQ.text"
          >
            <button
              v-for="(opt, optionIndex) in currentOptions"
              :key="opt.id"
              type="button"
              class="qs-option-btn ui-press ui-compact ui-choice"
              :class="{ 'is-selected': selectedOptionId === opt.id }"
              :aria-label="`${currentQ.text}：${opt.label}`"
              :aria-pressed="selectedOptionId === opt.id"
              @click="selectOption(currentQ.id, opt)"
            >
              <span class="qs-option-index">{{ String(optionIndex + 1).padStart(2, '0') }}</span>
              <span class="qs-option-label">{{ opt.label }}</span>
              <span class="qs-check-circle ui-tick" aria-hidden="true">
                <svg class="qs-check-mark" viewBox="0 0 16 16" width="14" height="14">
                  <path
                    d="M3 8.5l3.5 3.5L13 4.5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
            </button>
          </div>
        </section>
        <template #fallback>
          <div class="qs-carousel-fallback">載入中…</div>
        </template>
      </ClientOnly>
      <ol class="stages" aria-label="各項作答進度">
        <li
          v-for="stage in stages"
          :key="stage.key"
          :aria-current="stage.key === currentQ.dim ? 'step' : undefined"
        >
          <div>
            {{ stage.label }}
            <small>
              {{ stage.items.filter((q) => answers[q.id]).length }} / {{ stage.items.length }}
            </small>
          </div>
          <span><i v-for="q in stage.items" :key="q.id" :class="{ done: answers[q.id] }" /></span>
        </li>
      </ol>
      <div class="quiz-footer">
        <p class="save-info">
          共 {{ totalQs }} 題，前五項計分，飼養目標用於推薦學習路線。作答進度會在此瀏覽器保留 7 天。
        </p>
        <nav class="qs-tool-links" aria-label="評估後續工具">
          <NuxtLink no-prefetch to="/health" class="btn-app btn-app--secondary btn-app--sm">
            進行健康評估
          </NuxtLink>
          <NuxtLink no-prefetch to="/hospital" class="btn-app btn-app--text btn-app--sm">
            查找特寵醫院
          </NuxtLink>
        </nav>
      </div>
    </div>
    <!-- ============ 結果階段 ============ -->
    <div v-else class="qs-result-wrap" aria-live="polite">
      <p class="rubric">GENCKO　/　READINESS REPORT</p>
      <h1 ref="resultHeading" tabindex="-1" class="page-title">飼養前自我評估結果</h1>
      <section
        v-if="criticals.length"
        class="qs-section qs-risk-section"
        aria-labelledby="qs-blockers-title"
      >
        <h2 id="qs-blockers-title" class="qs-section-title">{{ result.title }}</h2>
        <p class="qs-risk-intro">{{ result.desc }}</p>
        <div
          v-for="(c, index) in criticals"
          :key="c.qId"
          class="qs-risk-card qs-risk-card-critical"
        >
          <h3 class="qs-risk-q">{{ c.question }}</h3>
          <div class="qs-risk-a">您的選擇：「{{ c.label }}」</div>
          <div class="qs-risk-note">{{ c.note }}</div>
          <div class="qs-result-actions">
            <NuxtLink
              v-if="QUIZ_READINESS_ACTIONS[c.qId]"
              no-prefetch
              :to="QUIZ_READINESS_ACTIONS[c.qId].href"
              class="btn-app"
              :class="index === 0 ? 'btn-app--primary' : 'btn-app--secondary'"
            >
              {{ QUIZ_READINESS_ACTIONS[c.qId].text }} →
            </NuxtLink>
            <button
              type="button"
              class="btn-app btn-app--text"
              @click="jumpToQuestion(findQuestionIdx(c.qId))"
            >
              修改這題
            </button>
          </div>
        </div>
      </section>

      <section v-else class="qs-section qs-next-section" aria-labelledby="qs-next-title">
        <h2 id="qs-next-title" class="qs-section-title">下一步</h2>
        <p class="qs-risk-intro">
          {{ warnings.length ? '建議先處理作答中發現的準備缺口。' : result.desc }}
        </p>
        <NuxtLink no-prefetch :to="nextAction.href" class="btn-app btn-app--primary">
          {{ nextAction.text }} →
        </NuxtLink>
      </section>

      <!-- 總分摘要 -->
      <nav class="report-jumps" aria-label="結果快速定位">
        <button
          type="button"
          class="btn-app btn-app--secondary btn-app--sm"
          @click="jumpWithinReport(reviewHeading)"
        >
          檢查與修改答案 ↓
        </button>
        <button
          v-if="!criticals.length"
          type="button"
          class="btn-app btn-app--text btn-app--sm"
          @click="jumpWithinReport(trackHeading)"
        >
          學習路線 ↓
        </button>
      </nav>
      <div class="analysis">
        <div class="qs-result-box">
          <h2 class="qs-section-title">總分摘要</h2>
          <div class="qs-grade-row">
            <div
              class="qs-grade-letter"
              :data-grade="result.grade"
              :style="{ '--score': totalScore + '%' }"
            >
              {{ result.grade }}
            </div>
            <div class="qs-grade-meta">
              <div v-if="!criticals.length" class="qs-res-title">{{ result.title }}</div>
              <div class="qs-score-display">
                <span class="ui-refresh ui-number" :key="totalScore">{{ totalScore }}</span>
                <span class="qs-score-unit">/ 100</span>
              </div>
            </div>
          </div>
          <div v-if="!criticals.length && warnings.length" class="qs-res-desc">
            {{ result.desc }}
          </div>
        </div>

        <!-- 維度雷達 -->
        <div class="qs-section metrics">
          <h2 class="qs-section-title">維度分析</h2>
          <div class="qs-radar-wrap">
            <canvas role="img" aria-label="五項準備度雷達圖，分數列於下方" ref="radarRef"></canvas>
          </div>
          <div class="qs-dim-grid">
            <div
              v-for="(d, key) in dimensionScores"
              :key="key"
              class="qs-dim-item"
              :class="{ 'is-weakest': key === weakestDim }"
            >
              <div class="qs-dim-name">
                {{ QUIZ_DIMENSIONS[key].label }}
              </div>
              <div class="qs-dim-score">
                {{ d }}
                <span class="qs-dim-unit">/10</span>
              </div>
              <div class="qs-dim-bar">
                <div class="qs-dim-fill" :style="{ transform: 'scaleX(' + d / 10 + ')' }"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <section class="qs-section qs-answer-details" aria-labelledby="qs-answers-title">
        <h2 ref="reviewHeading" tabindex="-1" id="qs-answers-title" class="qs-section-title">
          逐題作答
        </h2>
        <ol class="qs-answer-list">
          <template v-for="(q, index) in questions" :key="q.id">
            <li
              v-if="answers[q.id]"
              :data-risk="answers[q.id].risk"
              class="qs-risk-card"
              :value="index + 1"
              :data-number="String(index + 1).padStart(2, '0')"
            >
              <div class="answer-text">
                <div class="qs-risk-q">{{ q.text }}</div>
                <div class="qs-risk-a">{{ answers[q.id].label }}</div>
                <template v-if="answers[q.id].risk === 'warn'">
                  <p class="qs-risk-note">{{ answers[q.id].note }}</p>
                  <NuxtLink
                    v-if="QUIZ_READINESS_ACTIONS[q.id]"
                    no-prefetch
                    :to="QUIZ_READINESS_ACTIONS[q.id].href"
                    class="btn-app btn-app--text"
                  >
                    {{ QUIZ_READINESS_ACTIONS[q.id].text }} →
                  </NuxtLink>
                </template>
              </div>
              <button
                type="button"
                class="btn-app btn-app--text btn-app--sm"
                @click="jumpToQuestion(index)"
              >
                修改這題
              </button>
            </li>
          </template>
        </ol>
      </section>

      <section v-if="!criticals.length" class="qs-section" aria-labelledby="qs-track-title">
        <h2 ref="trackHeading" tabindex="-1" id="qs-track-title" class="qs-section-title">
          推薦學習路線 · {{ recommendedTrack.label }}
        </h2>
        <div class="qs-track-desc">{{ recommendedTrack.desc }}</div>
        <div class="qs-result-actions">
          <NuxtLink
            v-for="l in learningLinks"
            :key="l.href"
            no-prefetch
            :to="l.href"
            class="btn-app btn-app--secondary"
          >
            {{ l.text }} →
          </NuxtLink>
          <NuxtLink
            v-if="!warnings.length && ['S', 'A'].includes(result.grade)"
            no-prefetch
            to="/shop/finder?beginner=1"
            class="btn-app btn-app--secondary"
          >
            依預算看新手推薦個體
          </NuxtLink>
        </div>
      </section>

      <div class="qs-hint-box">
        新手飼養前建議多尋求專業玩家或專科醫師的建議，確保環境與設備完全就緒。
      </div>

      <button type="button" class="btn-app btn-app--text" @click="jumpWithinReport(resultHeading)">
        回到結果頂端 ↑
      </button>
      <button type="button" @click="resetQuiz" class="qs-reset-btn btn-app btn-app--secondary">
        重新評估
      </button>
    </div>
  </div>
</template>

<style scoped>
.readiness {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: var(--site-card-pad);
  padding-top: var(--site-page-top-space);
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.read-head,
.qs-tool-links,
.qs-question-meta,
.qs-progress-labels,
.qs-result-actions,
.qs-grade-row,
.qs-dim-score,
.qs-quiz-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
}
.read-head,
.qs-progress-labels {
  justify-content: space-between;
  flex-wrap: wrap;
}
.rubric,
.qs-option-index,
.qs-dim-tag {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.readiness h1 {
  margin: 5px 0 0 !important;
  line-height: var(--site-page-title-line) !important;
}
.qs-questionnaire {
  padding-bottom: 68px;
}
.read-head {
  min-height: var(--site-page-heading-height);
}
.read-head > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--site-stack-gap);
  flex-wrap: wrap;
  width: 100%;
}
.read-head .rubric {
  order: 1;
}
.readiness .read-head h1 {
  margin: 0 !important;
}
.readiness :is(a, button):focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 2px;
}
.readiness :is(a, button) {
  scroll-margin-block: 96px calc(var(--page-dock-bottom, 0px) + 70px);
}
.readiness .btn-app {
  min-height: 44px;
}
.readiness :is(.qs-card, h1, .qs-section-title) {
  scroll-margin-top: 88px;
}
.quiz-footer,
.report-jumps {
  display: flex;
  align-items: center;
  gap: var(--site-grid-gap);
  flex-wrap: wrap;
}
.quiz-footer {
  justify-content: space-between;
  border-top: 1px solid var(--bd);
  padding-top: var(--site-section-pad);
}
.report-jumps {
  margin-block: var(--site-stack-gap);
}
.qs-risk-card-critical,
.qs-answer-list li {
  min-width: 0;
}
.qs-option-btn.is-selected .qs-option-index {
  font-weight: 800;
}
.qs-progress-area {
  min-width: 0;
}
.qs-quiz-toolbar .actions:empty {
  display: none;
}
.qs-quiz-toolbar .actions {
  flex: none;
}
.qs-quiz-toolbar .qs-progress-labels {
  gap: 4px;
  white-space: nowrap;
}
.qs-quiz-toolbar .btn-app {
  padding-inline: 10px;
}
.qs-quiz-toolbar .actions:not(:has(button)) {
  display: none;
}
@media (min-width: 1051px) {
  .qs-next-section {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: var(--site-grid-gap);
    align-items: center;
  }
  .qs-next-section > a {
    grid-column: 2;
    grid-row: 1/3;
  }
  .qs-next-section .qs-risk-intro {
    margin: 0;
  }
  .qs-risk-section {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--site-grid-gap);
  }
  .qs-risk-section > :is(h2, p),
  .qs-risk-card-critical:only-of-type {
    grid-column: 1/-1;
  }
}
@media (max-width: 767px) {
  .readiness :is(.qs-card, h1, .qs-section-title) {
    scroll-margin-top: var(--site-page-top-space);
  }
  .readiness .qs-quiz-toolbar {
    gap: 6px;
  }
  .readiness .qs-quiz-toolbar .btn-app {
    padding-inline: 7px;
  }
  .readiness .read-head .rubric {
    letter-spacing: 0.04em;
  }
  .readiness .quiz-footer {
    gap: 4px;
  }
  .readiness .qs-tool-links {
    width: 100%;
  }
  .readiness .qs-question-meta {
    gap: 8px;
  }
  .readiness .qs-question-meta .dial {
    width: 34px;
  }
  .readiness .qs-question-text {
    margin: var(--site-page-meta-gap) 0;
  }
  .readiness .hint {
    margin: 0;
  }
  .readiness .qs-result-wrap .qs-section-title {
    margin-bottom: var(--site-page-meta-gap);
  }
  .readiness .qs-grade-row {
    margin-block: var(--site-stack-gap);
  }
  .readiness .report-jumps {
    gap: 4px;
  }
  .readiness .report-jumps .btn-app {
    padding-inline: 8px;
  }
  .readiness .qs-answer-list .answer-text {
    min-width: 0;
  }
  .readiness .qs-answer-list li > button {
    justify-self: end;
  }
  .readiness .qs-risk-card .btn-app {
    white-space: normal;
  }
  .readiness .qs-risk-card-critical {
    margin-top: var(--site-stack-gap);
    padding-top: var(--site-section-pad);
  }
}
.qs-quiz-toolbar {
  position: fixed;
  bottom: var(--page-dock-bottom);
  left: 0;
  width: 100%;
  box-sizing: border-box;
  padding: 6px var(--site-content-gutter, 3vw);
  border-top: 1px solid var(--bd);
  background: var(--card-bg-solid);
  z-index: 900;
  gap: 20px;
}
.qs-progress-area {
  flex: 1;
}
.qs-progress-labels {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.qs-progress-track,
.qs-dim-bar {
  height: 5px;
  background: var(--bd);
  border-radius: 9px;
  overflow: hidden;
  margin-top: 4px;
}
.qs-progress-fill,
.qs-dim-fill {
  height: 100%;
  background: var(--pri);
  transform-origin: left;
}
#main-content .readiness .qs-questionnaire .qs-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: clamp(16px, 3vw, 48px);
  align-items: center;
  margin: var(--site-section-space) 0;
  background: var(--soft);
  border: 0;
  box-shadow: none;
  border-radius: 26px;
  padding: var(--pad);
  backdrop-filter: none;
}
.dial {
  width: clamp(56px, 4vw, 80px);
  flex: none;
}
.qs-step-count {
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.qs-dim-tag {
  font-size: 15px;
}
.qs-question-text {
  font: 700 clamp(24px, 2.1vw, 42px)/1.55 var(--font-heading-zh);
  margin: var(--site-stack-gap) 0;
  scroll-margin-top: 110px;
}
.hint,
.save-info,
.qs-hint-box,
.qs-risk-a {
  font-size: 15px;
  color: var(--txt-muted);
  margin: 6px 0;
}
.qs-options-grid {
  display: grid;
  gap: 10px;
}
#main-content .readiness .qs-option-btn {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) 22px;
  align-items: center;
  gap: 10px;
  text-align: left;
  min-height: 64px;
  padding: 15px 20px;
  border-radius: 16px;
  background: var(--card-bg-solid);
  border: 1px solid var(--bd);
  color: var(--txt);
  font: 600 clamp(16px, 1.2vw, 21px)/1.55 var(--font-body-zh);
  white-space: normal;
  cursor: pointer;
  box-shadow: none;
}
#main-content .readiness .qs-option-btn.is-selected {
  border-color: var(--pri);
  background: var(--tint);
}
.qs-check-circle {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border: 1px solid var(--bd);
  border-radius: 50%;
  color: transparent;
}
.is-selected .qs-check-circle {
  color: white;
  background: var(--pri);
}
.stages {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 2vw;
  list-style: none;
  padding: 0;
  margin: var(--site-section-space) 0;
}
.stages li div,
.stages li span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.stages li div {
  font-weight: 650;
}
.stages small {
  font-weight: 500;
  color: var(--txt-muted);
}
.stages [aria-current] {
  color: var(--lens-ink);
}
.stages i {
  flex: 1;
  height: 5px;
  margin-top: 8px;
  border-radius: 8px;
  background: var(--bd);
}
.stages i.done {
  background: var(--pri);
}
@media (prefers-reduced-motion: no-preference) {
  .qs-progress-fill,
  .qs-dim-fill {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .stages i {
    transition: background-color var(--motion-duration-ui) var(--motion-ease-out);
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  #main-content .readiness .qs-option-btn:hover {
    border-color: var(--pri);
  }
}
@media (scripting: none) {
  .qs-carousel-fallback {
    display: none;
  }
}
</style>
<style scoped>
.qs-result-wrap .qs-section-title {
  font: 700 clamp(21px, 1.7vw, 32px)/1.4 var(--font-heading-zh);
  margin: 0 0 12px;
}
.qs-result-wrap > section,
.analysis {
  margin: var(--site-section-space) 0;
}
.qs-risk-section,
.qs-next-section,
.qs-section[aria-labelledby='qs-track-title'] {
  padding: var(--pad);
  border-radius: 20px;
  background: var(--tint);
}
.qs-risk-intro {
  margin: 6px 0 14px;
}
.qs-risk-card-critical {
  border-top: 1px solid var(--bd);
  padding-top: 14px;
  margin-top: 14px;
}
.qs-risk-q {
  font-size: 17px;
  font-weight: 700;
  margin: 0;
}
.qs-risk-note {
  margin: 4px 0;
}
.qs-result-actions {
  flex-wrap: wrap;
  margin-top: 12px;
}
.analysis {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: var(--site-grid-gap);
}
#main-content .readiness .qs-result-box,
.metrics {
  padding: var(--pad);
  background: var(--soft);
  border: 0;
  border-radius: 22px;
  box-shadow: none;
  min-width: 0;
}
.qs-grade-row {
  flex-direction: column;
  text-align: center;
  margin-block: var(--site-section-space);
}
.qs-grade-letter {
  display: grid;
  place-items: center;
  width: 128px;
  aspect-ratio: 1;
  border-radius: 50%;
  font: 700 46px/1 var(--font-body-zh);
  color: var(--pri);
  background:
    radial-gradient(closest-side, var(--card-bg-solid) 86%, transparent 87%),
    conic-gradient(var(--pri) var(--score), var(--bd) 0);
}
.qs-res-title,
.qs-dim-name {
  font-weight: 700;
}
.qs-score-display {
  font-size: 32px;
  font-weight: 700;
}
.qs-score-unit,
.qs-dim-unit {
  font-size: 14px;
  font-weight: 400;
  color: var(--txt-muted);
}
.metrics {
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  gap: 0 var(--pad);
  align-items: center;
}
.metrics h2 {
  grid-column: 1/-1;
}
.qs-radar-wrap {
  position: relative;
  min-width: 0;
  height: 280px;
}
.qs-dim-grid {
  display: grid;
  gap: 11px;
  grid-template-columns: minmax(0, 1fr);
}
#main-content .readiness .qs-dim-item {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}
.qs-dim-bar {
  grid-column: 1/-1;
}
.qs-dim-score {
  gap: 3px;
  font-weight: 700;
}
#main-content .readiness .qs-answer-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 3vw;
  padding: 0;
  margin: 0;
  list-style: none;
}
#main-content .readiness .qs-answer-list li.qs-risk-card {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) auto;
  align-items: start;
  gap: 10px;
  background: none;
  box-shadow: none;
  border: 0;
  border-top: 1px solid var(--bd);
  padding: var(--site-section-pad) 0;
  margin: 0;
  border-radius: 0;
}
#main-content .readiness .qs-answer-list li.qs-risk-card::before {
  content: attr(data-number);
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
  line-height: 2;
}
.qs-answer-list [data-risk='critical'] .qs-risk-q,
.qs-risk-note {
  color: var(--lens-ink);
}
.qs-hint-box {
  margin: var(--site-section-space) 0;
}
</style>
<style scoped>
@media (max-width: 1050px) {
  .stages {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--site-grid-gap);
  }
  .analysis {
    grid-template-columns: 1fr;
  }
  .qs-grade-row {
    flex-direction: row;
    text-align: left;
    gap: 24px;
  }
  .qs-grade-letter {
    width: 94px;
    font-size: 34px;
  }
  #main-content .readiness .qs-answer-list {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 767px) {
  .qs-tool-links {
    flex-wrap: wrap;
    gap: 4px;
  }
  .read-head {
    gap: 8px;
  }
  #main-content .readiness .qs-questionnaire .qs-card {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--site-stack-gap);
    padding: var(--site-section-pad);
    margin: var(--site-stack-gap) 0;
    border-radius: 20px;
  }
  .dial {
    width: 48px;
  }
  .qs-question-meta {
    gap: 10px;
  }
  .qs-step-count {
    font-size: 17px;
  }
  .qs-question-text {
    font-size: 21px;
    line-height: 1.45;
    margin: 10px 0 6px;
  }
  .qs-options-grid {
    gap: 7px;
  }
  #main-content .readiness .qs-option-btn {
    grid-template-columns: 20px minmax(0, 1fr) 21px;
    padding: 8px;
    gap: 6px;
    min-height: 48px;
  }
  .stages {
    grid-template-columns: 1fr 1fr;
    font-size: 14px;
    margin-top: var(--site-section-space);
  }
  .save-info,
  .hint {
    font-size: 14px;
  }
  .metrics {
    grid-template-columns: minmax(0, 1fr);
  }
  .qs-radar-wrap {
    height: 210px;
    margin-bottom: 14px;
  }
  #main-content .readiness .qs-answer-list li.qs-risk-card {
    grid-template-columns: 23px minmax(0, 1fr);
    gap: 5px;
  }
  .qs-answer-list li > button {
    grid-column: 2;
    justify-self: start;
  }
  .qs-result-actions {
    gap: 6px;
  }
  .qs-result-actions a,
  .qs-section > a,
  .answer-text a {
    white-space: normal;
    height: auto;
    max-width: 100%;
  }
  .qs-grade-letter {
    width: 76px;
    flex: none;
    font-size: 26px;
  }
  .qs-score-display {
    font-size: 26px;
  }
}
</style>
