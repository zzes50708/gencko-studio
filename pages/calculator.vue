<script setup>
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO, TAXON_HOGNOSE_SNAKE } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { ZYG, CALC_TYPES } from '~/utils/genes'
import { calculateGenetics, geneticModelConflict } from '~/utils/calcUtils'
import { getSpeciesConfig } from '~/utils/genetics/index'
import { expandMorphComponents, findMatchingMorph } from '~/utils/genetics/morphs'

const store = useMainStore()

const calcUrl = 'https://www.genckobreeding.com/calculator'
const calcImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'

const calcPublisher = {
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

// WebApplication / SoftwareApplication（雙重型別讓 AI 更容易識別）
const calcAppLd = {
  '@type': ['WebApplication', 'SoftwareApplication'],
  '@id': `${calcUrl}#app`,
  name: 'Gencko 基因計算機 (Gencko Morph Calculator)',
  alternateName: ['守宮基因計算機', 'Morph Calculator', 'Gene Calculator'],
  url: calcUrl,
  applicationCategory: 'UtilityApplication',
  applicationSubCategory: 'GeneticCalculator',
  operatingSystem: 'All',
  browserRequirements: 'Requires JavaScript. Requires HTML5.',
  inLanguage: 'zh-TW',
  description:
    'Gencko 基因計算機：依孟德爾遺傳定律模擬豹紋守宮、肥尾守宮與豬鼻蛇的配對子代基因型機率，支援隱性、顯性、共顯性、多基因、Het 推算、反向匹配與致死基因偵測。',
  image: calcImg,
  featureList: [
    '孟德爾遺傳定律子代機率計算',
    'Het（雜合）基因推算',
    '共顯性與不完全顯性表現型機率',
    '多基因（Polygenic）特徵與選育限制說明',
    '反向匹配（Reverse Match）：由子代反推親代',
    '致死基因組合偵測（如肥尾立可白 Super White Out）',
    '支援豹紋守宮 / 肥尾守宮 / 豬鼻蛇'
  ],
  publisher: calcPublisher,
  author: calcPublisher,
  about: [TAXON_LEOPARD_GECKO, TAXON_FAT_TAIL_GECKO, TAXON_HOGNOSE_SNAKE]
}

// HowTo：如何使用基因計算機
const calcHowToLd = {
  '@type': 'HowTo',
  '@id': `${calcUrl}#howto`,
  name: '如何使用 Gencko 基因計算機推算子代機率',
  description: '5 個步驟，從選擇物種到解讀子代基因型機率分布。',
  image: calcImg,
  step: [
    {
      '@type': 'HowToStep',
      position: 1,
      name: '選擇物種類別',
      text: '在頁面上方先選擇物種類別（地棲守宮或蛇），再選擇物種（豹紋守宮、肥尾守宮或豬鼻蛇）。'
    },
    {
      '@type': 'HowToStep',
      position: 2,
      name: '設定公方基因',
      text: '點擊左側「公」卡片，由分類面板（隱性、顯性、共顯性、多遺傳、品系）勾選或調整對應基因為 Het / 顯性 / 純合。'
    },
    {
      '@type': 'HowToStep',
      position: 3,
      name: '設定母方基因',
      text: '點擊右側「母」卡片，依母方基因型同樣選擇。'
    },
    {
      '@type': 'HowToStep',
      position: 4,
      name: '（選用）使用反向匹配',
      text: '若想由「想要的子代」反推親代組合，將其中一張卡片切換為「子代」並選擇目標基因即可。'
    },
    {
      '@type': 'HowToStep',
      position: 5,
      name: '解讀計算結果',
      text: '結果區列出可能子代基因型與機率，並標示致死組合。多基因特徵無法以傳統遺傳法則精確計算機率，請搭配親代表現與選育紀錄判斷。'
    }
  ]
}

// BreadcrumbList
const calcBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/calculator'], item: calcUrl }
  ]
}

// WebPage 包覆
const calcWebPageLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': calcUrl,
  url: calcUrl,
  name: 'Gencko 基因計算機',
  inLanguage: 'zh-TW',
  isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
  primaryImageOfPage: { '@type': 'ImageObject', url: calcImg },
  speakable: {
    '@type': 'SpeakableSpecification',
    cssSelector: ['h1', '#calc-stage-species-title']
  },
  mainEntity: calcAppLd,
  hasPart: [calcHowToLd]
}

useHead({
  title: '基因計算機｜守宮配對子代機率推算',
  meta: [
    {
      name: 'description',
      content:
        'Gencko 基因計算機：模擬豹紋守宮、肥尾守宮與豬鼻蛇的孟德爾遺傳、Het 與反向配對機率，標示致死組合；多基因特徵提供選育限制說明。'
    },
    {
      name: 'keywords',
      content:
        '基因計算機, 守宮基因計算機, 豹紋守宮基因, 肥尾守宮基因, 豬鼻蛇基因, Morph Calculator, Het, 孟德爾遺傳, 子代機率, 反向匹配, 致死基因'
    },
    // Open Graph
    { property: 'og:title', content: '基因計算機｜守宮配對子代機率推算' },
    {
      property: 'og:description',
      content:
        '線上模擬豹紋守宮、肥尾守宮、豬鼻蛇配對子代機率。支援 Het、共顯性、多基因與反向匹配。'
    },
    { property: 'og:image', content: calcImg },
    { property: 'og:image:alt', content: 'Gencko 基因計算機 - 守宮配對子代機率推算工具' },
    { property: 'og:url', content: calcUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: '基因計算機｜守宮配對子代機率推算' },
    {
      name: 'twitter:description',
      content:
        '線上模擬豹紋守宮、肥尾守宮、豬鼻蛇配對子代機率。支援 Het、共顯性、多基因與反向匹配。'
    },
    { name: 'twitter:image', content: calcImg }
  ],
  link: [{ rel: 'canonical', href: calcUrl }],
  script: [
    { type: 'application/ld+json', innerHTML: serializeJsonLd(calcWebPageLd) },
    { type: 'application/ld+json', innerHTML: serializeJsonLd(calcBreadcrumbLd) }
  ]
})

const calcSp = useState('calculator-species', () => '豹紋守宮')
const calcSpeciesGroup = useState('calculator-group', () => 'terrestrial_gecko')
const calcSpeciesGroupMenuOpen = ref(false)
const calcSpeciesGroupTrigger = ref(null)
const calcSpeciesTrigger = ref(null)
const calcMenuKeyboard = ref(false)
const calcSpeciesMenuOpen = ref(false)
const calcMale = useState('calculator-male', () => [])
const calcFemale = useState('calculator-female', () => [])
const calcModelConflict = computed(() => geneticModelConflict(calcMale.value, calcFemale.value))
const calcResult = ref(null)
const calcSavedSpecies = useState('calculator-species-drafts', () => ({}))
const activeParent = useState('calculator-active-parent', () => 'Male')
const parentSection = ref(null)
const editPair = () => {
  parentSection.value?.scrollIntoView({ block: 'start', behavior: 'instant' })
  parentSection.value?.focus({ preventScroll: true })
}
const resultSection = ref(null)
const showResults = async () => {
  await nextTick()
  resultSection.value?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'start'
  })
  resultSection.value?.focus({ preventScroll: true })
}
const calcActiveInfo = ref(null)
const calcInfoContent = ref('types')
const toggleCalcInfo = (key) => {
  calcInfoContent.value = key
  calcActiveInfo.value = calcActiveInfo.value === key ? null : key
}
const calcExpandedCategories = useState('calculator-categories', () => ({
  Male: 'recessive',
  Female: 'recessive'
}))
const calcCardRoles = useState('calculator-roles', () => ({ Male: 'male', Female: 'female' }))
const calcExpandedGenes = ref({})
const calcReverseMatchBackup = ref(null)
const calcParentCards = [
  { key: 'Male', label: '公', defaultRole: 'male', icon: '♂', accent: 'm' },
  { key: 'Female', label: '母', defaultRole: 'female', icon: '♀', accent: 'f' }
]
const calcSpeciesGroups = [
  { id: 'terrestrial_gecko', label: '地棲守宮', species: ['豹紋守宮', '肥尾守宮'] },
  { id: 'snake', label: '蛇', species: ['豬鼻蛇'] }
]

