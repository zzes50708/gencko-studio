<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { ref, computed, reactive, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { healthVerdictFor } from '~/utils/assessment-safety'
import {
  SEVERITY,
  VERDICTS,
  DISEASES,
  getSeasonContext,
  TRIAGE_QUESTIONS,
  CHECKUP_QUESTIONS,
  PURCHASE_QUESTIONS
} from '~/utils/health'

const store = useMainStore()

const hUrl = 'https://www.genckobreeding.com/health'
const hImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
const hPublisher = {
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

// HowTo：如何使用健康評估
const hHowToLd = {
  '@type': 'HowTo',
  '@id': `${hUrl}#howto`,
  name: '如何使用 Gencko 守宮健康評估系統',
  description: '三種情境：緊急快篩、完整健康檢查、購入評估。依當下狀況選擇對應模式即可。',
  image: hImg,
  step: [
    {
      '@type': 'HowToStep',
      position: 1,
      name: '選擇情境',
      text: '狀態急速惡化時，請直接查找醫院與電話。依需求選擇緊急快篩、完整健康檢查或購入前個體觀察。'
    },
    {
      '@type': 'HowToStep',
      position: 2,
      name: '依序回答問題',
      text: '依問卷引導逐題作答，題目依當下情境動態調整。所有作答僅儲存在本機 sessionStorage，不上傳。'
    },
    {
      '@type': 'HowToStep',
      position: 3,
      name: '查看判讀結果',
      text: '完成後系統顯示綜合判讀：是否觸發立即就醫警訊、可能的正常變異解釋、可能狀況（疾病比對）、各項目逐題判讀，並依嚴重度標示顏色。'
    },
    {
      '@type': 'HowToStep',
      position: 4,
      name: '前往特寵醫院或截圖給獸醫',
      text: '若觸發就醫警訊，可一鍵跳到 /hospital 查詢附近特寵醫院；或截圖「給獸醫看的報告」區，掛號時直接給醫師參考。'
    }
  ]
}

const hBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/health'], item: hUrl }
  ]
}

// 依實際工具功能描述，不宣稱具備醫師審閱紀錄。
const hWebPageLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': hUrl,
  url: hUrl,
  name: '守宮健康評估系統｜緊急快篩、完整檢查、購入評估',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: hImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['.page-title', '.h-section-title']
  },
  publisher: hPublisher,
  about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO],
  audience: { '@type': 'Audience', audienceType: '守宮飼主' },
  mainEntity: {
    '@type': 'WebApplication',
    name: 'Gencko 守宮健康評估',
    url: hUrl,
    applicationCategory: 'HealthApplication',
    operatingSystem: 'All',
    description: '以引導式問卷整理飼主觀察與就醫參考，不取代獸醫診斷。'
  },
  hasPart: [hHowToLd]
}

useHead({
  title: '守宮健康評估系統｜緊急快篩、完整檢查、購入評估',
  meta: [
    {
      name: 'description',
      content:
        '守宮健康評估系統：透過引導式問卷快速判讀守宮狀態。三種情境涵蓋緊急快篩（拒食、嘔吐、神經症狀等異常）、完整健康檢查、與購入前評估，並比對隱孢子蟲、球蟲、MBD、呼吸道感染等常見疾病症狀。本評估不取代專業獸醫診斷。'
    },
    {
      name: 'keywords',
      content:
        '守宮健康評估, 守宮拒食, 豹紋守宮生病, 守宮就醫指南, 隱孢子蟲, MBD, 守宮急診, 守宮症狀'
    },
    // Open Graph
    { property: 'og:title', content: '守宮健康評估系統｜緊急快篩、完整檢查、購入評估' },
    {
      property: 'og:description',
      content: '三種情境快速判讀守宮健康狀況。本評估僅供飼主自我檢視，不取代獸醫診斷。'
    },
    { property: 'og:image', content: hImg },
    { property: 'og:image:alt', content: '守宮健康評估系統 - Gencko Breeding Studio' },
    { property: 'og:url', content: hUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '守宮健康評估系統｜緊急快篩、完整檢查、購入評估' },
    {
      name: 'twitter:description',
      content: '三種情境快速判讀守宮健康狀況。本評估僅供飼主自我檢視，不取代獸醫診斷。'
    },
    { name: 'twitter:image', content: hImg }
  ],
  link: [{ rel: 'canonical', href: hUrl }],
  script: [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(hWebPageLd) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(hBreadcrumbLd) }
  ]
})

// ============ 主要狀態 ============
// mode: 'entry' | 'triage' | 'checkup' | 'purchase'
const SESSION_KEY = 'gencko_health_state_v1'
const mode = ref('entry')
const readyForAssessment = ref(false)
const answers = reactive({ triage: {}, checkup: {}, purchase: {} })
const finished = ref(false)
const season = getSeasonContext()
const questionCards = ref([])
const resultPanel = ref(null)
const reportPanel = ref(null)
const jumpToPanel = (panel) => {
  panel?.scrollIntoView({ block: 'start', behavior: 'instant' })
  panel?.focus({ preventScroll: true })
}
let copyTimer = null
const beginCopy = useCopyFeedback()
let copyRequest = 0
const cancelPending = () => {
  clearTimeout(highlightTimer)
  clearTimeout(copyTimer)
  copyRequest++
  highlightedQuestionIndex.value = -1
}
onBeforeUnmount(cancelPending)
const highlightedQuestionIndex = ref(-1)
let highlightTimer = null

// 保存到 sessionStorage（用於 /hospital 返回後恢復結果頁）
const saveState = () => {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        mode: mode.value,
        answers: JSON.parse(JSON.stringify(answers)),
        finished: finished.value,
        ts: Date.now()
      })
    )
  } catch (e) {}
}
const loadState = () => {
  if (typeof window === 'undefined') return
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return
    const data = JSON.parse(raw)
    // 舊題庫或不完整快取只恢復仍有效的答案，不能跳過缺題直接顯示結果。
    const age = Date.now() - data?.ts
    if (
      !Number.isFinite(data?.ts) ||
      age < 0 ||
      age > 30 * 60 * 1000 ||
      !['triage', 'checkup', 'purchase'].includes(data.mode)
    ) {
      clearState()
      return
    }
    mode.value = data.mode
    const previous = data.answers?.[data.mode]
    const restored = {}
    for (const question of currentQs.value) {
      const value = previous?.[question.id]
      const valid = (id) => question.options.some((option) => option.id === id)
      if (question.type === 'multi') {
        if (!Array.isArray(value) || !value.length || !value.every(valid)) continue
        const unique = [...new Set(value)]
        if (unique.length > 1 && unique.includes('none')) continue
        restored[question.id] = unique
      } else if (valid(value)) restored[question.id] = value
    }
    answers[data.mode] = restored
    finished.value = data.finished === true && allAnswered.value
  } catch (e) {}
}
const clearState = () => {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(SESSION_KEY)
  } catch (e) {}
}