const currentSpeciesConfig = computed(() => getSpeciesConfig(calcSp.value))
const calcSanitizedSpeciesConfig = computed(() => {
  const config = currentSpeciesConfig.value
  if (!config) return null

  const genes = (config.genes || []).filter(
    (gene) => gene.category !== 'bloodline' && gene.type !== CALC_TYPES.BLOOD
  )
  const geneIds = new Set(genes.map((gene) => gene.id))

  return {
    ...config,
    geneCategories: (config.geneCategories || []).filter((category) => category.id !== 'bloodline'),
    genes,
    presetMorphs: (config.presetMorphs || []).filter(
      (gene) => !gene.components?.some((component) => !geneIds.has(component.geneId))
    ),
    comboRules: (config.comboRules || []).filter((rule) =>
      rule.required.every((required) => geneIds.has(required.id))
    )
  }
})
const calcCurrentDefs = computed(() => calcSanitizedSpeciesConfig.value?.genes || [])
const calcGeneCategories = computed(() => calcSanitizedSpeciesConfig.value?.geneCategories || [])
const calcPresetMorphs = computed(() => calcSanitizedSpeciesConfig.value?.presetMorphs || [])
const calcDisplayCategories = computed(() => {
  const categories = [...calcGeneCategories.value]
  if (calcPresetMorphs.value.length) categories.unshift({ id: 'morph', label: '品系' })
  return categories
})
const calcCurrentSpeciesGroup = computed(
  () =>
    calcSpeciesGroups.find((group) => group.id === calcSpeciesGroup.value) || calcSpeciesGroups[0]
)
const calcSpeciesOptions = computed(() => calcCurrentSpeciesGroup.value?.species || [])
const calcCurrentSpeciesGroupLabel = computed(() => calcCurrentSpeciesGroup.value?.label || '')
const calcCurrentSpeciesLabel = computed(() => calcSp.value || '')
const calcChildCardKey = computed(
  () => Object.entries(calcCardRoles.value).find(([, role]) => role === 'child')?.[0] || null
)
const calcKnownParentCardKey = computed(
  () => calcParentCards.find((card) => card.key !== calcChildCardKey.value)?.key || null
)
const calcIsReverseMode = computed(() => Boolean(calcChildCardKey.value))
const calcGenesByCategory = computed(() => {
  const groups = {}
  calcGeneCategories.value.forEach((category) => {
    groups[category.id] = []
  })

  calcCurrentDefs.value
    .filter((gene) => !gene.components?.length)
    .forEach((gene) => {
      if (!groups[gene.category]) groups[gene.category] = []
      groups[gene.category].push(gene)
    })

  return groups
})

const calcAllOutcomes = computed(() => calcResult.value?.outcomes || [])

const calcRun = () => {
  if (calcIsReverseMode.value) {
    calcResult.value = null
    return
  }

  if (calcMale.value.length === 0 && calcFemale.value.length === 0) {
    calcResult.value = null
    return
  }
  calcResult.value = calculateGenetics(
    calcSanitizedSpeciesConfig.value,
    JSON.parse(JSON.stringify(calcMale.value)),
    JSON.parse(JSON.stringify(calcFemale.value))
  )
}

watch(() => calcMale.value, calcRun, { deep: true, immediate: true })
watch(() => calcFemale.value, calcRun, { deep: true })
watch(calcCardRoles, calcRun, { deep: true })
watch(calcSpeciesGroup, (nextGroupId) => {
  const nextGroup = calcSpeciesGroups.find((group) => group.id === nextGroupId)
  if (nextGroup?.species?.length && !nextGroup.species.includes(calcSp.value)) {
    calcSp.value = nextGroup.species[0]
  }
  calcSpeciesGroupMenuOpen.value = false
  calcSpeciesMenuOpen.value = false
})
watch(calcSp, (nextSpecies, previousSpecies) => {
  calcSavedSpecies.value[previousSpecies] = {
    male: JSON.parse(JSON.stringify(calcMale.value)),
    female: JSON.parse(JSON.stringify(calcFemale.value)),
    roles: { ...calcCardRoles.value }
  }
  const draft = calcSavedSpecies.value[nextSpecies]
  calcMale.value = draft ? JSON.parse(JSON.stringify(draft.male)) : []
  calcFemale.value = draft ? JSON.parse(JSON.stringify(draft.female)) : []
  calcResult.value = null
  calcExpandedCategories.value = { Male: 'recessive', Female: 'recessive' }
  calcCardRoles.value = draft?.roles || { Male: 'male', Female: 'female' }
  const matchedGroup = calcSpeciesGroups.find((group) => group.species.includes(calcSp.value))
  if (matchedGroup) {
    calcSpeciesGroup.value = matchedGroup.id
  }
  calcSpeciesMenuOpen.value = false
})

const calcToggleSpeciesGroupMenu = () => {
  calcSpeciesGroupMenuOpen.value = !calcSpeciesGroupMenuOpen.value
  if (calcSpeciesGroupMenuOpen.value) calcSpeciesMenuOpen.value = false
}

const calcToggleSpeciesMenu = () => {
  calcSpeciesMenuOpen.value = !calcSpeciesMenuOpen.value
  if (calcSpeciesMenuOpen.value) calcSpeciesGroupMenuOpen.value = false
}

const calcSelectSpeciesGroup = (groupId) => {
  closeCalcSpeciesMenu()
  calcSpeciesGroup.value = groupId
}

const calcSelectSpecies = (species) => {
  closeCalcSpeciesMenu()
  calcSp.value = species
}

const closeCalcSpeciesMenu = (restoreFocus = true) => {
  const expanded = calcSpeciesGroupMenuOpen.value || calcSpeciesMenuOpen.value
  if (!expanded) return
  const trigger = calcSpeciesGroupMenuOpen.value ? calcSpeciesGroupTrigger : calcSpeciesTrigger
  calcSpeciesGroupMenuOpen.value = false
  calcSpeciesMenuOpen.value = false
  if (restoreFocus) trigger.value?.focus({ preventScroll: true })
}

const handleCalcOutsideClick = (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  if (!target.closest('.calc-species-selector')) closeCalcSpeciesMenu(false)
}

onMounted(() => {
  document.addEventListener('click', handleCalcOutsideClick)
})

onUnmounted(() => {
  document.removeEventListener('click', handleCalcOutsideClick)
})

const getGeneListBySex = (sex) => (sex === 'Male' ? calcMale.value : calcFemale.value)
const getGeneDef = (geneId) => calcCurrentDefs.value.find((def) => def.id === geneId)
const getGeneIndexById = (sex, geneId) =>
  getGeneListBySex(sex).findIndex((gene) => gene.geneId === geneId)
const getSelectedGeneEntry = (sex, geneId) =>
  getGeneListBySex(sex).find((gene) => gene.geneId === geneId) || null

const setGeneListBySex = (sex, nextGenes) => {
  if (sex === 'Male') {
    calcMale.value = nextGenes
    return
  }
  calcFemale.value = nextGenes
}

const calcToggleCategory = (sex, categoryId) => {
  calcExpandedCategories.value[sex] = categoryId
}

const calcSetRole = (cardKey, role) => {
  calcCardRoles.value[cardKey] = role
}

const calcToggleGeneExpanded = (geneId) => {
  calcExpandedGenes.value[geneId] = !calcExpandedGenes.value[geneId]
}

const calcIsGeneExpanded = (geneId) => calcExpandedGenes.value[geneId] === true

const getFilteredGenesForCategory = (categoryId) => calcGenesByCategory.value[categoryId] || []

const calcIsGeneSelected = (geneId, sex) => getGeneIndexById(sex, geneId) !== -1

const calcAddGene = (geneId, sex) => {
  const def = calcCurrentDefs.value.find((d) => d.id === geneId)
  if (!def || calcIsGeneSelected(geneId, sex)) return

  let zygosity = ZYG.VIS
  if (def.type === CALC_TYPES.CODOM) zygosity = ZYG.SGL

  const nextGenes = [...getGeneListBySex(sex), { geneId, zygosity }]
  setGeneListBySex(sex, nextGenes)
  calcExpandedGenes.value[geneId] = true
  calcRun()
}

const calcRemoveGene = (index, sex) => {
  const list = [...getGeneListBySex(sex)]
  list.splice(index, 1)
  setGeneListBySex(sex, list)
  calcRun()
}