onMounted(() => {
  loadState()
  readyForAssessment.value = true
})

watch(
  [mode, finished, () => answers.triage, () => answers.checkup, () => answers.purchase],
  saveState,
  { deep: true }
)

// 個體資料（報告表用）
const profile = reactive({
  nickname: '',
  species: '',
  sex: '',
  age: '',
  weight: ''
})

const currentQs = computed(() => {
  if (mode.value === 'triage') return TRIAGE_QUESTIONS
  if (mode.value === 'checkup') return CHECKUP_QUESTIONS
  if (mode.value === 'purchase') return PURCHASE_QUESTIONS
  return []
})

const currentAnswers = computed(() => {
  if (mode.value === 'triage') return answers.triage
  if (mode.value === 'checkup') return answers.checkup
  if (mode.value === 'purchase') return answers.purchase
  return {}
})

const progress = computed(() => {
  const total = currentQs.value.length
  const answered = Object.keys(currentAnswers.value).filter((k) => {
    const v = currentAnswers.value[k]
    return Array.isArray(v) ? v.length > 0 : !!v
  }).length
  return total ? (answered / total) * 100 : 0
})

const startMode = (m) => {
  cancelPending()
  mode.value = m
  finished.value = false
  if (m === 'triage') answers.triage = {}
  if (m === 'checkup') answers.checkup = {}
  if (m === 'purchase') answers.purchase = {}
  nextTick(() => {
    scrollPageTop()
  })
}

const scrollPageTop = () => {
  if (typeof window === 'undefined') return
  window.scrollTo({ top: 0, behavior: 'auto' })
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
  store.lastScrollY = 0
  store.navHidden = false
}

const exitToEntry = () => {
  cancelPending()
  mode.value = 'entry'
  finished.value = false
  clearState()
}

// ============ 選項回答 ============
const scrollToQuestionIndex = (index) => {
  if (typeof window === 'undefined') return
  const targetEl = questionCards.value[index]
  if (!targetEl) return
  highlightedQuestionIndex.value = index
  if (highlightTimer) clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    highlightedQuestionIndex.value = -1
    highlightTimer = null
  }, 1800)
  const bounds = targetEl.getBoundingClientRect()
  if (bounds.top < 96 || bounds.bottom > window.innerHeight - 80) {
    targetEl.scrollIntoView({ behavior: 'instant', block: 'start' })
  }
  targetEl.focus({ preventScroll: true })
}

const scrollToNextUnanswered = (currentQid) => {
  const qs = currentQs.value
  const curIdx = qs.findIndex((q) => q.id === currentQid)
  const nextIdx = qs.findIndex((q, index) => {
    const answer = currentAnswers.value[q.id]
    return index > curIdx && !(Array.isArray(answer) ? answer.length : answer)
  })
  if (nextIdx < 0) return
  scrollToQuestionIndex(nextIdx)
}

const selectOption = (qId, optId) => {
  const q = currentQs.value.find((x) => x.id === qId)
  if (!q) return
  if (q.type === 'multi') {
    const arr = currentAnswers.value[qId] || []
    if (optId === 'none') {
      currentAnswers.value[qId] = ['none']
    } else {
      const filtered = arr.filter((x) => x !== 'none')
      if (filtered.includes(optId)) {
        currentAnswers.value[qId] = filtered.filter((x) => x !== optId)
      } else {
        currentAnswers.value[qId] = [...filtered, optId]
      }
    }
  } else {
    currentAnswers.value[qId] = optId
  }
  if (
    q.options.find((option) => option.id === optId)?.severity === 'critical' &&
    isSelected(qId, optId)
  ) {
    void nextTick(() => {
      urgentNotice.value?.scrollIntoView({
        block: 'center',
        behavior: 'instant'
      })
      urgentNotice.value?.focus({ preventScroll: true })
    })
  } else if (q.type !== 'multi') {
    void nextTick(() => {
      if (currentAnswers.value[qId] === optId) scrollToNextUnanswered(qId)
    })
  }
}

const urgentNotice = ref(null)
const liveCriticalItems = computed(() =>
  mode.value === 'entry'
    ? []
    : getChosenOptions(mode.value).filter(({ opt }) => opt.severity === 'critical')
)

const isSelected = (qId, optId) => {
  const v = currentAnswers.value[qId]
  if (Array.isArray(v)) return v.includes(optId)
  return v === optId
}

const allAnswered = computed(() => {
  return currentQs.value.every((q) => {
    const v = currentAnswers.value[q.id]
    return Array.isArray(v) ? v.length > 0 : !!v
  })
})

const firstUnansweredIndex = computed(() => {
  return currentQs.value.findIndex((q) => {
    const v = currentAnswers.value[q.id]
    return !(Array.isArray(v) ? v.length > 0 : !!v)
  })
})

const submit = () => {
  if (!allAnswered.value) {
    if (firstUnansweredIndex.value >= 0) {
      scrollToQuestionIndex(firstUnansweredIndex.value)
    }
    return
  }
  cancelPending()
  finished.value = true
  nextTick(() => {
    scrollPageTop()
    resultPanel.value?.focus({ preventScroll: true })
  })
}

const resetCurrent = () => {
  cancelPending()
  if (mode.value === 'triage') answers.triage = {}
  if (mode.value === 'checkup') answers.checkup = {}
  if (mode.value === 'purchase') answers.purchase = {}
  finished.value = false
  nextTick(() => {
    scrollPageTop()
    scrollToQuestionIndex(0)
  })
}

const editCurrent = () => {
  cancelPending()
  finished.value = false
  nextTick(() => {
    scrollPageTop()
    scrollToQuestionIndex(0)
  })
}

// ============ 取出已選 option 物件（用於判讀） ============
const getChosenOptions = (modeKey) => {
  const qs =
    modeKey === 'triage'
      ? TRIAGE_QUESTIONS
      : modeKey === 'checkup'
        ? CHECKUP_QUESTIONS
        : PURCHASE_QUESTIONS
  const ans = answers[modeKey]
  const out = []
  qs.forEach((q) => {
    const v = ans[q.id]
    if (!v) return
    if (Array.isArray(v)) {
      v.forEach((optId) => {
        const opt = q.options.find((o) => o.id === optId)
        if (opt) out.push({ q, opt })
      })
    } else {
      const opt = q.options.find((o) => o.id === v)
      if (opt) out.push({ q, opt })
    }
  })
  return out
}

// ============ Triage 判讀（決策樹） ============
const triageVerdict = computed(() => {
  if (mode.value !== 'triage' || !finished.value) return null
  return healthVerdictFor(getChosenOptions('triage').map(({ opt }) => opt))
})

// 觸發 emergency 的選項（用於結果頁強調列出）
const triageCriticalItems = computed(() => {
  return getChosenOptions('triage').filter((c) => c.opt.severity === 'critical')
})