const calcRemoveGeneById = (sex, geneId) => {
  const index = getGeneIndexById(sex, geneId)
  if (index === -1) return
  calcRemoveGene(index, sex)
  calcExpandedGenes.value[geneId] = false
}

const calcToggleGene = (geneId, sex) => {
  calcIsGeneSelected(geneId, sex) ? calcRemoveGeneById(sex, geneId) : calcAddGene(geneId, sex)
}

const calcUpdateZygosity = (e, index, sex) => {
  const list = [...getGeneListBySex(sex)]
  list[index].zygosity = e.target.value
  setGeneListBySex(sex, list)
  calcRun()
}

const calcSetGeneZygosity = (sex, geneId, zygosity) => {
  const index = getGeneIndexById(sex, geneId)
  if (index === -1) return
  const list = [...getGeneListBySex(sex)]
  list[index].zygosity = zygosity
  setGeneListBySex(sex, list)
  calcRun()
}

const formatHetProbabilityLabel = (label) => {
  if (label === 'Het') return 'Het'
  if (label === '50% Poss Het') return '50% Het'
  if (label === '66% Poss Het') return '66% Het'
  return label.replace('Poss Het', 'Het')
}

const formatGeneListSummary = (geneList, hetStats = {}) => {
  if (!geneList.length) return '尚未選擇基因'

  const visibleGenes = geneList
    .filter((gene) => gene.zygosity !== ZYG.HET)
    .map((gene) => {
      const geneDef = getGeneDef(gene.geneId)
      if (!geneDef) return ''
      if (gene.zygosity === ZYG.SUP) return `超級 ${geneDef.name}`
      return geneDef.name
    })
    .filter(Boolean)

  const hetGenes = geneList
    .filter((gene) => gene.zygosity === ZYG.HET)
    .map((gene) => {
      const geneDef = getGeneDef(gene.geneId)
      if (!geneDef) return ''
      const label = formatHetProbabilityLabel(hetStats[gene.geneId] || 'Het')
      return `${label} ${geneDef.name}`
    })
    .filter(Boolean)

  return [...visibleGenes, ...hetGenes].join(' ')
}

const calcSelectedGeneSummary = (sex) => formatGeneListSummary(getGeneListBySex(sex))
const calcMatchedMorph = (sex) =>
  findMatchingMorph(calcSanitizedSpeciesConfig.value, getGeneListBySex(sex))

const calcApplyMorph = (sex, morphDef) => {
  if (!morphDef) return
  setGeneListBySex(sex, expandMorphComponents(morphDef))
  calcRun()
}

const calcGetGeneStateText = (sex, geneId) => {
  const selected = getSelectedGeneEntry(sex, geneId)
  const geneDef = getGeneDef(geneId)
  if (!selected || !geneDef) return ''
  if (geneDef.type === CALC_TYPES.REC) return selected.zygosity === ZYG.HET ? 'Het' : ''
  if (geneDef.type === CALC_TYPES.CODOM) return selected.zygosity === ZYG.SUP ? '超級' : ''
  return ''
}

const calcCycleGeneSelection = (sex, geneId) => {
  const geneDef = getGeneDef(geneId)
  if (!geneDef) return

  const selected = getSelectedGeneEntry(sex, geneId)
  if (!selected) {
    calcAddGene(geneId, sex)
    return
  }

  if (geneDef.type === CALC_TYPES.REC) {
    if (selected.zygosity === ZYG.VIS) {
      calcSetGeneZygosity(sex, geneId, ZYG.HET)
      return
    }
    calcRemoveGeneById(sex, geneId)
    return
  }

  if (geneDef.type === CALC_TYPES.CODOM) {
    if (selected.zygosity === ZYG.SGL) {
      calcSetGeneZygosity(sex, geneId, ZYG.SUP)
      return
    }
    calcRemoveGeneById(sex, geneId)
    return
  }

  calcRemoveGeneById(sex, geneId)
}

const calcBuildUnknownStateOptions = (geneDef, childGenes, knownParentGenes) => {
  // Check if child has this gene (any form: Het or Vis)
  const childHasGene = childGenes.some((g) => g.geneId === geneDef.id)
  // Check if known parent doesn't have this gene
  const knownParentLacksGene = !knownParentGenes.some((g) => g.geneId === geneDef.id)

  // If child has this gene but known parent doesn't, unknown parent must have it
  const mustHaveGene = childHasGene && knownParentLacksGene

  if (geneDef.type === CALC_TYPES.REC) {
    return mustHaveGene ? [ZYG.HET, ZYG.VIS] : [null, ZYG.HET, ZYG.VIS]
  }
  if (geneDef.type === CALC_TYPES.CODOM) {
    return mustHaveGene ? [ZYG.SGL, ZYG.SUP] : [null, ZYG.SGL, ZYG.SUP]
  }
  return mustHaveGene ? [ZYG.VIS] : [null, ZYG.VIS]
}

const calcDoesOutcomeMatchChild = (rawGenes, childGenes) => {
  const childMap = new Map(childGenes.map((gene) => [gene.geneId, gene.zygosity]))
  const rawMap = new Map(rawGenes.map((gene) => [gene.geneId, gene.zygosity]))

  for (const gene of childGenes) {
    if (rawMap.get(gene.geneId) !== gene.zygosity) {
      return false
    }
  }

  for (const geneDef of calcCurrentDefs.value) {
    const rawZygosity = rawMap.get(geneDef.id)
    if (childMap.has(geneDef.id) || !rawZygosity) continue
    if (geneDef.type === CALC_TYPES.REC && rawZygosity === ZYG.HET) continue
    return false
  }

  return true
}

const calcDoesOutcomeMatchCarrierChild = (rawGenes, childGenes) => {
  const rawMap = new Map(rawGenes.map((gene) => [gene.geneId, gene.zygosity]))

  return childGenes.every((gene) => {
    const geneDef = getGeneDef(gene.geneId)
    const rawZygosity = rawMap.get(gene.geneId)
    if (!geneDef) return false

    if (geneDef.type === CALC_TYPES.REC && gene.zygosity === ZYG.VIS) {
      return rawZygosity === ZYG.HET || rawZygosity === ZYG.VIS
    }

    return rawZygosity === gene.zygosity
  })
}

const calcResolveReverseTier = (probability) => {
  if (probability >= 0.99) return { key: 'het', sort: 1, label: 'Het' }
  if (probability >= 0.6) return { key: 'het66', sort: 2, label: '66% Het' }
  if (probability >= 0.45 && probability < 0.6) return { key: 'het50', sort: 3, label: '50% Het' }
  return { key: 'other', sort: 4, label: `${Math.round(probability * 100)}% Het` }
}

const calcReverseMatches = computed(() => {
  if (
    !calcIsReverseMode.value ||
    !calcChildCardKey.value ||
    !calcKnownParentCardKey.value ||
    !calcSanitizedSpeciesConfig.value
  ) {
    return []
  }

  const childGenes = getGeneListBySex(calcChildCardKey.value)
  const knownParentGenes = getGeneListBySex(calcKnownParentCardKey.value)
  if (!childGenes.length) return []

  const relevantGeneIds = new Set([
    ...childGenes.map((gene) => gene.geneId),
    ...knownParentGenes.map((gene) => gene.geneId)
  ])
  const relevantGenes = calcCurrentDefs.value.filter((gene) => relevantGeneIds.has(gene.id))
  const stateGroups = relevantGenes.map((geneDef) => ({
    geneDef,
    states: calcBuildUnknownStateOptions(geneDef, childGenes, knownParentGenes)
  }))
  const generatedParents = []

  const buildParents = (index, currentGenes) => {
    if (index >= stateGroups.length) {
      generatedParents.push(currentGenes)
      return
    }

    const { geneDef, states } = stateGroups[index]
    states.forEach((state) => {
      if (!state) {
        buildParents(index + 1, currentGenes)
        return
      }

      buildParents(index + 1, [...currentGenes, { geneId: geneDef.id, zygosity: state }])
    })
  }

  buildParents(0, [])

  const results = []

  generatedParents.forEach((candidateGenes) => {
    if (candidateGenes.length === 0) return

    const knownParentIsMale = calcKnownParentCardKey.value === 'Male'
    const maleGenes = knownParentIsMale ? knownParentGenes : candidateGenes
    const femaleGenes = knownParentIsMale ? candidateGenes : knownParentGenes
    const calcResult = calculateGenetics(
      calcSanitizedSpeciesConfig.value,
      JSON.parse(JSON.stringify(maleGenes)),
      JSON.parse(JSON.stringify(femaleGenes))
    )

    if (!calcResult) return

    let bestOutcome = null
    let bestProb = 0

    calcResult.outcomes.forEach((outcome) => {
      const isExactMatch = (outcome.rawGenotypes || []).some((rawGenes) =>
        calcDoesOutcomeMatchChild(rawGenes, childGenes)
      )

      if (isExactMatch && outcome.prob > bestProb) {
        bestOutcome = outcome
        bestProb = outcome.prob
      }
    })

    if (bestOutcome) {
      results.push({
        genes: candidateGenes,
        prob: bestProb,
        label: formatGeneListSummary(candidateGenes),
        childLabel: bestOutcome.fullLabel,
        totalCombos: calcResult.totalCombos
      })
    }
  })

  const sorted = results.sort((a, b) => b.prob - a.prob)

  const uniqueMatches = []
  const seen = new Set()

  sorted.forEach((match) => {
    if (!seen.has(match.label)) {
      seen.add(match.label)
      uniqueMatches.push(match)
    }
  })

  return uniqueMatches
})