// 季節性「正常解釋」需要顯示給使用者
const triageNormalNotes = computed(() => {
  if (['emergency', 'urgent'].includes(triageVerdict.value?.key)) return []
  const ans = answers.triage
  const notes = []
  if (
    (ans.gender === 'maleAdult' || ans.gender === 'femaleAdult') &&
    season.isBreedingSeason &&
    (ans.fastDays === 'd14' || ans.fastDays === 'd30') &&
    Array.isArray(ans.fastSymptoms) &&
    ans.fastSymptoms.includes('none')
  ) {
    notes.push({
      title: '可能屬於正常發情期拒食',
      body: `目前是 ${season.month} 月，正值守宮發情季節（1–4 月）。成體（公母皆會）在這段時間拒食 1–2 個月、其他指標正常時，多數會於發情季結束後恢復進食。請持續記錄體重變化，每週量一次。`
    })
  }
  if (Array.isArray(ans.env) && ans.env.includes('newEnv')) {
    notes.push({
      title: '可能屬於環境適應壓力',
      body: '新個體入手後 1–2 週內，可能有適應反應，但不能用新環境解釋所有異常。每日觀察並記錄體重；掉重、虛弱或其他紅旗時請及早就醫，不等待兩週。'
    })
  }
  return notes
})

// ============ Checkup 項目判讀 ============
const checkupReport = computed(() => {
  if (mode.value !== 'checkup' || !finished.value) return []
  return getChosenOptions('checkup').map(({ q, opt }) => ({
    category: q.category,
    question: q.title,
    answer: opt.label,
    severity: opt.severity,
    sev: SEVERITY[opt.severity],
    normalReason: opt.normalReason,
    diseases: opt.diseases || []
  }))
})

const checkupVerdict = computed(() => {
  if (mode.value !== 'checkup' || !finished.value) return null
  const items = checkupReport.value
  return healthVerdictFor(items)
})

// ============ Purchase 判讀 ============
const purchaseReport = computed(() => {
  if (mode.value !== 'purchase' || !finished.value) return []
  return getChosenOptions('purchase').map(({ q, opt }) => ({
    question: q.title,
    answer: opt.label,
    severity: opt.severity,
    sev: SEVERITY[opt.severity],
    diseases: opt.diseases || []
  }))
})

const purchaseVerdict = computed(() => {
  if (mode.value !== 'purchase' || !finished.value) return null
  const items = purchaseReport.value
  const hasCritical = items.some((i) => i.severity === 'critical')
  const warnCount = items.filter((i) => i.severity === 'warn').length
  if (hasCritical)
    return {
      ...VERDICTS.emergency,
      title: '這隻先不要買',
      headline: '照片已出現明顯健康紅旗，購入風險過高。',
      action: '只要看到眼睛分泌物、牙籤尾、潰瘍傷口或明顯無反應，直接換看下一隻。'
    }
  if (warnCount >= 1)
    return {
      ...VERDICTS.urgent,
      title: '先補看更多細節',
      headline: '目前有幾項需要再確認，單靠這組照片還不夠。',
      action: '請賣家補正面、側面、尾巴根部、眼部特寫，以及行走或進食影片後再決定。'
    }
  return {
    ...VERDICTS.healthy,
    title: '可列入考慮',
    headline: '從目前照片來看，外觀指標大致健康。',
    action: '購入前仍要逐項確認眼睛、尾巴、皮膚、體態與精神反應是否一致正常。'
  }
})

// ============ 相關疾病（依答案蒐集，去重） ============
const suspectedDiseases = computed(() => {
  let chosen = []
  if (mode.value === 'triage') chosen = getChosenOptions('triage')
  else if (mode.value === 'checkup') chosen = getChosenOptions('checkup')
  else if (mode.value === 'purchase') chosen = getChosenOptions('purchase')
  const set = new Set()
  chosen.forEach(({ opt }) => (opt.diseases || []).forEach((d) => set.add(d)))
  return [...set].map((k) => ({ key: k, ...DISEASES[k] })).filter((d) => d.name)
})

// ============ 結果表格（給截圖用） ============
const reportRows = computed(() => {
  if (mode.value === 'triage') {
    return getChosenOptions('triage').map(({ q, opt }) => ({
      question: q.title.replace(/^Q\d+(-\d+)?\.\s*/, ''),
      answer: opt.label,
      sev: SEVERITY[opt.severity]
    }))
  }
  if (mode.value === 'checkup') {
    return checkupReport.value.map((r) => ({
      question: r.question.replace(/^[A-D]\d+\.\s*/, ''),
      answer: r.answer,
      sev: r.sev,
      category: r.category
    }))
  }
  if (mode.value === 'purchase') {
    return purchaseReport.value.map((r) => ({
      question: r.question.replace(/^Q\d+\.\s*/, ''),
      answer: r.answer,
      sev: r.sev
    }))
  }
  return []
})

const todayStr = computed(() => {
  const d = new Date()
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
})

const verdictForReport = computed(() => {
  if (mode.value === 'triage') return triageVerdict.value
  if (mode.value === 'checkup') return checkupVerdict.value
  if (mode.value === 'purchase') return purchaseVerdict.value
  return null
})

const showHospitalCta = computed(() => {
  if (mode.value === 'purchase' || !verdictForReport.value) return false
  return ['emergency', 'urgent'].includes(verdictForReport.value.key)
})

const modeLabel = computed(
  () =>
    ({
      triage: '簡易緊急快篩',
      checkup: '完整健康檢查',
      purchase: '購入評估'
    })[mode.value] || ''
)

const purchaseChecklist = [
  '眼睛要大睜清澈，不能有分泌物、結痂或明顯凹陷。',
  '尾巴要有厚度，不能牙籤尾，也不要瘦到脊椎骨盆明顯外露。',
  '皮膚要完整，避免潰瘍、燒燙傷、卡皮卡在趾尖或尾尖。',
  '體態要結實不虛弱，腹部不要異常鼓脹或單側突出。',
  '精神反應要正常，拍照或移動時至少會抬頭、轉向或移動。',
  '要求賣家補側面、尾巴根部、眼部特寫與行走影片，不要只看一張美照。'
]

// ============ 複製文字版報告 ============
const copyReportText = async () => {
  if (typeof window === 'undefined') return
  const lines = []
  lines.push('===== 守宮健康評估報告 =====')
  lines.push(todayStr.value)
  lines.push('※ 僅供獸醫問診參考，非診斷依據，請以獸醫實際問診及診斷情況為主。')
  lines.push('')
  if (verdictForReport.value) {
    lines.push(`【系統建議】${verdictForReport.value.title}`)
    lines.push(verdictForReport.value.headline)
    lines.push('')
  }
  lines.push('【觀察項目】')
  reportRows.value.forEach((r) => {
    lines.push(`${r.question}：${r.answer}`)
  })
  if (suspectedDiseases.value.length) {
    lines.push('')
    lines.push('【可能狀況（請以獸醫檢查為主）】')
    suspectedDiseases.value.forEach((d) => lines.push(`• ${d.name}`))
  }
  const feedback = beginCopy()
  const trigger = document.activeElement
  const request = ++copyRequest
  copyError.value = ''
  copied.value = false
  reportText.value = lines.join('\n')
  let success = false
  try {
    await navigator.clipboard.writeText(reportText.value)
    success = true
  } catch {
    if (!feedback.current() || request !== copyRequest) return
    if (document.activeElement !== trigger) {
      copyError.value = '無法自動複製，請選取下方報告文字後複製。'
      return
    }
    // 舊瀏覽器的備用複製必須確認回傳值。
    const ta = document.createElement('textarea')
    ta.value = reportText.value
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try {
      success = document.execCommand('copy')
    } catch {
      success = false
    }
    if (document.activeElement === ta && trigger instanceof HTMLElement && trigger.isConnected)
      trigger.focus({ preventScroll: true })
    ta.remove()
  }
  if (!feedback.current() || request !== copyRequest) return
  if (success) {
    feedback.success(true)
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
  } else {
    copyError.value = '無法自動複製，請選取下方報告文字後複製。'
  }
}
const copyError = ref('')
const reportText = ref('')
const copied = ref(false)
watch(
  [finished, answers],
  () => {
    copyRequest++
    clearTimeout(copyTimer)
    copied.value = false
    copyError.value = ''
    reportText.value = ''
  },
  { deep: true, flush: 'sync' }
)
</script>