const calcApplyRecommendedParent = (genes) => {
  if (!calcReverseMatchBackup.value) {
    calcReverseMatchBackup.value = {
      maleGenes: JSON.parse(JSON.stringify(calcMale.value)),
      femaleGenes: JSON.parse(JSON.stringify(calcFemale.value)),
      cardRoles: JSON.parse(JSON.stringify(calcCardRoles.value))
    }
  }

  const unknownParentKey = calcKnownParentCardKey.value === 'Male' ? 'Female' : 'Male'

  if (unknownParentKey === 'Male') {
    calcMale.value = JSON.parse(JSON.stringify(genes))
  } else {
    calcFemale.value = JSON.parse(JSON.stringify(genes))
  }

  calcCardRoles.value = { Male: 'male', Female: 'female' }
}

const calcReturnToReverse = () => {
  if (!calcReverseMatchBackup.value) return

  calcMale.value = calcReverseMatchBackup.value.maleGenes
  calcFemale.value = calcReverseMatchBackup.value.femaleGenes
  calcCardRoles.value = calcReverseMatchBackup.value.cardRoles
  calcReverseMatchBackup.value = null
}

const calcIsShowingRecommended = computed(() => Boolean(calcReverseMatchBackup.value))

const formatResultText = (text) => text || ''

const formatWarningText = (text) => {
  if (!text) return ''
  return text.replace(/Lethal/gi, '致死').replace(/Super/gi, '超級')
}
const peakProbability = computed(() => {
  if (calcModelConflict.value) return null
  const rows = calcIsReverseMode.value ? calcReverseMatches.value : calcAllOutcomes.value
  return rows.reduce((peak, row) => Math.max(peak ?? 0, row.prob), null)
})

const percent = (value) =>
  value > 0 && value < 0.0001 ? '<0.01' : String(Number((value * 100).toFixed(2)))
const exampleGene = computed(() =>
  getFilteredGenesForCategory('recessive').find(
    (gene) => gene.type === CALC_TYPES.REC && !['normal', 'aft_normal'].includes(gene.id)
  )
)
const applyExample = () => {
  const gene = exampleGene.value
  if (!gene || calcIsReverseMode.value || calcMale.value.length || calcFemale.value.length) return
  for (const { key } of calcParentCards) {
    calcExpandedCategories.value[key] = 'recessive'
    calcAddGene(gene.id, key)
    calcSetGeneZygosity(key, gene.id, ZYG.HET)
  }
  showResults()
}
</script>