<template>
  <div
    :class="[
      'health-container',
      {
        'health-container--quiz': mode !== 'entry' && !finished,
        'health-container--nav-hidden': store.navHidden && mode !== 'entry' && !finished
      }
    ]"
    class="site-document-page wellness"
  >
    <!-- ============ 入口頁 ============ -->
    <div v-if="mode === 'entry'" class="h-entry">
      <header class="health-title">
        <div>
          <p class="eyeline">GENCKO　/　HEALTH CHECK</p>
          <h1 class="page-title">健康評估系統</h1>
        </div>
        <TheBackButton wrapper-class="m-only" fallback="/" />
        <p>本工具僅供觀察參考，無法取代獸醫診斷。</p>
      </header>
      <section class="priority">
        <div class="priority-copy">
          <svg viewBox="0 0 56 56" aria-hidden="true">
            <path
              d="M3 29h11l7-20 11 38 8-25 4 7h9"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
          </svg>
          <div>
            <strong>需要立即協助？</strong>

            <p id="health-urgent-note" class="priority-note">
              若守宮狀態急速惡化，請直接聯絡特寵醫院就醫。
            </p>
          </div>
        </div>
        <div class="h-urgent-actions" role="group" aria-label="就醫與緊急快篩">
          <NuxtLink
            no-prefetch
            to="/hospital"
            class="btn-app btn-app--primary"
            aria-describedby="health-urgent-note"
          >
            查找醫院與電話
          </NuxtLink>
          <button
            type="button"
            class="btn-app btn-app--secondary"
            aria-describedby="health-urgent-note"
            :disabled="!readyForAssessment"
            @click="startMode('triage')"
          >
            開始緊急快篩
          </button>
        </div>
      </section>
      <div class="h-card-grid">
        <button
          type="button"
          class="h-entry-card interactive-card h-entry-card--full ui-card"
          :disabled="!readyForAssessment"
          @click="startMode('checkup')"
        >
          <svg class="mode-art" viewBox="0 0 110 110" aria-hidden="true">
            <circle cx="55" cy="55" r="48" />
            <circle cx="55" cy="55" r="40" stroke-dasharray="1 6" />
            <path d="M15 55h21l10-23 14 46 10-31 7 8h18" />
          </svg>
          <div class="eyeline">01　/　CHECKUP</div>
          <div class="h-entry-title">完整健康檢查</div>
          <div class="h-entry-quote">完整盤點健康狀態</div>
          <div class="h-entry-meta">
            <span class="h-entry-meta-num">{{ CHECKUP_QUESTIONS.length }}</span>
            <span>題</span>
            <span class="h-entry-meta-dot">·</span>
            <span>約 6 分鐘</span>
          </div>
          <div class="h-entry-desc">
            涵蓋五官、體表、體態、排泄、活動與環境紀錄，適合做完整健康檢查。
          </div>
          <HoverAction class="h-entry-cta">開始檢查</HoverAction>
        </button>

        <button
          type="button"
          class="h-entry-card interactive-card h-entry-card--purchase ui-card"
          :disabled="!readyForAssessment"
          @click="startMode('purchase')"
        >
          <svg class="mode-art" viewBox="0 0 110 110" aria-hidden="true">
            <circle cx="55" cy="55" r="48" stroke-dasharray="1 5" />
            <path d="M9 55Q55 -5 101 55Q55 115 9 55Z" />
            <circle cx="55" cy="55" r="23" />
            <path d="M55 35Q47 55 55 75Q63 55 55 35Z" fill="currentColor" />
          </svg>
          <div class="eyeline">02　/　OBSERVATION</div>
          <div class="h-entry-title">購入前個體觀察</div>
          <div class="h-entry-quote">先確認個體紀錄與可觀察狀態</div>
          <div class="h-entry-meta">
            <span class="h-entry-meta-num">{{ PURCHASE_QUESTIONS.length }}</span>
            <span>題</span>
            <span class="h-entry-meta-dot">·</span>
            <span>約 1 分鐘</span>
          </div>
          <div class="h-entry-desc">
            只看購入前能確認的眼睛、體態、皮膚與精神反應，快速排除明顯風險。
          </div>
          <HoverAction class="h-entry-cta">開始評估</HoverAction>
        </button>
      </div>

      <section class="h-entry-guide" aria-labelledby="health-guide-title">
        <h2 id="health-guide-title" class="h-section-title">如何判讀守宮健康</h2>
        <ol class="observe-steps">
          <li class="observe-step">
            <span class="observe-step-no">1</span>
            <div>
              <strong>先看精神與活動力</strong>
              <p>先確認是否睜眼、抬頭、移動正常，有沒有持續無力、閉眼或反應變慢。</p>
            </div>
          </li>
          <li class="observe-step">
            <span class="observe-step-no">2</span>
            <div>
              <strong>再看體態與外觀</strong>
              <p>留意尾巴是否快速變瘦、脫皮是否卡住、嘴角鼻孔與泄殖腔附近是否有異常。</p>
            </div>
          </li>
          <li class="observe-step">
            <span class="observe-step-no">3</span>
            <div>
              <strong>把進食和排泄一起看</strong>
              <p>不要只看有沒有吃，還要一起比對體重、排便與拒食持續時間。</p>
            </div>
          </li>
          <li class="observe-step">
            <span class="observe-step-no">4</span>
            <div>
              <strong>最後分辨是否該就醫</strong>
              <p>若有快速惡化、神經症狀、呼吸異常、無法站立翻身或外傷，直接找特寵醫院。</p>
            </div>
          </li>
        </ol>
      </section>

      <nav aria-label="健康工具導覽" class="resources">
        <NuxtLink no-prefetch to="/qs" class="btn-app btn-app--secondary">飼養前自評</NuxtLink>
        <NuxtLink no-prefetch to="/care#daily" class="btn-app btn-app--text">日常異常判讀</NuxtLink>
        <NuxtLink no-prefetch to="/hospital" class="btn-app btn-app--text">查找特寵醫院</NuxtLink>
      </nav>
    </div>

    <!-- ============ 問卷階段 ============ -->
    <div v-else-if="!finished" class="h-quiz">
      <div class="h-quiz-toolbar">
        <div class="h-quiz-head">
          <button
            type="button"
            class="h-back-btn btn-app btn-app--ghost btn-app--md"
            @click="exitToEntry"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              stroke="currentColor"
              stroke-width="2.5"
              fill="none"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
            返回
          </button>
          <div class="h-quiz-title">{{ modeLabel }}</div>
        </div>

        <div class="h-progress-area">
          <div class="h-progress-labels">
            <span>
              已答 {{ Math.round((progress * currentQs.length) / 100) }}/{{ currentQs.length }}
            </span>
            <span>{{ Math.round(progress) }}%</span>
          </div>
          <div
            class="h-progress-track"
            role="progressbar"
            aria-label="問卷作答進度"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(progress)"
          >
            <div
              class="h-progress-fill"
              :style="{ transform: 'scaleX(' + progress / 100 + ')' }"
            ></div>
          </div>
        </div>
        <button type="button" class="btn-app btn-app--secondary health-jump" @click="submit">
          {{ allAnswered ? '看結果' : '找未答' }}
        </button>
      </div>

      <aside
        v-if="liveCriticalItems.length && mode !== 'purchase'"
        ref="urgentNotice"
        tabindex="-1"
        role="alert"
        class="h-section h-section-danger"
      >
        <h2 class="h-section-title">請立即聯絡爬蟲獸醫</h2>
        <p>{{ VERDICTS.emergency.headline }}</p>
        <p v-for="item in liveCriticalItems" :key="item.q.id + item.opt.id">{{ item.opt.label }}</p>
        <NuxtLink no-prefetch to="/hospital" class="h-hospital-btn btn-app btn-app--primary">
          查找醫院與電話 →
        </NuxtLink>
        <p>若要整理觀察紀錄，可以繼續作答；不要因此延後聯絡醫院。</p>
      </aside>
      <header class="quiz-title">
        <p class="eyeline">GENCKO　/　{{ currentQs.length }} 題</p>
        <h1>{{ modeLabel }}</h1>
      </header>
      <div class="h-q-list">
        <div
          v-for="(q, qi) in currentQs"
          :key="q.id"
          ref="questionCards"
          tabindex="-1"
          class="h-q-card ui-choice"
          :class="{ 'is-highlighted': highlightedQuestionIndex === qi }"
        >
          <div class="question-copy">
            <div class="h-q-num-row">
              <span class="h-q-num">{{ String(qi + 1).padStart(2, '0') }}</span>
              <span class="h-q-total">/ {{ String(currentQs.length).padStart(2, '0') }}</span>
              <span v-if="q.category" class="h-q-cat-pill">{{ q.category }}</span>
              <span v-if="!q.subtitle?.includes('可複選')" class="kind">
                {{ q.type === 'multi' ? '可複選' : '單選' }}
              </span>
              <span v-if="currentAnswers[q.id]?.length" class="answered-mark">已答</span>
            </div>
            <div class="h-q-title">{{ q.title.replace(/^[A-DQ]?\d+(-\d+)?\.\s*/, '') }}</div>
            <div class="h-q-subtitle" v-if="q.subtitle">{{ q.subtitle }}</div>
          </div>
          <div class="h-q-options">
            <button
              v-for="opt in q.options"
              :key="opt.id"
              type="button"
              class="h-q-opt ui-press ui-compact ui-choice"
              :class="['h-sev-' + opt.severity, { 'is-selected': isSelected(q.id, opt.id) }]"
              :aria-pressed="isSelected(q.id, opt.id)"
              @click="selectOption(q.id, opt.id)"
            >
              <div class="h-q-opt-dot" :style="{ background: SEVERITY[opt.severity].color }"></div>
              <div class="h-q-opt-body">
                <div class="h-q-opt-label">{{ opt.label }}</div>
                <div v-if="opt.normalReason" class="h-q-opt-reason">{{ opt.normalReason }}</div>
              </div>
              <div class="h-q-opt-check ui-tick">
                <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14">
                  <path
                    d="M3 8.5l3.5 3.5L13 4.5"
                    stroke="#fff"
                    stroke-width="2.2"
                    fill="none"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </div>
            </button>
          </div>

          <!-- multi 題下方加「下一題」按鈕 -->
          <button
            type="button"
            v-if="
              q.type === 'multi' &&
              Array.isArray(currentAnswers[q.id]) &&
              currentAnswers[q.id].length > 0 &&
              qi < currentQs.length - 1
            "
            class="h-q-next-btn btn-app btn-app--secondary"
            @click="scrollToNextUnanswered(q.id)"
          >
            下一題 →
          </button>
        </div>
      </div>

      <div class="h-quiz-foot">
        <button type="button" class="h-reset-btn btn-app btn-app--text" @click="resetCurrent">
          全部重來
        </button>
        <button
          type="button"
          class="h-submit-btn btn-app btn-app--primary btn-app--lg"
          :class="{ 'is-disabled': !allAnswered }"
          @click="submit"
        >
          產出評估結果 →
        </button>
      </div>
    </div>

    <!-- ============ 結果頁 ============ -->
    <div v-else ref="resultPanel" tabindex="-1" class="h-result" aria-live="polite">
      <header class="health-title">
        <div>
          <p class="eyeline">GENCKO　/　{{ modeLabel }}</p>
          <h1>評估結果</h1>
        </div>
        <div class="h-result-head">
          <button
            type="button"
            class="h-back-btn btn-app btn-app--ghost btn-app--md btn-app--pill"
            @click="exitToEntry"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              stroke="currentColor"
              stroke-width="2.5"
              fill="none"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
            返回
          </button>
          <button
            type="button"
            class="h-back-btn btn-app btn-app--ghost btn-app--md btn-app--pill"
            @click="resetCurrent"
          >
            重新作答
          </button>
          <button
            type="button"
            class="h-back-btn btn-app btn-app--ghost btn-app--md btn-app--pill"
            @click="editCurrent"
          >
            修改答案
          </button>
        </div>
      </header>
      <!-- 主結果卡 -->
      <div
        v-if="verdictForReport"
        class="h-verdict-card"
        :style="{ borderLeftColor: verdictForReport.color }"
      >
        <div class="h-verdict-emoji">{{ verdictForReport.emoji }}</div>
        <div
          class="h-verdict-title ui-refresh"
          :key="verdictForReport.title"
          :style="{ color: verdictForReport.color }"
        >
          {{ verdictForReport.title }}
        </div>
        <div class="h-verdict-headline">{{ verdictForReport.headline }}</div>
        <div class="h-verdict-action">{{ verdictForReport.action }}</div>

        <a v-if="showHospitalCta" href="/hospital" class="h-hospital-btn btn-app btn-app--primary">
          查看爬蟲專科醫院 →
        </a>
      </div>

      <!-- Triage 模式：列出致命警訊 -->
      <div
        v-if="mode === 'triage' && triageCriticalItems.length"
        class="h-section h-section-danger"
      >
        <h3 class="h-section-title">觸發立即就醫的警訊</h3>
        <ul class="h-danger-list">
          <li v-for="(c, i) in triageCriticalItems" :key="i">
            <strong>{{ c.q.title.replace(/^Q\d+(-\d+)?\.\s*/, '') }}：</strong>
            {{ c.opt.label }}
          </li>
        </ul>
      </div>

      <button
        v-if="mode !== 'purchase'"
        type="button"
        class="btn-app btn-app--secondary"
        @click="jumpToPanel(reportPanel)"
      >
        查看獸醫報告 ↓
      </button>
      <!-- Triage / Checkup 的「正常解釋」 -->
      <div v-if="mode === 'triage' && triageNormalNotes.length" class="h-section h-section-info">
        <h3 class="h-section-title">可能的正常變異解釋</h3>
        <div v-for="(n, i) in triageNormalNotes" :key="i" class="h-note-block">
          <div class="h-note-title">{{ n.title }}</div>
          <div class="h-note-body">{{ n.body }}</div>
        </div>
      </div>

      <!-- 可能狀況（僅供獸醫參考，非診斷；購入模式不顯示） -->
      <div
        v-if="suspectedDiseases.length && mode !== 'purchase'"
        class="h-section h-section-disease"
      >
        <h3 class="h-section-title">可能狀況</h3>
        <p class="h-disease-disclaimer">
          ⚠️ 僅供獸醫問診參考，非診斷依據，請以獸醫實際問診及診斷情況為主。
        </p>
        <div v-for="d in suspectedDiseases" :key="d.key" class="h-disease-card">
          <div class="h-disease-name">{{ d.name }}</div>
          <div class="h-disease-signs">
            <span class="h-disease-label">相關症狀：</span>
            {{ d.signs.join('、') }}
          </div>
          <div class="h-disease-note">{{ d.note }}</div>
        </div>
      </div>

      <!-- Checkup 項目報告 -->
      <div v-if="mode === 'checkup'" class="h-section">
        <h3 class="h-section-title">各項目判讀</h3>
        <div
          v-for="cat in [...new Set(checkupReport.map((r) => r.category))]"
          :key="cat"
          class="h-cat-block"
        >
          <div class="h-cat-title">{{ cat }}</div>
          <div
            v-for="(r, i) in checkupReport.filter((x) => x.category === cat)"
            :key="i"
            class="h-item-row"
            :class="'h-sev-' + r.severity + '-row'"
          >
            <div class="h-item-head">
              <span class="h-item-tag">{{ r.sev.tag }}</span>
              <span class="h-item-q">{{ r.question.replace(/^[A-D]\d+\.\s*/, '') }}</span>
            </div>
            <div class="h-item-ans">{{ r.answer }}</div>
            <div v-if="r.normalReason" class="h-item-note">{{ r.normalReason }}</div>
          </div>
        </div>
      </div>

      <div v-if="mode === 'purchase'" class="h-section">
        <h3 class="h-section-title">購入時優先檢查</h3>
        <div class="h-cat-block">
          <div v-for="(item, index) in purchaseChecklist" :key="index" class="h-item-row">
            <div class="h-item-head">
              <span class="h-item-tag">重點 {{ index + 1 }}</span>
              <span class="h-item-q">{{ item }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 報告表格（截圖區） -->
      <div
        v-if="mode !== 'purchase'"
        class="h-section h-section-report"
        ref="reportPanel"
        tabindex="-1"
        id="health-report-area"
      >
        <div class="h-report-head">
          <h3 class="h-section-title">給獸醫看的報告（可截圖此區）</h3>
          <button type="button" class="h-copy-btn btn-app btn-app--ghost" @click="copyReportText">
            {{ copied ? '✓ 已複製' : '複製文字版' }}
          </button>
        </div>

        <div v-if="copyError" class="h-copy-error">
          <p role="alert">{{ copyError }}</p>
          <textarea
            aria-label="可手動複製的健康評估報告"
            readonly
            :value="reportText"
            rows="8"
          ></textarea>
        </div>
        <div class="h-report-card">
          <div class="h-report-title">守宮健康評估報告</div>
          <div class="h-report-date">{{ todayStr }}</div>
          <div class="h-report-disclaimer">
            ※ 僅供獸醫問診參考，非診斷依據，請以獸醫實際問診及診斷情況為主。
          </div>

          <!-- 系統建議 -->
          <div v-if="verdictForReport" class="h-report-section">
            <div class="h-report-section-title">系統建議</div>
            <div class="h-report-verdict" :style="{ borderLeftColor: verdictForReport.color }">
              <strong>{{ verdictForReport.title }}</strong>
              <div>{{ verdictForReport.headline }}</div>
            </div>
          </div>

          <!-- 觀察項目表 -->
          <div class="h-report-section">
            <div class="h-report-section-title">觀察項目</div>
            <table class="h-report-table">
              <thead>
                <tr>
                  <th>項目</th>
                  <th>狀態</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(r, i) in reportRows" :key="i">
                  <th scope="row">{{ r.question }}</th>
                  <td>{{ r.answer }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 可能狀況 -->
          <div v-if="suspectedDiseases.length" class="h-report-section">
            <div class="h-report-section-title">可能狀況（請以獸醫檢查為主）</div>
            <ul class="h-report-diseases">
              <li v-for="d in suspectedDiseases" :key="d.key">{{ d.name }}</li>
            </ul>
          </div>
        </div>
      </div>
      <button type="button" class="btn-app btn-app--text" @click="jumpToPanel(resultPanel)">
        回到評估結果 ↑
      </button>
    </div>
  </div>
</template>

<style scoped>
.wellness {
  --paper: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  color: var(--txt);
  padding-block: var(--site-page-top-space) var(--site-section-space);
  overflow-wrap: anywhere;
  line-height: 1.7;
  --pad: clamp(12px, 1.15vw, 22px);
}
.wellness p {
  margin: 3px 0;
}
.health-title,
.priority,
.priority-copy,
.h-urgent-actions,
.resources,
.h-entry-meta,
.h-report-head,
.h-result-head,
.h-quiz-foot,
.h-quiz-head,
.h-progress-labels,
.h-item-head,
.h-q-num-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.health-title,
.priority,
.h-report-head,
.h-progress-labels,
.h-quiz-foot {
  justify-content: space-between;
}
.wellness h1 {
  margin: 0 !important;
  line-height: var(--site-page-title-line) !important;
}
.health-title > p,
.observe-step p,
.h-q-opt-reason,
.h-q-subtitle,
.h-report-date,
.h-report-disclaimer,
.kind {
  color: var(--txt-muted);
}
.eyeline,
.observe-step-no,
.h-q-num,
.h-item-tag {
  font: 700 12px/1.6 var(--font-body-zh);
  letter-spacing: 0.13em;
  color: var(--pri);
}
.priority {
  background: var(--tint);
  border-radius: 22px;
  margin: var(--site-stack-gap) 0;
  padding: var(--pad);
}
.priority-copy {
  flex-wrap: nowrap;
}
.priority-copy svg {
  width: 54px;
  color: var(--pri);
  flex: none;
}
.priority strong,
.observe-step strong,
.h-disease-name,
.h-report-section-title {
  font-size: 18px;
}
.h-card-grid,
.observe-steps,
.h-q-options,
.h-q-card {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
#main-content .wellness .h-card-grid .h-entry-card {
  background: var(--paper);
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: start;
  text-align: left;
  gap: 2px;
  white-space: normal;
  min-width: 0;
  color: var(--txt);
  padding: var(--pad);
  border: 0;
  border-radius: 24px;
  box-shadow: none;
  font: inherit;
}
.mode-art {
  position: absolute;
  right: 6%;
  top: 10%;
  width: 20%;
  max-width: 150px;
  stroke: var(--pri);
  stroke-width: 1.6;
  fill: none;
}
.h-entry-title,
.wellness .h-section-title,
.h-report-title,
.h-verdict-title {
  font: 700 clamp(22px, 2.1vw, 38px)/1.4 var(--font-heading-zh);
  margin: 4px 0 8px;
}
.h-entry-title,
.h-entry-quote {
  max-width: 74%;
}
.h-entry-quote {
  color: var(--txt-muted);
}
.h-entry-meta {
  gap: 6px;
  font-weight: 600;
}
.h-entry-meta-num {
  font: 700 30px/1.3 var(--font-body-zh);
  color: var(--lens-ink);
}
.h-entry-cta {
  margin-top: auto;
  color: var(--pri);
}
.h-entry-guide {
  margin: var(--site-section-space) 0;
}
.observe-steps {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 0;
  list-style: none;
}
.observe-step {
  border-top: 1px solid var(--bd);
  padding: var(--site-stack-gap) 0;
}
.observe-step-no {
  display: block;
  margin-bottom: 4px;
}
.observe-step-no {
  white-space: nowrap;
  flex: none;
}
@media (min-width: 768px) {
  .wellness :deep(.m-only) {
    display: none;
  }
}
.observe-step-no::before {
  content: '0';
}
.resources {
  border-top: 1px solid var(--bd);
  padding-top: 18px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .mode-art {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .h-entry-card:hover .mode-art {
    transform: scale(1.06) rotate(5deg);
  }
}
</style>
<style scoped>
.h-quiz {
  padding-bottom: 106px;
}
.h-quiz-toolbar {
  position: fixed;
  bottom: var(--page-dock-bottom);
  left: 0;
  width: 100%;
  box-sizing: border-box;
  z-index: 900;
  padding: 6px var(--site-content-gutter);
  background: var(--card-bg-solid);
  border-top: 1px solid var(--bd);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--site-grid-gap);
  align-items: center;
}
.h-quiz-title {
  font-weight: 700;
}
.h-progress-labels {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.h-progress-track {
  margin-top: 5px;
  background: var(--bd);
  height: 5px;
  border-radius: 8px;
  overflow: hidden;
}
.h-progress-fill {
  background: var(--pri);
  height: 100%;
  transform-origin: left;
}
@media (prefers-reduced-motion: no-preference) {
  .h-progress-fill {
    transition: transform var(--motion-duration-ui) var(--motion-ease-out);
  }
}
.h-q-list {
  margin: var(--site-stack-gap) 0;
}
#main-content .wellness .h-quiz .h-q-card {
  grid-template-columns: 32% minmax(0, 1fr);
  align-items: start;
  gap: 8px 3%;
  border: 0;
  border-top: 1px solid var(--bd);
  padding: var(--pad) 0;
  margin: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  scroll-margin-top: 96px;
}
#main-content .wellness .h-quiz .h-q-card.is-highlighted {
  border-color: var(--pri);
}
.h-q-num {
  font-size: 20px;
}
.h-q-total,
.kind {
  font-size: 14px;
}
.h-q-cat-pill,
.h-item-tag {
  background: var(--tint);
  border-radius: 12px;
  padding: 3px 10px;
}
.h-q-title {
  font: 700 clamp(18px, 1.5vw, 28px)/1.55 var(--font-heading-zh);
  margin: 6px 0;
}
.h-q-options {
  gap: 7px;
  grid-template-columns: repeat(auto-fit, minmax(min(275px, 100%), 1fr));
}
.h-q-opt {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  min-height: 60px;
  color: var(--txt);
  font: inherit;
  background: var(--paper);
  padding: 9px 12px;
  border: 1px solid transparent;
  border-radius: 16px;
  white-space: normal;
}
.h-q-opt.is-selected {
  border-color: var(--pri);
  background: var(--tint);
}
.h-q-opt-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: none;
}
.h-q-opt-label {
  font-weight: 650;
}
.h-q-opt-reason {
  font-size: 14px;
}
.h-q-opt-check {
  margin-left: auto;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--pri);
  flex: none;
}
.h-q-opt:not(.is-selected) .h-q-opt-check {
  visibility: hidden;
}
.h-q-next-btn {
  grid-column: -2/-1;
  justify-self: end;
}
.h-quiz-foot {
  gap: 6px;
}
</style>
<style scoped>
#main-content .wellness .h-verdict-card,
.wellness .h-section-danger,
.h-report-card {
  background: var(--paper);
  box-shadow: none;
  border: 0;
  border-radius: 20px;
  padding: var(--pad);
  margin: var(--site-stack-gap) 0;
}
#main-content .wellness .h-verdict-card {
  border-left: 5px solid;
}
.wellness .h-section-danger {
  background: var(--tint);
}
.h-verdict-emoji {
  float: right;
  font-size: 32px;
}
.h-verdict-headline,
.h-disease-name,
.h-report-section-title,
.h-item-q,
.h-cat-title {
  font-weight: 700;
}
.h-hospital-btn {
  margin-top: var(--site-stack-gap);
}
.h-section {
  margin-top: var(--site-section-space);
}
.h-item-row,
.h-cat-block,
.h-disease-card,
.h-report-section {
  padding: var(--site-stack-gap) 0;
  border-top: 1px solid var(--bd);
}
.h-item-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.h-item-note {
  grid-column: 1/-1;
}
.h-item-row:has(.h-item-head:only-child) {
  grid-template-columns: 1fr;
}
.h-report-section {
  margin-top: var(--site-stack-gap);
}
.h-report-verdict {
  border-left: 4px solid;
  padding-left: 14px;
  margin-top: 10px;
}
.h-report-table {
  margin-top: 8px;
  width: 100%;
  text-align: left;
  border-collapse: collapse;
  table-layout: fixed;
}
.h-report-table :is(td, th) {
  padding: 10px;
  border-bottom: 1px solid var(--bd);
  vertical-align: top;
}
.h-copy-error textarea {
  width: 100%;
  font: inherit;
  color: inherit;
  background: var(--paper);
  padding: 12px;
}
</style>
<style scoped>
.health-title,
.quiz-title {
  min-height: var(--site-page-heading-height);
  gap: var(--site-page-meta-gap);
}
.quiz-title,
.health-title > div:first-child {
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-start;
}
.health-title .eyeline,
.quiz-title .eyeline {
  margin: 0;
}
.h-entry .priority {
  border-inline-start: 4px solid var(--pri);
}
.wellness :is(button, a):focus-visible,
.h-q-card:focus-visible,
.h-section-report:focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 3px;
}
.wellness .btn-app {
  min-height: 44px;
}
.h-result,
.h-section-report,
.h-section-danger {
  scroll-margin-top: 96px;
}
.h-quiz .h-q-num-row {
  gap: 6px;
}
.h-q-opt-body,
.question-copy,
.h-q-options,
.h-progress-area {
  min-width: 0;
}
.h-quiz .h-q-opt {
  scroll-margin-block: 96px 156px;
}
.h-quiz .h-q-opt.is-selected {
  box-shadow: inset 3px 0 var(--pri);
}
.answered-mark {
  margin-inline-start: auto;
  font-weight: 700;
  color: var(--txt);
}
.h-progress-labels {
  gap: 4px;
}
.h-quiz .h-section-danger,
.h-result .h-section-danger {
  border-inline-start: 5px solid #dc4848;
  background: color-mix(in srgb, #dc4848 10%, var(--bg-dark));
}
.h-quiz .h-section-danger .h-hospital-btn {
  margin-block: 8px;
}
.h-result .h-item-head {
  gap: 6px;
  flex-wrap: nowrap;
  align-items: start;
}
.h-result .h-report-section {
  margin-top: var(--site-stack-gap);
}
.h-result .h-cat-block {
  padding-bottom: 0;
}
.h-result .h-cat-title {
  margin-bottom: 6px;
}
.h-result .h-verdict-action {
  max-width: 78ch;
}
.h-entry .observe-steps {
  margin: 0;
}
.h-entry .h-entry-title {
  margin: 0;
}
.h-entry .mode-art {
  width: clamp(44px, 14%, 92px);
  right: var(--pad);
  top: var(--pad);
}
#main-content
  .wellness
  .h-card-grid
  .h-entry-card
  :is(.h-entry-quote, .h-entry-meta, .h-entry-desc) {
  padding-block: 0;
}
@media (min-width: 981px) {
  .h-entry .priority {
    display: grid;
    grid-template-columns: 1fr auto;
  }
  .h-entry .priority-copy > div {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }
  .h-quiz .h-progress-area {
    width: min(100%, 760px);
    justify-self: center;
  }
  .h-result .h-report-table th:first-child {
    width: 38%;
  }
  .h-result .h-danger-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 32px;
  }
}
@media (max-width: 980px) {
  .observe-steps {
    grid-template-columns: 1fr 1fr;
  }
  .h-card-grid {
    gap: 12px;
  }
  .h-urgent-actions {
    gap: 6px;
  }
}
@media (max-width: 767px) {
  .h-card-grid,
  .observe-steps,
  .h-item-row,
  #main-content .wellness .h-quiz .h-q-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .h-quiz-toolbar {
    padding: 6px var(--site-content-gutter);
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 6px;
  }
  .h-entry .health-title {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .h-entry .health-title > p {
    grid-column: 1/-1;
    margin: 0;
  }
  .health-title :deep(.nav-action-row) {
    margin: 0;
    padding: 0;
  }
  .health-title :deep(.app-back-btn) {
    padding-inline: 8px;
  }
  .h-entry .health-title .eyeline {
    letter-spacing: 0.04em;
  }
  .priority-copy {
    gap: 8px;
  }
  .h-entry .priority {
    gap: 8px;
  }
  .h-entry .h-entry-meta {
    gap: 4px;
  }
  .h-entry .h-entry-meta-num {
    line-height: 1.1;
  }
  .h-entry .h-entry-desc {
    line-height: 1.55;
  }
  .h-quiz-head {
    display: contents;
  }
  .h-quiz-title {
    grid-column: 2;
    grid-row: 1;
    line-height: 1.3;
  }
  .h-quiz-toolbar .btn-app {
    grid-row: 1/3;
    padding-inline: 8px;
  }
  .h-quiz-toolbar .health-jump {
    grid-column: 3;
  }
  .h-progress-area {
    grid-row: 2;
    grid-column: 2;
  }
  .h-progress-labels {
    line-height: 1.2;
  }
  .h-progress-track {
    margin-top: 3px;
  }
  .h-quiz-toolbar {
    row-gap: 2px;
  }
  .h-quiz .h-q-opt {
    gap: 7px;
    padding: 8px;
    line-height: 1.55;
  }
  .h-quiz .h-q-title {
    margin: 0;
  }
  .h-quiz .h-q-num-row {
    margin-bottom: 4px;
  }
  #main-content .wellness .h-quiz .h-q-card,
  .h-result,
  .h-section-report,
  .h-section-danger {
    scroll-margin-top: 12px;
  }
  .h-quiz .h-q-opt {
    scroll-margin-block: 16px 146px;
  }
  .h-result-head .btn-app {
    padding-inline: 8px;
  }
  .h-result .h-item-row {
    gap: 4px;
  }
  .h-result .h-report-card {
    padding: 10px;
  }
  .h-result .h-item-ans {
    padding-inline-start: 4px;
  }
  .h-quiz {
    padding-bottom: 90px;
  }
  .priority-copy svg {
    width: 32px;
  }
  .priority {
    margin: var(--site-stack-gap) 0;
  }
  .h-urgent-actions {
    width: 100%;
  }
  .h-urgent-actions > * {
    flex: 1 1 0;
    min-width: 0;
    white-space: normal;
    padding-inline: 4px;
  }
  .observe-step {
    display: flex;
    gap: 14px;
    padding: 10px 0;
  }
  .observe-steps {
    gap: 0;
  }
  .h-entry-quote {
    font-size: 14px;
  }
  .observe-step-no {
    margin-top: 6px;
  }
  .h-result-head,
  .resources {
    gap: 6px;
  }
  .h-quiz-foot > * {
    flex: auto;
  }
  .h-report-table :is(td, th) {
    padding: 8px 4px;
  }
  .mode-art {
    width: 18%;
  }
  .h-q-options {
    grid-template-columns: 1fr;
  }
}
</style>