<template>
  <div class="site-document-page lab">
    <div class="calc-header">
      <div class="lab-head">
        <div>
          <p class="eyebrow">GENCKO　/　GENETICS</p>
          <h1>基因配對工作台</h1>
        </div>
        <NuxtLink to="/genes" no-prefetch class="btn-app btn-app--secondary">基因圖鑑 ↗</NuxtLink>
      </div>
      <section class="setup" aria-labelledby="calc-stage-species-title">
        <h2 id="calc-stage-species-title" class="sr-only">選擇物種</h2>
        <div
          class="calc-species-selector"
          :class="{ 'calc-species-selector--keyboard': calcMenuKeyboard }"
          @pointerdown="calcMenuKeyboard = false"
          @keydown="calcMenuKeyboard = true"
          @keydown.esc="closeCalcSpeciesMenu()"
          @focusout="
            $event.relatedTarget &&
            !$event.currentTarget.contains($event.relatedTarget) &&
            closeCalcSpeciesMenu(false)
          "
        >
          <div class="calc-species-row">
            <div class="calc-species-group-col">
              <button
                ref="calcSpeciesGroupTrigger"
                type="button"
                class="calc-selector-chip calc-selector-chip--dropdown btn-app btn-app--ghost btn-app--sm"
                :aria-label="'物種群組：' + calcCurrentSpeciesGroupLabel"
                :aria-expanded="calcSpeciesGroupMenuOpen"
                aria-controls="calc-menu-speciesgroup"
                @click="calcToggleSpeciesGroupMenu"
              >
                <span>{{ calcCurrentSpeciesGroupLabel }}</span>
                <span class="calc-selector-arrow" aria-hidden="true">⌄</span>
              </button>
              <div
                id="calc-menu-speciesgroup"
                class="calc-selector-menu"
                :class="{ 'calc-selector-menu--open': calcSpeciesGroupMenuOpen }"
                :inert="!calcSpeciesGroupMenuOpen"
              >
                <button
                  v-for="option in calcSpeciesGroups"
                  :key="option.id"
                  type="button"
                  class="calc-selector-menu-item ui-press ui-compact ui-choice"
                  :aria-pressed="calcSpeciesGroup === option.id"
                  @click="calcSelectSpeciesGroup(option.id)"
                >
                  {{ option.label }}
                  <span v-if="calcSpeciesGroup === option.id" aria-hidden="true">✓</span>
                </button>
              </div>
            </div>
            <div class="calc-species-item-col">
              <button
                ref="calcSpeciesTrigger"
                type="button"
                class="calc-selector-chip calc-selector-chip--dropdown btn-app btn-app--ghost btn-app--sm"
                :aria-label="'物種：' + calcCurrentSpeciesLabel"
                :aria-expanded="calcSpeciesMenuOpen"
                aria-controls="calc-menu-species"
                @click="calcToggleSpeciesMenu"
              >
                <span>{{ calcCurrentSpeciesLabel }}</span>
                <span class="calc-selector-arrow" aria-hidden="true">⌄</span>
              </button>
              <div
                id="calc-menu-species"
                class="calc-selector-menu"
                :class="{ 'calc-selector-menu--open': calcSpeciesMenuOpen }"
                :inert="!calcSpeciesMenuOpen"
              >
                <button
                  v-for="option in calcSpeciesOptions"
                  :key="option"
                  type="button"
                  class="calc-selector-menu-item ui-press ui-compact ui-choice"
                  :aria-pressed="calcSp === option"
                  @click="calcSelectSpecies(option)"
                >
                  {{ option }}
                  <span v-if="calcSp === option" aria-hidden="true">✓</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="calc-helper-btns">
          <div class="calc-help-btn-wrapper">
            <button
              type="button"
              class="calc-help-btn btn-app btn-app--text btn-app--sm"
              :aria-expanded="calcActiveInfo === 'types'"
              aria-controls="calc-inline-info"
              @click="toggleCalcInfo('types')"
            >
              基因觀念
            </button>
            <button
              type="button"
              class="calc-help-btn btn-app btn-app--text btn-app--sm"
              :aria-expanded="calcActiveInfo === 'poly'"
              aria-controls="calc-inline-info"
              @click="toggleCalcInfo('poly')"
            >
              多遺傳說明
            </button>
          </div>
        </div>
        <div
          id="calc-inline-info"
          class="ui-disclosure"
          :data-expanded="!!calcActiveInfo"
          :inert="!calcActiveInfo"
        >
          <div class="ui-disclosure-clip">
            <section class="calc-info-inline" aria-labelledby="calc-info-title">
              <h3 id="calc-info-title">
                {{ calcInfoContent === 'types' ? '基因觀念' : '多基因與選育品系' }}
              </h3>
              <div v-if="calcInfoContent === 'types'" class="calc-info-notes">
                <p>
                  ⚠️ 提醒：
                  不同物種的遺傳法則與基因交互作用（如等位基因）可能存在差異，請依據對應物種的專屬基因庫進行判讀。
                </p>
                <section class="calc-info-note">
                  <h4>完全顯性</h4>
                  <p>
                    只要遺傳到一份基因，就會在視覺上表現出來。其最大特徵是：單基因與雙基因的外觀表現完全相同，不存在進階的超級型態。
                  </p>
                </section>
                <section class="calc-info-note">
                  <h4>不完全顯性 / 共顯性</h4>
                  <p>
                    只要帶有一份基因就會改變外觀。若同時遺傳到兩份相同的基因，則會疊加表現出更極端的「超級」型態。
                  </p>
                </section>
                <section class="calc-info-note">
                  <h4>隱性</h4>
                  <p>
                    必須同時具備兩份相同的基因，才能在視覺上表現出來。若體內只有一份隱性基因，外觀會與普通原色無異，這在繁育上被稱為「帶基因
                    (Het)」。
                  </p>
                </section>
              </div>

              <div v-else class="calc-info-notes calc-info-notes--poly">
                <p>
                  多基因特徵無法用單基因遺傳機率推算。繁育者透過多代選育強化體色或紋路，子代的表現仍有差異。
                </p>
                <section class="calc-info-note">
                  <h4>體色強化</h4>
                  <p>透過選育讓特定底色加深、提亮或擴大覆蓋面積。</p>
                  <p>常見舉例：豹紋/肥尾守宮的橘化、黑夜；豬鼻蛇的極端紅、綠。</p>
                </section>
                <section class="calc-info-note">
                  <h4>紋路改造</h4>
                  <p>透過代代挑選，改變頭部、背部或尾部的斑塊排列與粗細。</p>
                  <p>常見舉例：豹紋守宮的土匪、直線；豬鼻蛇的老虎、雙斑。</p>
                </section>
              </div>
            </section>
          </div>
        </div>
      </section>
    </div>

    <section
      ref="parentSection"
      tabindex="-1"
      class="parents"
      role="region"
      aria-labelledby="calc-stage-parents-title"
    >
      <div class="pair-label">
        <h2 id="calc-stage-parents-title">
          {{ calcIsReverseMode ? '設定親代與目標子代' : '設定雙親基因' }}
        </h2>
        <button class="btn-app btn-app--text btn-app--sm" type="button" @click="showResults">
          查看結果 ↓
        </button>
      </div>
      <div class="calc-mobile-parents" aria-label="切換親代設定">
        <button
          class="ui-press ui-compact ui-choice"
          v-for="parent in calcParentCards"
          :key="parent.key"
          type="button"
          :aria-pressed="activeParent === parent.key"
          @click="activeParent = parent.key"
        >
          <strong>{{ calcCardRoles[parent.key] === 'child' ? '子代' : parent.label }}</strong>
          <span>{{ calcSelectedGeneSummary(parent.key) }}</span>
        </button>
      </div>
      <div class="calc-parent-grid">
        <div
          v-for="parent in calcParentCards"
          :key="parent.key"
          class="calc-parent-card"
          :class="{ 'mobile-parent-inactive': activeParent !== parent.key }"
        >
          <div class="calc-p-header">
            <span class="parent-label">
              {{ calcCardRoles[parent.key] === 'child' ? '子代' : parent.icon }}　{{
                parent.key === 'Male' ? 'A' : 'B'
              }}
            </span>
            <div
              class="calc-role-switch ui-segments"
              :style="{ '--selected': calcCardRoles[parent.key] === 'child' ? 1 : 0 }"
            >
              <button
                type="button"
                :class="[
                  'calc-role-chip',
                  { active: calcCardRoles[parent.key] === parent.defaultRole }
                ]"
                :aria-pressed="calcCardRoles[parent.key] === parent.defaultRole"
                @click="calcSetRole(parent.key, parent.defaultRole)"
              >
                {{ parent.label }}
              </button>
              <button
                type="button"
                :class="['calc-role-chip', { active: calcCardRoles[parent.key] === 'child' }]"
                :aria-pressed="calcCardRoles[parent.key] === 'child'"
                @click="calcSetRole(parent.key, 'child')"
              >
                子代
              </button>
            </div>
          </div>

          <div class="calc-p-body">
            <div class="selection">
              <div class="calc-selected-summary">{{ calcSelectedGeneSummary(parent.key) }}</div>
              <button
                v-if="getGeneListBySex(parent.key).length"
                class="btn-app btn-app--text btn-app--sm"
                type="button"
                :aria-label="
                  '清空' +
                  (calcCardRoles[parent.key] === 'child' ? '子代' : parent.label + '方') +
                  '基因'
                "
                @click="setGeneListBySex(parent.key, [])"
              >
                清空
              </button>
            </div>

            <div class="calc-gene-category-panel">
              <div class="calc-gene-category-list">
                <button
                  class="ui-press ui-compact ui-choice"
                  v-for="category in calcDisplayCategories"
                  :key="`${parent.key}-${category.id}`"
                  type="button"
                  :class="[
                    'calc-category-chip',
                    { active: calcExpandedCategories[parent.key] === category.id }
                  ]"
                  :aria-pressed="calcExpandedCategories[parent.key] === category.id"
                  @click="calcToggleCategory(parent.key, category.id)"
                >
                  {{ category.label }}
                </button>
              </div>
            </div>

            <div class="calc-inline-panel">
              <template
                v-for="category in calcDisplayCategories"
                :key="`${parent.key}-panel-${category.id}`"
              >
                <div
                  v-if="calcExpandedCategories[parent.key] === category.id"
                  class="calc-dd-sub calc-dd-sub--inline"
                >
                  <div v-if="category.id === 'morph'">
                    <div class="calc-dd-grid">
                      <button
                        v-for="morph in calcPresetMorphs"
                        :key="`${parent.key}-morph-${morph.id}`"
                        type="button"
                        class="calc-dd-item ui-press ui-compact ui-choice"
                        :aria-pressed="calcMatchedMorph(parent.key)?.id === morph.id"
                        :class="{ selected: calcMatchedMorph(parent.key)?.id === morph.id }"
                        @click="calcApplyMorph(parent.key, morph)"
                      >
                        <div class="calc-dd-item-row">
                          <div class="calc-dd-item-main">
                            <span>{{ morph.name }}</span>
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                  <div
                    v-else-if="
                      getFilteredGenesForCategory(category.id).filter(
                        (g) => g.id !== 'normal' && g.id !== 'aft_normal'
                      ).length
                    "
                    class="calc-dd-grid"
                  >
                    <div
                      v-for="gene in getFilteredGenesForCategory(category.id).filter(
                        (g) => g.id !== 'normal' && g.id !== 'aft_normal'
                      )"
                      :key="gene.id"
                      class="calc-dd-item"
                      :class="{
                        selected: calcIsGeneSelected(gene.id, parent.key),
                        'mobile-expanded': calcIsGeneExpanded(gene.id)
                      }"
                    >
                      <div
                        class="calc-dd-item-row calc-dd-item-row--trigger"
                        role="button"
                        tabindex="0"
                        :aria-label="`${gene.name} 基因`"
                        :aria-pressed="calcIsGeneSelected(gene.id, parent.key)"
                        @click="calcToggleGene(gene.id, parent.key)"
                        @keydown.enter.prevent="calcToggleGene(gene.id, parent.key)"
                        @keydown.space.prevent="calcToggleGene(gene.id, parent.key)"
                      >
                        <div class="calc-dd-item-main">
                          <span aria-hidden="true" class="tick">
                            {{ calcIsGeneSelected(gene.id, parent.key) ? '✓' : '+' }}
                          </span>
                          <span>{{ gene.name }}</span>
                        </div>
                      </div>
                      <div
                        v-if="
                          calcIsGeneSelected(gene.id, parent.key) &&
                          (gene.type === CALC_TYPES.REC || gene.type === CALC_TYPES.CODOM)
                        "
                        class="calc-dd-flags"
                        @click.stop
                      >
                        <button
                          class="ui-press ui-compact ui-choice"
                          v-if="gene.type === CALC_TYPES.REC"
                          type="button"
                          :aria-pressed="
                            getSelectedGeneEntry(parent.key, gene.id)?.zygosity === ZYG.HET
                          "
                          :class="[
                            'calc-dd-badge',
                            {
                              active:
                                getSelectedGeneEntry(parent.key, gene.id)?.zygosity === ZYG.HET
                            }
                          ]"
                          @click.stop="
                            calcSetGeneZygosity(
                              parent.key,
                              gene.id,
                              getSelectedGeneEntry(parent.key, gene.id)?.zygosity === ZYG.HET
                                ? ZYG.VIS
                                : ZYG.HET
                            )
                          "
                        >
                          Het
                        </button>
                        <button
                          class="ui-press ui-compact ui-choice"
                          v-else-if="gene.type === CALC_TYPES.CODOM"
                          type="button"
                          :aria-pressed="
                            getSelectedGeneEntry(parent.key, gene.id)?.zygosity === ZYG.SUP
                          "
                          :class="[
                            'calc-dd-badge',
                            {
                              active:
                                getSelectedGeneEntry(parent.key, gene.id)?.zygosity === ZYG.SUP
                            }
                          ]"
                          @click.stop="
                            calcSetGeneZygosity(
                              parent.key,
                              gene.id,
                              getSelectedGeneEntry(parent.key, gene.id)?.zygosity === ZYG.SUP
                                ? ZYG.SGL
                                : ZYG.SUP
                            )
                          "
                        >
                          超級
                        </button>
                      </div>
                    </div>
                  </div>
                  <div v-else class="calc-inline-hint">目前此分類沒有可選基因</div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section
      ref="resultSection"
      tabindex="-1"
      class="calc-result-shell"
      role="region"
      aria-label="配對結果"
    >
      <header class="calc-result-heading">
        <h2>配對結果</h2>
        <button type="button" class="edit-pair btn-app btn-app--text btn-app--sm" @click="editPair">
          調整設定 ↑
        </button>
        <span class="calc-result-mode">{{ calcIsReverseMode ? '反向匹配' : '子代機率' }}</span>
      </header>
      <div v-if="peakProbability != null" class="readout">
        <div class="ring">
          <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke-width="8">
            <circle cx="50" cy="50" r="44" stroke="var(--bd)" />
            <circle
              class="arc"
              cx="50"
              cy="50"
              r="44"
              stroke="var(--pri)"
              pathLength="100"
              stroke-dasharray="100"
              :stroke-dashoffset="100 * (1 - peakProbability)"
              transform="rotate(-90 50 50)"
            />
          </svg>
          <strong>
            {{ percent(peakProbability) }}
            <small>%</small>
          </strong>
        </div>
        <div>
          <strong>{{ calcIsReverseMode ? '最高匹配機率' : '最高子代機率' }}</strong>
          <p>
            {{
              calcIsReverseMode
                ? calcReverseMatches.length + ' 組建議配對'
                : calcAllOutcomes.length + ' 種可能結果'
            }}
          </p>
        </div>
      </div>
      <div v-if="calcIsReverseMode || calcResult" class="calc-result-area">
        <div v-if="calcModelConflict" class="calc-warn" role="alert">{{ calcModelConflict }}</div>
        <template v-else-if="calcIsReverseMode">
          <div
            v-if="!calcChildCardKey || getGeneListBySex(calcChildCardKey).length === 0"
            class="calc-inline-hint calc-inline-hint--warn"
          >
            請先在子代卡片中選擇至少一個基因。
          </div>

          <div
            v-else-if="
              !calcKnownParentCardKey || getGeneListBySex(calcKnownParentCardKey).length === 0
            "
            class="calc-inline-hint calc-inline-hint--warn"
          >
            請先在已知親代卡片中選擇至少一個基因。
          </div>

          <div
            v-else-if="calcReverseMatches.length === 0"
            class="calc-inline-hint calc-inline-hint--warn"
          >
            目前沒有符合條件的另一方配對結果。
          </div>

          <div v-else class="calc-results-grouped">
            <h3 style="color: var(--pri); font-weight: 900; margin-bottom: 0">
              推薦種{{ calcKnownParentCardKey === 'Male' ? '母' : '公' }}
            </h3>
            <div class="calc-res-card-grid">
              <div
                v-for="match in calcReverseMatches"
                :key="JSON.stringify([match.genes, match.childLabel])"
                class="calc-reverse-card"
              >
                <div style="flex: 1">
                  <div style="font-size: 0.95rem; font-weight: 500; color: var(--txt); margin: 0">
                    {{ match.label }}
                  </div>
                  <button
                    class="calc-apply-pair btn-app btn-app--secondary btn-app--sm"
                    type="button"
                    @click="calcApplyRecommendedParent(match.genes)"
                  >
                    套用此配對
                  </button>
                </div>
                <div class="match-outcome">出現 {{ match.childLabel }}</div>
                <strong class="calc-prob-val">{{ percent(match.prob) }}%</strong>
                <div class="meter" aria-hidden="true">
                  <i :style="{ transform: 'scaleX(' + match.prob + ')' }"></i>
                </div>
              </div>
            </div>
          </div>
        </template>

        <template v-else>
          <div v-if="calcIsShowingRecommended" class="calc-reverse-return">
            <span class="ui-refresh" role="status">✓ 已套用建議配對</span>
            <button
              class="btn-app btn-app--secondary btn-app--sm"
              type="button"
              @click="calcReturnToReverse"
            >
              ← 返回反向匹配
            </button>
          </div>

          <div v-if="calcResult.warning" class="calc-warn">
            <strong>配對提醒</strong>
            <div style="white-space: pre-line">{{ formatWarningText(calcResult.warning) }}</div>
          </div>

          <div v-if="calcResult.notices && calcResult.notices.length" class="calc-notice">
            <strong>機率判讀</strong>
            <div>
              <div v-for="n in calcResult.notices" :key="n">• {{ n }}</div>
            </div>
          </div>

          <div class="calc-results-grouped">
            <div v-if="calcAllOutcomes.length" class="calc-res-card-grid">
              <div
                v-for="o in calcAllOutcomes"
                :key="JSON.stringify([o.fullLabel, o.description])"
                :class="[
                  'calc-res-card',
                  { lethal: o.description && o.description.includes('致死') }
                ]"
              >
                <strong class="calc-prob-val">{{ percent(o.prob) }}%</strong>
                <div class="meter" aria-hidden="true">
                  <i :style="{ transform: 'scaleX(' + o.prob + ')' }"></i>
                </div>
                <div class="calc-res-info" style="display: flex; align-items: center">
                  <div class="calc-res-name" style="margin: 0; line-height: 1.4">
                    <span v-html="formatResultText(o.fullLabel)"></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
      <div v-else class="calc-result-empty">
        <svg class="cross" viewBox="0 0 240 118" fill="none" aria-hidden="true">
          <g stroke="var(--bd)" stroke-width="2">
            <path d="M60 26V52H180V26M120 52V76M35 97V76H205V97M92 76V97M148 76V97" />
          </g>
          <g v-for="x in [60, 180]" :key="x">
            <circle :cx="x" cy="24" r="18" stroke="var(--pri)" stroke-width="2" />
            <path :d="'M' + x + ' 6a18 18 0 0 0 0 36z'" fill="var(--pri)" />
          </g>
          <g v-for="(x, i) in [35, 92, 148, 205]" :key="x">
            <circle
              :cx="x"
              cy="98"
              r="13"
              fill="var(--card-bg-solid)"
              stroke="var(--pri)"
              stroke-width="2"
            />
            <circle v-if="i === 0" :cx="x" cy="98" r="13" fill="var(--pri)" />
            <path v-else-if="i !== 3" :d="'M' + x + ' 85a13 13 0 0 0 0 26z'" fill="var(--pri)" />
          </g>
        </svg>
        <strong>選擇基因，立即試算</strong>
        <span>完成雙親基因設定後，可在此比較機率、Het 與致死組合警示。</span>
        <button
          v-if="exampleGene"
          class="btn-app btn-app--primary"
          type="button"
          @click="applyExample"
        >
          試算雙親皆帶有 {{ exampleGene.name }} Het
        </button>
      </div>
      <button
        v-if="calcAllOutcomes.length > 3 || (calcIsReverseMode && calcReverseMatches.length > 3)"
        class="edit-pair btn-app btn-app--secondary"
        type="button"
        @click="editPair"
      >
        返回設定 ↑
      </button>
    </section>
    <section class="tips">
      <h2>怎麼使用配對工作台？</h2>
      <div>
        <strong>設定帶因</strong>
        <p>選取隱性基因後，若個體只帶有一份，請再選 Het。</p>
      </div>
      <div>
        <strong>反向匹配</strong>
        <p>將其中一方切換為子代，設定想要的表現，查看另一方的建議基因。</p>
      </div>
      <div>
        <strong>判讀結果</strong>
        <p>
          GENCKO 基因計算機顯示每隻子代的理論機率，無法保證整窩比例。多基因特徵請搭配選育紀錄判斷。
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.lab {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --wash: color-mix(in srgb, var(--pri) 8%, var(--bg-dark));
  color: var(--txt);
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(320px, 1fr);
  gap: var(--site-section-space) var(--site-grid-gap);
  align-items: start;
  padding-top: var(--site-page-top-space);
}
#main-content .lab .calc-header {
  padding-bottom: 0 !important;
  margin-bottom: 0 !important;
  min-width: 0;
}
.lab-head {
  min-height: var(--site-page-heading-height);
}
.lab :is(button, a):focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 2px;
}
.parents {
  scroll-margin-top: 90px;
}
.lab :is(.calc-result-heading, .pair-label) {
  flex-wrap: wrap;
  gap: var(--site-page-meta-gap);
}
.calc-result-mode {
  order: 1;
  margin-right: auto;
}
.calc-result-heading .edit-pair {
  order: 2;
}
.calc-result-shell > .edit-pair {
  width: 100%;
  margin-top: var(--site-stack-gap);
}
.lab :is(.calc-role-chip, .calc-category-chip, .btn-app) {
  min-height: 44px;
}
.calc-selected-summary,
.calc-dd-item-main,
.calc-res-info,
.calc-res-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.calc-selected-summary {
  line-height: 1.55;
}
@media (min-width: 1181px) {
  .calc-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(540px, 52%);
    align-items: start;
    gap: var(--site-grid-gap);
  }
  .lab .setup {
    margin-top: 0;
  }
  .lab .calc-species-selector {
    width: 55%;
  }
  .lab .calc-help-btn-wrapper {
    gap: 4px;
  }
  .lab .calc-help-btn {
    padding-inline: 6px;
  }
  .lab .calc-result-heading {
    column-gap: 8px;
  }
}
@media (max-width: 767px) {
  .parents,
  .lab .calc-result-shell {
    scroll-margin-top: var(--site-page-top-space);
  }
  .lab .calc-result-heading {
    column-gap: 4px;
  }
  .lab .pair-label h2 {
    flex: 1;
    min-width: 0;
  }
  .lab .calc-header .setup {
    padding: 4px 6px;
  }
  .lab .calc-help-btn-wrapper {
    margin: 0;
  }
  .lab .selection {
    margin: var(--site-stack-gap) 0;
    min-height: 36px;
    padding: 0 8px;
  }
  .lab .calc-mobile-parents button[aria-pressed='true'] {
    background: var(--wash);
    box-shadow: inset 0 0 0 1px var(--pri);
  }
  .lab .calc-gene-category-list {
    margin-block: var(--site-stack-gap);
  }
  .lab .calc-mobile-parents {
    margin-bottom: var(--site-stack-gap);
  }
  .lab .calc-p-header {
    gap: var(--site-stack-gap);
  }
  .lab .calc-dd-item-row {
    min-height: 46px;
  }
  .lab .calc-dd-item-main {
    line-height: 1.45;
  }
  .lab .calc-dd-item.selected .calc-dd-item-row {
    padding-inline: 5px;
  }
  .lab .calc-dd-badge {
    padding-inline: 4px;
  }
  .lab .calc-result-heading .edit-pair {
    padding-inline: 6px;
  }
  .lab .calc-result-mode {
    margin-inline: auto;
  }
  .lab .selection .btn-app {
    padding-inline: 6px;
  }
  .lab .calc-parent-grid {
    gap: 0;
  }
  .lab .calc-result-empty {
    padding: var(--site-card-pad);
  }
  .lab .calc-result-empty .cross {
    max-width: 130px;
    margin: 0;
  }
  .lab .calc-dd-grid {
    gap: 6px;
  }
  .lab .calc-species-row {
    gap: 6px;
  }
}
.calc-header,
.tips {
  grid-column: 1/-1;
}
.lab-head,
.setup,
.calc-help-btn-wrapper,
.pair-label,
.calc-p-header,
.selection,
.calc-result-heading,
.readout,
.calc-reverse-return {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
}
.lab-head {
  flex-wrap: wrap;
}
.eyebrow {
  font: 700 12px/1.5 var(--font-body-zh);
  letter-spacing: 0.14em;
  color: var(--pri);
  margin: 0 0 6px;
}
#main-content .lab-head h1 {
  margin: 0 !important;
}
.lab h2 {
  font: 700 clamp(21px, 1.7vw, 32px)/1.35 var(--font-heading-zh);
  margin: 0;
}
.lab p:not(.eyebrow) {
  line-height: 1.7;
  font-size: 15px;
  margin: 6px 0 0;
  color: var(--txt-muted);
}
.setup {
  margin-top: var(--site-stack-gap);
  flex-wrap: wrap;
  padding: var(--site-section-pad);
  border-radius: 18px;
  background: var(--soft);
  row-gap: 0;
}
.calc-species-row,
.calc-parent-grid,
.calc-dd-grid,
.calc-mobile-parents {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.calc-species-selector {
  min-width: 0;
  width: min(50%, 560px);
}
.calc-species-row > div {
  position: relative;
}
.calc-selector-chip {
  width: 100%;
  justify-content: space-between;
}
.calc-selector-menu {
  position: absolute;
  z-index: 65;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  padding: 6px;
  background: var(--card-bg-solid);
  border: 1px solid var(--bd);
  border-radius: 16px;
  box-shadow: 0 12px 26px #0002;
  visibility: hidden;
  opacity: 0;
  translate: 0 -4px;
  pointer-events: none;
}
.calc-selector-menu--open {
  visibility: visible;
  opacity: 1;
  translate: none;
  pointer-events: auto;
}
.calc-selector-menu-item {
  display: flex;
  justify-content: space-between;
  width: 100%;
  align-items: center;
  min-height: 44px;
  padding: 8px 12px;
  font-size: 15px;
  color: var(--txt);
  background: none;
  border: 0;
  border-radius: 12px;
}
.calc-selector-menu-item[aria-pressed='true'] {
  color: var(--pri);
  background: var(--wash);
}
#calc-inline-info {
  flex: 0 0 100%;
  min-width: 0;
}
.calc-info-notes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.calc-info-notes--poly {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.calc-info-notes > p {
  grid-column: 1/-1;
}
.calc-info-note {
  padding: 16px;
  border-radius: 14px;
  background: var(--card-bg-solid);
}
.calc-info-note h4 {
  margin: 0;
}
</style>
<style scoped>
.parents,
.calc-parent-card,
.calc-result-shell {
  min-width: 0;
  overflow-wrap: anywhere;
}
.pair-label,
.calc-result-heading {
  min-height: 44px;
  margin-bottom: var(--site-stack-gap);
}
.calc-mobile-parents {
  display: none;
}
.calc-parent-grid {
  gap: var(--site-grid-gap);
}
#main-content .lab .calc-parent-card {
  border-radius: 22px;
  padding: var(--site-card-pad);
  background: var(--soft);
}
.parent-label {
  font-weight: 700;
  color: var(--pri);
  font-size: 20px;
}
.calc-role-switch {
  font: 600 15px/1.4 var(--font-body-zh);
  min-width: 150px;
}
.selection {
  margin: var(--site-stack-gap) 0;
  background: var(--card-bg-solid);
  padding: 4px 12px;
  border-radius: 12px;
  min-height: 44px;
  font-weight: 600;
  font-size: 14px;
}
.selection .btn-app {
  flex: none;
}
.calc-gene-category-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-block: var(--site-stack-gap);
}
.calc-category-chip,
.calc-dd-badge,
.calc-mobile-parents button {
  min-height: 44px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--txt);
  font-size: 14px;
  font-weight: 600;
  padding: 6px clamp(6px, 0.65vw, 14px);
  border-radius: 12px;
}
.calc-category-chip.active,
.calc-mobile-parents button[aria-pressed='true'] {
  color: var(--pri);
  background: var(--card-bg-solid);
  box-shadow: var(--ui-rim);
}
.calc-dd-grid {
  gap: 8px;
}
.calc-dd-item {
  display: flex;
  align-items: stretch;
  min-width: 0;
  background: var(--card-bg-solid);
  border-radius: 12px;
  border: 1px solid transparent;
  padding: 0;
  color: var(--txt);
  font: 500 15px/1.45 var(--font-body-zh);
}
.calc-dd-item.selected {
  background: var(--wash);
  border-color: var(--pri);
}
.calc-dd-item-row {
  min-height: 46px;
  display: flex;
  align-items: center;
  flex: 1;
  padding: 6px 10px;
  cursor: pointer;
  min-width: 0;
  text-align: left;
  border-radius: 11px;
}
.calc-dd-item-main {
  display: flex;
  gap: 7px;
  align-items: center;
  overflow-wrap: anywhere;
}
.tick {
  color: var(--txt-muted);
  font-size: 16px;
}
.selected .tick,
.calc-dd-item.selected {
  color: var(--pri);
}
.calc-dd-flags {
  display: flex;
  align-items: stretch;
  flex: none;
}
.calc-dd-badge {
  padding: 4px 8px;
  min-width: 44px;
  color: var(--pri);
  border-left: 1px solid var(--bd);
  border-radius: 0 10px 10px 0;
}
#main-content .lab .calc-dd-badge.active {
  color: white;
  background: var(--pri-btn);
}
.lab button {
  cursor: pointer;
}
</style>
<style scoped>
.calc-result-shell {
  scroll-margin-top: 100px;
}
.calc-result-mode {
  color: var(--pri);
  font-size: 14px;
  font-weight: 650;
}
.calc-result-empty,
.readout,
.calc-reverse-card,
.calc-res-card,
.calc-warn,
.calc-notice,
.calc-inline-hint {
  background: var(--soft);
  border-radius: 20px;
  padding: var(--site-card-pad);
}
.calc-result-empty {
  display: flex;
  flex-direction: column;
  gap: 14px;
  text-align: center;
  align-items: center;
  padding-block: var(--site-card-pad);
}
.calc-result-empty strong {
  font: 700 22px/1.5 var(--font-heading-zh);
}
.calc-result-empty > span {
  font-size: 15px;
  color: var(--txt-muted);
  line-height: 1.65;
  max-width: 28em;
}
.cross {
  width: min(65%, 190px);
  margin-bottom: 12px;
}
.readout {
  justify-content: flex-start;
  gap: var(--site-grid-gap);
  margin-bottom: 12px;
}
.ring {
  position: relative;
  width: 36%;
  max-width: 118px;
  flex: none;
  container-type: inline-size;
}
.ring svg {
  display: block;
  width: 100%;
}
.ring strong {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  grid-auto-flow: column;
  align-items: baseline;
  letter-spacing: -0.05em;
  font-size: 19cqw;
  color: var(--pri);
  font-variant-numeric: tabular-nums;
}
.ring small {
  font-size: 0.65em;
}
.calc-result-area,
.calc-res-card-grid,
.calc-results-grouped {
  display: grid;
  gap: 10px;
  min-width: 0;
}
.calc-notice,
.calc-warn,
.calc-inline-hint {
  font-size: 14px;
  line-height: 1.7;
  padding: 14px 18px;
}
.calc-notice {
  color: var(--txt-muted);
}
.calc-notice strong {
  color: var(--txt);
}
.calc-warn,
.lethal,
.calc-inline-hint--warn {
  border: 1px solid var(--pri);
  background: var(--wash);
}
.calc-res-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: var(--site-card-pad);
}
.calc-res-info {
  grid-column: 1;
  grid-row: 1;
  font-weight: 600;
}
.calc-prob-val {
  grid-column: 2;
  grid-row: 1;
  font-size: 22px;
  color: var(--pri);
  font-variant-numeric: tabular-nums;
}
.meter {
  grid-column: 1/-1;
  height: 7px;
  overflow: hidden;
  background: var(--bd);
  border-radius: 8px;
}
.meter i {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: left;
  background: var(--pri);
  border-radius: inherit;
}
.calc-reverse-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}
.calc-apply-pair {
  margin-top: 10px;
}
.match-outcome {
  grid-column: 1/-1;
  font-size: 14px;
}
.calc-reverse-return {
  flex-wrap: wrap;
}
</style>
<style scoped>
.tips {
  margin-top: 0;
  padding-top: var(--site-section-space);
  border-top: 1px solid var(--bd);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--site-grid-gap);
}
.tips h2 {
  grid-column: 1/-1;
}
.tips > div {
  padding: var(--site-card-pad);
  background: var(--soft);
  border-radius: 18px;
}
.tips strong {
  color: var(--pri);
}
@media (prefers-reduced-motion: no-preference) {
  .arc {
    transition: stroke-dashoffset var(--motion-duration-scene) var(--motion-ease-out);
  }
  .meter i {
    transition: transform var(--motion-duration-scene) var(--motion-ease-out);
  }
  .calc-result-area,
  .calc-dd-grid {
    animation: show-values var(--motion-duration-ui) var(--motion-ease-out);
  }
  @keyframes show-values {
    from {
      opacity: 0.6;
      translate: 0 4px;
    }
  }
  .calc-selector-menu {
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-out),
      translate var(--ui-settle) var(--ui-spring);
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .calc-dd-item:hover,
  .calc-category-chip:hover {
    border-color: var(--pri);
  }
}
</style>
<style scoped>
@media (max-width: 1180px) {
  .lab {
    grid-template-columns: minmax(0, 1fr);
  }
  .calc-res-card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .readout {
    justify-content: center;
  }
  .ring {
    max-width: 100px;
  }
  .calc-result-empty {
    padding: 18px;
  }
  .cross {
    max-width: 180px;
  }
}
</style>
<style scoped>
@media (max-width: 767px) {
  .lab {
    gap: var(--site-stack-gap);
  }
  .lab-head .btn-app {
    padding-inline: 12px;
    font-size: 13px;
  }
  .setup {
    padding: 10px;
  }
  .calc-species-selector,
  .calc-helper-btns {
    width: 100%;
  }
  .calc-help-btn-wrapper {
    justify-content: space-evenly;
    margin-top: 4px;
  }
  .calc-species-row {
    gap: 8px;
  }
  .calc-selector-chip {
    padding-inline: 10px;
  }
  .calc-mobile-parents {
    display: grid;
    gap: 8px;
    margin-bottom: 10px;
  }
  .calc-mobile-parents button {
    display: grid;
    gap: 4px;
    background: var(--soft);
    border: 1px solid var(--bd);
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .calc-mobile-parents button[aria-pressed='true'] {
    border-color: var(--pri);
  }
  .calc-mobile-parents span {
    font-size: 12px;
  }
  .calc-parent-grid,
  .calc-res-card-grid,
  .tips,
  .calc-info-notes {
    grid-template-columns: minmax(0, 1fr);
  }
  .mobile-parent-inactive {
    display: none;
  }
  .calc-gene-category-list {
    gap: 3px;
  }
  .calc-category-chip {
    padding-inline: 7px;
    font-size: 13px;
  }
  .calc-dd-item {
    font-size: 14px;
  }
  .calc-dd-item-row {
    padding-inline: 7px;
  }
  .calc-dd-item-main {
    gap: 4px;
  }
  .calc-dd-item.selected .tick {
    display: none;
  }
  .tips {
    gap: 10px;
  }
  .calc-result-heading,
  .pair-label {
    margin-bottom: 8px;
  }
  .calc-result-empty button {
    max-width: 100%;
    white-space: normal;
  }
  .calc-reverse-card {
    padding: 14px;
  }
}
</style>
<style scoped>
@media (max-width: 375px) {
  .lab .calc-dd-item.selected:has(.calc-dd-flags) {
    grid-column: 1/-1;
  }
  .lab .calc-category-chip {
    padding-inline: 4px;
  }
  .lab .calc-gene-category-list {
    gap: 2px;
  }
  .lab .lab-head {
    gap: 4px;
  }
  .lab .lab-head .btn-app {
    padding-inline: 8px;
  }
  .calc-role-switch {
    min-width: 130px;
  }
  .calc-parent-card {
    padding: 10px;
  }
  .calc-category-chip {
    padding-inline: 5px;
  }
  .readout {
    padding: 14px;
    gap: 12px;
  }
}
</style>
