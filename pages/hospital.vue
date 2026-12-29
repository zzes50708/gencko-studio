<script setup>
import { basicReadingList } from '~/utils/basic-reading'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { serializeJsonLd } from '~/utils/structured-data'
import { ref, computed, nextTick, toRef, watch, onMounted, onUnmounted } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useHead } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
// HOSPITAL_REGIONS 仍從 js 讀（縣市區域分組是固定常數）；HOSPITAL_DATA 已搬到 Supabase
import { ORG_AT_ID } from '~/utils/site-constants'
import { HOSPITAL_REGIONS as hospitalRegions } from '~/utils/hospitals'
import { hospitalPhone, hospitalPhoneE164 } from '~/utils/hospitalPhone'
import {
  hospitalHours,
  hospitalLoadedTime,
  hospitalGoogleMapUrl,
  hospitalSpecies,
  hospitalVerifiedDate,
  normalizeHospitalQuery,
  rankHospitalMatches
} from '~/utils/hospitalExperience'
import { preciseMapHospitals } from '~/utils/hospitalMap'
import { parseHospitalFavorites } from '~/utils/hospitalFavorites'
import { hospitalPlaceSearchResults } from '~/utils/hospitalVectorMap'

const store = useMainStore()

// SSR：從 Supabase 抓特寵醫院清單
const {
  data: hospitalsData,
  error: hospitalsError,
  status: hospitalsStatus,
  refresh: refreshHospitals
} = await useHospitalDirectoryData()

// 本次瀏覽期間保留最後成功名錄，避免重讀失敗後返回頁面遺失；成功空陣列仍以最新結果為準。
const lastAvailableHospitals = useState('hospital-last-available-directory', () => [])
const directoryLoadedAt = useState('hospital-directory-loaded-at', () => '')
watch(
  hospitalsData,
  (data) => {
    if (Array.isArray(data)) {
      if (lastAvailableHospitals.value !== data || !directoryLoadedAt.value)
        directoryLoadedAt.value = new Date().toISOString()
      lastAvailableHospitals.value = data
    }
  },
  { immediate: true }
)
const HOSPITAL_DATA = computed(() => hospitalsData.value || lastAvailableHospitals.value)

// 取最新驗證日（前台顯示「資料更新：YYYY-MM-DD」）
const hospitalsVerifiedDate = computed(() => {
  const list = HOSPITAL_DATA.value
  if (!list.length) return null
  const dates = list
    .map((h) => h.verifiedAt)
    .filter(Boolean)
    .sort()
  return dates[dates.length - 1] || null
})

const directoryContext = useState('hospital-directory-context', () => ({
  city: 'all',
  district: 'all',
  query: '',
  appliedQuery: '',
  savedOnly: false,
  searched: false,
  expanded: [],
  scrollY: 0
}))
const hospCity = toRef(directoryContext.value, 'city')
const hospDistrict = toRef(directoryContext.value, 'district')
const hospQuery = toRef(directoryContext.value, 'query')
if (directoryContext.value.appliedQuery === undefined)
  directoryContext.value.appliedQuery = directoryContext.value.query
const appliedQuery = toRef(directoryContext.value, 'appliedQuery')
const savedOnly = toRef(directoryContext.value, 'savedOnly')
const searchPerformed = toRef(directoryContext.value, 'searched')
let mapFitIntent = 0
const cancelPendingMapFit = () => {
  mapFitIntent++
}
const mapFitSequence = ref(
  appliedQuery.value || hospCity.value !== 'all' || savedOnly.value ? 1 : 0
)
const beginMapSearch = async () => {
  const intent = ++mapFitIntent
  appliedQuery.value = normalizeHospitalQuery(hospQuery.value)
  searchPerformed.value = true
  await nextTick()
  if (intent === mapFitIntent) mapFitSequence.value++
}
watch(
  () => (savedOnly.value ? store.hospWishlist.join(',') : ''),
  () => {
    if (savedOnly.value && searchPerformed.value) void beginMapSearch()
  }
)
const hospExpanded = ref(new Set(directoryContext.value.expanded))
watch(hospExpanded, (value) => {
  directoryContext.value.expanded = [...value]
})
onBeforeRouteLeave(() => {
  directoryContext.value.scrollY = window.scrollY
})
const isMobile = useMediaQuery('(max-width: 767px), (pointer: coarse), (hover: none)')
const mapOnly = useRoute().query.view === 'map'
const phone = useMediaQuery('(max-width: 767px), (max-width: 959px) and (pointer: coarse)')
const directoryOnly = computed(() => phone.value && !mapOnly)
const startPlace = ref(null)
const showDirectory = ref(false)
// 把搜尋條件放在網址片段，不把搜尋字詞送進伺服器日誌。院所僅傳 ID，座標由名錄取得。
function mapLink(hospital, place) {
  const params = new URLSearchParams()
  if (hospital) params.set('id', String(hospital.id))
  if (place) params.set('place', JSON.stringify(place))
  if (hospCity.value !== 'all') params.set('city', hospCity.value)
  if (hospDistrict.value !== 'all') params.set('district', hospDistrict.value)
  if (savedOnly.value) params.set('saved', '1')
  if (appliedQuery.value) params.set('q', appliedQuery.value)
  return '/hospital?view=map' + (params.size ? '#' + params.toString() : '')
}
function syncFavorites(event) {
  if (event.key === 'gencko_hosp_wishlist')
    store.hospWishlist = parseHospitalFavorites(event.newValue)
}
function returnToDirectory() {
  if (window.history.length === 1) window.close()
  if (!window.closed) window.location.replace('/hospital')
}
const viewportReady = ref(false)
const mapSession = useHospitalMapSession()
const mapResetSequence = ref(0)
onMounted(() => {
  window.addEventListener('storage', syncFavorites)
  if (mapOnly) {
    const params = new URLSearchParams(window.location.hash.slice(1))
    const city = params.get('city')
    const district = params.get('district')
    if (city && hospAvailableCities.value.has(city)) hospCity.value = city
    if (
      district &&
      HOSPITAL_DATA.value.some((h) => h.city === hospCity.value && h.district === district)
    )
      hospDistrict.value = district
    savedOnly.value = params.get('saved') === '1'
    hospQuery.value = appliedQuery.value = normalizeHospitalQuery(
      (params.get('q') || '').slice(0, 80)
    )
    if (params.has('place')) {
      try {
        startPlace.value =
          hospitalPlaceSearchResults({ places: [JSON.parse(params.get('place'))] })?.[0] || null
      } catch {
        /* 無效的地標連結沿用名錄取景。 */
      }
    }
    const target = hospFiltered.value.find((h) => String(h.id) === params.get('id'))
    if (target && !startPlace.value) focusHospital(target)
    if (!target && !startPlace.value && (savedOnly.value || appliedQuery.value || city))
      mapFitSequence.value++
    mapSection.value?.showModal()
  }
  viewportReady.value = true
})
onUnmounted(() => window.removeEventListener('storage', syncFavorites))
const hospitalCards = ref([])
const clearFilters = async () => {
  mapSession.value = null
  mapResetSequence.value++
  hospCity.value = 'all'
  hospDistrict.value = 'all'
  hospQuery.value = ''
  appliedQuery.value = ''
  savedOnly.value = false
  focusedHospital.value = null
  await nextTick()
}
const scrollBehavior = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
const focusedHospital = ref(null)
const mapFocusSequence = ref(0)
const mapSection = ref(null)
const hospitalMap = ref(null)

// 只移動名錄內的捲軸，不讓地圖和整頁跟著展開動作跳動。
const revealContact = (id) => {
  const card = hospitalCards.value.find((el) => el.id === `hospital-${id}`)
  const sidebar = card?.closest('.unified-map-sidebar')
  if (!card || !sidebar || !hospExpanded.value.has(id)) return
  const offset = card.getBoundingClientRect().top - sidebar.getBoundingClientRect().top
  if (offset < 0 || offset + 224 > sidebar.clientHeight) {
    sidebar.scrollTop += offset - 8
  }
}

const toggleHospExpand = (id) => {
  if (hospExpanded.value.has(id)) {
    hospExpanded.value.delete(id)
    if (directoryOnly.value && focusedHospital.value?.id === id) focusedHospital.value = null
  } else {
    cancelPendingMapFit()
    hospExpanded.value.add(id)
    if (!directoryOnly.value) nextTick(() => revealContact(id))
    if (mapOnly) showDirectory.value = false
    focusedHospital.value = HOSPITAL_DATA.value.find((h) => h.id === id) || null
    mapFocusSequence.value++
  }
  hospExpanded.value = new Set(hospExpanded.value)
}

const isHospExpanded = (id) => hospExpanded.value.has(id)

const hospAvailableCities = computed(() => new Set(HOSPITAL_DATA.value.map((h) => h.city)))

const hospDistricts = computed(() => {
  if (hospCity.value === 'all') return []
  const set = new Set(
    HOSPITAL_DATA.value.filter((h) => h.city === hospCity.value).map((h) => h.district)
  )
  return Array.from(set).sort()
})

const favoriteStorageError = useState('hospital-favorite-storage-error', () => false)
const hasHospitalLocation = (hospital) => preciseMapHospitals([hospital]).length > 0
const regionHospitals = computed(() =>
  HOSPITAL_DATA.value.filter(
    (h) =>
      (hospCity.value === 'all' || h.city === hospCity.value) &&
      (hospDistrict.value === 'all' || h.district === hospDistrict.value) &&
      (!savedOnly.value || store.hospWishlist.includes(h.id))
  )
)
const hospFiltered = computed(() => rankHospitalMatches(regionHospitals.value, appliedQuery.value))
const searchSuggestions = computed(() =>
  hospQuery.value.trim()
    ? rankHospitalMatches(regionHospitals.value, hospQuery.value)
        .slice(0, 6)
        .map((h) => ({
          value: h.name,
          label: [h.city, h.district, h.address].filter(Boolean).join(' ')
        }))
    : []
)

const hospWishlist = computed(() => store.hospWishlist)
watch(hospFiltered, (hospitals) => {
  if (
    focusedHospital.value &&
    !hospitals.some((hospital) => hospital.id === focusedHospital.value.id)
  ) {
    focusedHospital.value = null
  }
})

const changeCity = (val) => {
  hospCity.value = val
  hospDistrict.value = 'all'
  focusedHospital.value = null
  void beginMapSearch()
}

const focusHospital = (hospital) => {
  cancelPendingMapFit()
  focusedHospital.value = hospital
  mapFocusSequence.value++
  hospExpanded.value = new Set([hospital.id])
}
const showHospitalDetails = async (hospital) => {
  if (mapOnly) showDirectory.value = true
  searchPerformed.value = true
  focusHospital(hospital)
  await nextTick()
  const card = hospitalCards.value.find((el) => el.id === `hospital-${hospital.id}`)
  card?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
  card?.querySelector('.hosp-header-toggle')?.focus({ preventScroll: true })
}
const showHospitalOnMap = async (hospital) => {
  showDirectory.value = false
  focusHospital(hospital)
  await nextTick()
  await hospitalMap.value?.focusMap()
}

const toggleHospWishlist = (id) => {
  if (store.hospWishlist.includes(id)) {
    store.hospWishlist = store.hospWishlist.filter((x) => x !== id)
  } else {
    store.hospWishlist.push(id)
  }
  if (import.meta.client) {
    try {
      localStorage.setItem('gencko_hosp_wishlist', JSON.stringify(store.hospWishlist))
      favoriteStorageError.value = false
    } catch {
      favoriteStorageError.value = true
    }
  }
}

const getMapLink = (h) => hospitalGoogleMapUrl(h)

const basicDirectory = computed(() =>
  basicReadingList(
    '特寵醫院名錄',
    hospFiltered.value.map((h) => ({
      label: h.name,
      href: getMapLink(h),
      detail: [h.address, h.phone].filter(Boolean).join(' · ')
    }))
  )
)

const hospUrl = 'https://www.genckobreeding.com/hospital'
const hospImg =
  'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'

const hospPublisher = { '@id': ORG_AT_ID }

// BreadcrumbList
const hospBreadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://www.genckobreeding.com/home' },
    { '@type': 'ListItem', position: 2, name: SITE_NAV_LABELS['/hospital'], item: hospUrl }
  ]
}

// [SEO] 動態地圖 Meta 與結構化資料
const siteData = computed(() => {
  const city = hospCity.value === 'all' ? '' : hospCity.value
  const dist = hospDistrict.value === 'all' ? '' : hospDistrict.value
  const locationStr = city ? `${city}${dist}` : '全台'

  const title = `${locationStr}特寵醫院查詢｜爬蟲、守宮、兩棲動物獸醫地圖`
  const shareTitle = `${locationStr} 特寵醫院查詢｜爬蟲、守宮、兩棲動物獸醫地圖`
  const desc = `${locationStr}爬蟲、守宮、兩棲動物等特殊寵物醫院名單，提供電話、地址與 Google Maps 導航。Gencko Breeding Studio 整理之全台特寵獸醫資源，協助飼主在第一時間找到專業醫療協助。`

  // 只標記名錄中有核對日期及完整名稱、地址的院所。
  const verified = hospFiltered.value.filter(
    (h) => h.name && h.address && hospitalVerifiedDate(h.verifiedAt)
  )
  const itemListLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    '@id': `${hospUrl}#hospitals`,
    name: `${locationStr}特寵醫院清單`,
    numberOfItems: verified.length,
    itemListElement: verified.map((h, index) => {
      const e164 = hospitalPhoneE164(h.phone)
      const mapUrl = getMapLink(h)
      return {
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'VeterinaryCare',
          '@id': `${hospUrl}#hospital-${h.id}`,
          name: h.name,
          ...(e164 ? { telephone: e164 } : {}),
          address: {
            '@type': 'PostalAddress',
            streetAddress: h.address,
            addressLocality: h.district,
            addressRegion: h.city,
            addressCountry: 'TW'
          },
          hasMap: mapUrl
        }
      }
    })
  }

  // WebPage 包覆
  const webPageLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': hospUrl,
    url: hospUrl,
    name: title,
    inLanguage: 'zh-TW',
    isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
    primaryImageOfPage: { '@type': 'ImageObject', url: hospImg },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1']
    },
    publisher: hospPublisher,
    about: [
      { '@type': 'Thing', name: '爬蟲特寵醫療' },
      { '@type': 'Taxon', name: 'Eublepharis macularius', alternateName: '豹紋守宮' },
      { '@type': 'Taxon', name: 'Hemitheconyx caudicinctus', alternateName: '肥尾守宮' }
    ],
    mainEntity: itemListLd
  }

  return {
    title,
    shareTitle,
    desc,
    script: [
      { type: 'application/ld+json', innerHTML: serializeJsonLd(webPageLd) },
      { type: 'application/ld+json', innerHTML: serializeJsonLd(hospBreadcrumbLd) }
    ]
  }
})

useHead({
  title: computed(() => (mapOnly ? '特寵醫院 3D 地圖｜GENCKO' : siteData.value.title)),
  meta: [
    { name: 'description', content: computed(() => siteData.value.desc) },
    {
      name: 'keywords',
      content:
        '特寵醫院, 特殊寵物醫院, 爬蟲獸醫, 守宮獸醫, 兩棲動物醫院, 豹紋守宮醫院, 肥尾守宮醫院, 守宮急診'
    },
    // Open Graph
    { property: 'og:title', content: computed(() => siteData.value.shareTitle) },
    { property: 'og:description', content: computed(() => siteData.value.desc) },
    { property: 'og:image', content: hospImg },
    { property: 'og:image:alt', content: '全台特寵醫院查詢 - Gencko Breeding Studio' },
    { property: 'og:url', content: hospUrl },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: computed(() => siteData.value.shareTitle) },
    { name: 'twitter:description', content: computed(() => siteData.value.desc) },
    { name: 'twitter:image', content: hospImg }
  ],
  link: [{ rel: 'canonical', href: hospUrl }],
  script: computed(() => siteData.value.script)
})
</script>

<template>
  <div
    class="site-document-page hosp-page-wrapper directory"
    data-scroll-page="/hospital"
    :data-scroll-ready="viewportReady && hospitalsStatus !== 'pending'"
  >
    <header class="directory-head">
      <div>
        <p class="directory-label">GENCKO　/　CARE DIRECTORY</p>
        <h1>特寵醫院查詢</h1>
      </div>
      <dl v-if="HOSPITAL_DATA.length" class="coverage">
        <div>
          <dt>收錄院所</dt>
          <dd>{{ HOSPITAL_DATA.length }}</dd>
        </div>
        <div>
          <dt>涵蓋縣市</dt>
          <dd>{{ hospAvailableCities.size }}</dd>
        </div>
        <div>
          <dt>已收藏</dt>
          <dd>{{ hospWishlist.length }}</dd>
        </div>
      </dl>
    </header>
    <p class="phone-note">
      <strong>出發前先致電</strong>
      <span>
        院所資料不是即時門診資訊。請先致電確認爬蟲收診、值班醫師與看診時間，緊急狀況請直接聯絡院所。
      </span>
    </p>
    <component
      :is="mapOnly ? 'dialog' : 'div'"
      ref="mapSection"
      class="hosp-map-section"
      id="hospital-mobile-map"
      :aria-label="mapOnly ? '特寵醫院 3D 地圖' : undefined"
      @cancel.prevent="showDirectory ? (showDirectory = false) : returnToDirectory()"
    >
      <nav v-if="mapOnly" class="hospital-map-toolbar" aria-label="院所地圖工具">
        <button
          type="button"
          class="btn-app btn-app--secondary btn-app--sm"
          @click="returnToDirectory"
        >
          ← 返回名錄
        </button>
        <ThemeSwitch :is-day-mode="store.isDayMode" @toggle="store.toggleTheme" />
        <button
          type="button"
          class="btn-app btn-app--primary btn-app--sm"
          :aria-expanded="showDirectory"
          @click="showDirectory = !showDirectory"
        >
          {{ showDirectory ? '回到地圖' : '搜尋與清單' }}
        </button>
      </nav>
      <LazyHospitalUnifiedMap
        v-if="viewportReady"
        :key="directoryOnly ? 'list' : 'map'"
        :directory-only="directoryOnly"
        :standalone="mapOnly"
        :show-directory="showDirectory"
        :start-place="startPlace"
        :place-link="(place) => mapLink(null, place)"
        @show-map="showDirectory = false"
        ref="hospitalMap"
        :reset-sequence="mapResetSequence"
        :selection-scope="JSON.stringify([hospCity, hospDistrict, savedOnly, appliedQuery])"
        :hospitals="HOSPITAL_DATA"
        :wishlist="hospWishlist"
        :selected="hospCity"
        :region-label="[hospCity, hospDistrict].filter((value) => value !== 'all').join(' ')"
        :visible-hospitals="hospFiltered"
        :fit-sequence="mapFitSequence"
        :query="hospQuery"
        :search-suggestions="searchSuggestions"
        :search-performed="searchPerformed"
        @search="beginMapSearch"
        :focused-hospital="focusedHospital"
        :focus-sequence="mapFocusSequence"
        @select="changeCity"
        @select-hospital="focusHospital"
        @show-details="showHospitalDetails"
        @clear-hospital="focusedHospital = null"
        @toggle-favorite="toggleHospWishlist"
        @update-query="hospQuery = $event"
        @interact="cancelPendingMapFit"
      >
        <template #filters>
          <a
            v-if="directoryOnly"
            class="btn-app btn-app--primary hosp-open-map"
            :href="mapLink(focusedHospital)"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m3 5 6-3 6 3 6-3v17l-6 3-6-3-6 3zM9 2v17m6-14v17" />
            </svg>
            開啟 3D 地圖
            <small>新分頁 ↗</small>
          </a>
          <details data-disclosure class="hosp-sidebar-filter-details" :open="!isMobile">
            <summary>
              篩選條件
              <span aria-hidden="true">
                {{ hospCity === 'all' ? '所有縣市' : hospCity }}
                {{ hospDistrict === 'all' ? '' : hospDistrict }} {{ savedOnly ? '· 收藏' : '' }} ⌄
              </span>
            </summary>
            <aside class="hosp-filter-panel hosp-sidebar-filters" aria-label="醫院篩選條件">
              <div class="hosp-filter-row">
                <div class="hosp-select-group">
                  <label class="hosp-label">區域與縣市</label>
                  <select
                    class="hosp-select"
                    :value="hospCity"
                    @change="changeCity($event.target.value)"
                    aria-label="區域與縣市"
                  >
                    <option value="all">所有縣市</option>
                    <option
                      v-if="
                        hospCity !== 'all' &&
                        !Object.values(hospitalRegions).some((cities) => cities.includes(hospCity))
                      "
                      :value="hospCity"
                    >
                      {{ hospCity }}
                    </option>
                    <optgroup
                      v-for="(cities, region) in hospitalRegions"
                      :key="region"
                      :label="region"
                    >
                      <option
                        v-for="city in cities"
                        :key="city"
                        :value="city"
                        v-show="hospAvailableCities.has(city)"
                      >
                        {{ city }}
                      </option>
                    </optgroup>
                  </select>
                  <div class="hosp-select-icon">▼</div>
                </div>
                <div class="hosp-select-group">
                  <label class="hosp-label">行政區</label>
                  <select
                    class="hosp-select"
                    v-model="hospDistrict"
                    @change="beginMapSearch"
                    :disabled="hospCity === 'all'"
                    aria-label="行政區"
                  >
                    <option value="all">所有區域</option>
                    <option v-for="d in hospDistricts" :key="d" :value="d">{{ d }}</option>
                  </select>
                  <div class="hosp-select-icon">▼</div>
                </div>
              </div>

              <div class="hosp-filter-actions">
                <label>
                  <input
                    class="ui-check"
                    type="checkbox"
                    v-model="savedOnly"
                    @change="beginMapSearch"
                  />
                  只看收藏（{{ hospWishlist.length }}）
                </label>
                <button
                  class="btn-app btn-app--text btn-app--sm"
                  type="button"
                  @click="clearFilters"
                >
                  清除篩選
                </button>
              </div>
              <div class="hosp-alert-box">
                <span class="icon">i</span>
                <div class="text-content" role="status" aria-live="polite">
                  <strong>
                    {{ favoriteStorageError ? '暫時無法儲存收藏' : '收藏儲存在這台裝置' }}
                  </strong>
                  <span>
                    {{
                      favoriteStorageError
                        ? '目前收藏僅保留於本次瀏覽；重新整理後可能不會保留。'
                        : '清除瀏覽器資料或更換裝置後，收藏紀錄不會保留。'
                    }}
                  </span>
                </div>
              </div>

              <div class="hosp-count-row" aria-live="polite">
                <span v-if="hospitalsVerifiedDate" class="hosp-verified">
                  最近一筆確認
                  {{
                    hospitalsVerifiedDate
                  }}；各院所確認日不同，日期較早或未提供的資料需重新致電確認。
                </span>
              </div>
              <button
                class="btn-app btn-app--secondary btn-app--sm"
                v-if="hospitalsError"
                type="button"
                @click="refreshHospitals()"
              >
                重新載入院所
              </button>
            </aside>
          </details>
        </template>
        <template #results="{ hospitals: resultHospitals }">
          <div class="hosp-sidebar-directory">
            <section class="hosp-list-panel" aria-label="特寵醫院清單">
              <div class="hosp-list-heading">
                <span>院所清單</span>
                <strong>點選查看聯絡方式</strong>
              </div>

              <!-- Hospital List -->
              <div class="hosp-list">
                <div v-if="hospitalsStatus === 'pending'" class="hosp-empty" role="status">
                  {{ HOSPITAL_DATA.length ? '正在更新醫院名錄…' : '正在載入醫院名錄…' }}
                </div>
                <div v-else-if="hospitalsError" class="hosp-empty" role="alert">
                  <p>
                    {{
                      HOSPITAL_DATA.length
                        ? `名錄更新失敗，暫時顯示上次載入的資料（取得時間：${hospitalLoadedTime(directoryLoadedAt)}）。請稍後重試更新。`
                        : '醫院名錄暫時無法載入，請稍後重試。'
                    }}
                  </p>
                  <button
                    class="btn-app btn-app--secondary btn-app--sm"
                    type="button"
                    @click="refreshHospitals()"
                  >
                    重新載入
                  </button>
                </div>
                <div v-else-if="!HOSPITAL_DATA.length" class="hosp-empty">目前尚未收錄院所。</div>
                <div v-else-if="resultHospitals.length === 0" class="hosp-empty">
                  <p>
                    {{
                      hospCity !== 'all'
                        ? `${[hospCity, hospDistrict].filter((value) => value !== 'all').join(' ')}內沒有符合目前條件的院所，可調整關鍵字或篩選。`
                        : !hospFiltered.length
                          ? '沒有符合目前條件的院所，可調整關鍵字或篩選。'
                          : '目前畫面內沒有符合的院所，可縮小地圖或調整篩選。'
                    }}
                  </p>
                  <button
                    class="btn-app btn-app--secondary btn-app--sm"
                    type="button"
                    @click="clearFilters"
                  >
                    清除篩選
                  </button>
                </div>

                <article
                  v-for="h in resultHospitals"
                  :key="h.id"
                  :id="`hospital-${h.id}`"
                  ref="hospitalCards"
                  class="hosp-card"
                  :class="{
                    expanded: isHospExpanded(h.id),
                    selected: focusedHospital?.id === h.id
                  }"
                >
                  <div class="hosp-header">
                    <button
                      type="button"
                      class="hosp-header-toggle ui-press ui-compact"
                      :aria-expanded="isHospExpanded(h.id)"
                      :aria-current="focusedHospital?.id === h.id ? 'true' : undefined"
                      :aria-controls="`hosp-details-${h.id}`"
                      @click="toggleHospExpand(h.id)"
                    >
                      <h3 class="hosp-name">{{ h.name }}</h3>
                      <div class="hosp-header-right">
                        <span class="hosp-tag">{{ h.city }} {{ h.district }}</span>
                        <span v-if="!isHospExpanded(h.id)" class="directory-number">
                          {{ hospitalPhone(h.phone).number || '尚未提供電話' }}
                        </span>
                        <span
                          class="hosp-toggle-icon"
                          :class="{ expanded: isHospExpanded(h.id) }"
                          aria-hidden="true"
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 16 16"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M3 6l5 5 5-5"
                              stroke="currentColor"
                              stroke-width="1.8"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            />
                          </svg>
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      class="hosp-fav-btn ui-press ui-compact"
                      :class="{ active: hospWishlist.includes(h.id) }"
                      :aria-pressed="hospWishlist.includes(h.id)"
                      :aria-label="
                        hospWishlist.includes(h.id) ? `取消收藏 ${h.name}` : `收藏 ${h.name}`
                      "
                      @click="toggleHospWishlist(h.id)"
                    >
                      <svg
                        aria-hidden="true"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        stroke-width="1.8"
                        :fill="hospWishlist.includes(h.id) ? 'currentColor' : 'none'"
                      >
                        <path d="M12 21 3.6 12.7C-2 6.8 5.4-.8 12 5.8 18.6-.8 26 6.8 20.4 12.7Z" />
                      </svg>
                    </button>
                  </div>

                  <div
                    :id="`hosp-details-${h.id}`"
                    :data-expanded="isHospExpanded(h.id)"
                    :inert="!isHospExpanded(h.id)"
                    class="hosp-expansion ui-disclosure"
                    @transitionend.self="revealContact(h.id)"
                  >
                    <div class="hosp-expansion-inner">
                      <div class="hosp-details">
                        <div class="hosp-detail-row">
                          <span class="hosp-phone-label">TEL</span>
                          <span class="hosp-phone">
                            {{ hospitalPhone(h.phone).number || '尚未提供電話' }}
                          </span>
                          <span
                            v-if="hospitalPhone(h.phone).extension"
                            class="hosp-phone-extension"
                          >
                            分機 {{ hospitalPhone(h.phone).extension }}
                          </span>
                        </div>

                        <div class="contact-actions">
                          <a
                            v-if="hospitalPhone(h.phone).href"
                            :href="hospitalPhone(h.phone).href"
                            class="hosp-call-btn btn-app btn-app--primary btn-app--sm"
                            @click.stop
                          >
                            撥打電話
                          </a>
                          <a
                            v-if="directoryOnly"
                            class="hosp-map-focus btn-app btn-app--secondary btn-app--sm"
                            :href="mapLink(h)"
                            target="_blank"
                            rel="noopener noreferrer"
                            :aria-label="h.name + '，在新分頁開啟 3D 地圖'"
                          >
                            3D 地圖 ↗
                          </a>
                          <button
                            v-else
                            type="button"
                            class="hosp-map-focus btn-app btn-app--secondary btn-app--sm"
                            @click="showHospitalOnMap(h, $event)"
                          >
                            在地圖上定位 ↗
                          </button>
                        </div>
                        <p v-if="!hasHospitalLocation(h)" class="hosp-location-note">
                          此院所目前未顯示地圖定位點，請先致電確認地址與看診安排。
                        </p>
                        <a
                          :href="getMapLink(h)"
                          target="_blank"
                          class="hosp-detail-row hosp-link"
                          rel="noopener noreferrer"
                        >
                          <svg
                            class="hosp-icon"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          >
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                            <circle cx="12" cy="10" r="3"></circle>
                          </svg>
                          <span>{{ h.address }}</span>
                        </a>

                        <dl class="hosp-record-facts">
                          <template v-if="hospitalHours(h.hours)">
                            <dt>看診時間</dt>
                            <dd>{{ hospitalHours(h.hours) }}（請先致電確認）</dd>
                          </template>
                          <template v-if="!hospitalHours(h.hours)">
                            <dt>看診時間</dt>
                            <dd>尚未提供，請先致電確認</dd>
                          </template>
                          <template v-if="hospitalSpecies(h.acceptSpecies)">
                            <dt>收診物種</dt>
                            <dd>{{ hospitalSpecies(h.acceptSpecies) }}</dd>
                          </template>
                          <template v-if="h.hasEmergency === true">
                            <dt>急診資訊</dt>
                            <dd>有提供急診紀錄，出發前請致電確認</dd>
                          </template>
                          <template v-if="hospitalVerifiedDate(h.verifiedAt)">
                            <dt>資料確認</dt>
                            <dd>{{ hospitalVerifiedDate(h.verifiedAt) }}</dd>
                          </template>
                        </dl>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            </section>
          </div>
        </template>
      </LazyHospitalUnifiedMap>
      <div v-else class="hosp-map-placeholder" role="status">正在準備醫院地圖與搜尋…</div>
      <noscript v-if="basicDirectory" v-html="basicDirectory" />
      <p
        v-if="!mapOnly || hospitalsError || hospitalsStatus === 'pending'"
        class="hosp-refresh-status"
        :role="hospitalsError ? 'alert' : 'status'"
      >
        <template v-if="hospitalsStatus === 'pending'">
          正在更新院所資料，地圖暫時保留目前位置。
        </template>
        <template v-else-if="hospitalsError">
          {{
            HOSPITAL_DATA.length
              ? '院所資料更新失敗，地圖暫時顯示先前資料，請稍後重試。'
              : '醫院名錄暫時無法載入，請稍後重試。'
          }}
        </template>
      </p>
    </component>

    <section class="call-plan" aria-labelledby="call-heading">
      <div>
        <p class="directory-label">BEFORE YOU GO</p>
        <h2 id="call-heading">致電前的確認清單</h2>
        <p v-if="focusedHospital" class="call-name">
          {{ focusedHospital.name }} ·
          {{ hospitalPhone(focusedHospital.phone).number || '尚未提供電話' }}
        </p>
      </div>
      <ol>
        <li>
          <strong>確認收診</strong>
          說明守宮種類、目前狀況與發生時間。
        </li>
        <li>
          <strong>確認醫師</strong>
          詢問今天是否有能看爬蟲的醫師值班。
        </li>
        <li>
          <strong>確認到院時間</strong>
          詢問掛號方式、看診時段與院所地址。
        </li>
      </ol>
    </section>
  </div>
</template>
<style scoped>
.directory .hosp-open-map {
  display: flex;
  width: 100%;
  margin-block: 10px;
  gap: 8px;
}
.directory .hosp-open-map small {
  font-size: 13px;
}
:global(html:has(dialog#hospital-mobile-map[open])) {
  overflow: hidden;
}
.directory dialog#hospital-mobile-map {
  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  margin: 0;
  border: 0;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
    env(safe-area-inset-left);
  color: var(--txt);
  background: var(--paper);
  overflow: hidden;
}
.directory dialog#hospital-mobile-map[open] {
  display: flex;
  flex-direction: column;
}
.directory dialog#hospital-mobile-map:not([open]) {
  display: none;
}
.hospital-map-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
}
</style>

<style scoped>
.directory {
  --paper: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  color: var(--txt);
  padding-block: var(--site-page-top-space) var(--site-section-space);
  overflow-wrap: anywhere;
  line-height: 1.7;
}
.directory-head,
.coverage,
.phone-note,
.hosp-filter-actions,
.hosp-list-heading,
.hosp-header,
.hosp-header-right,
.hosp-detail-row,
.hosp-sidebar-filter-details summary {
  display: flex;
  align-items: center;
  gap: 10px;
}
.directory-head,
.hosp-list-heading,
.hosp-sidebar-filter-details summary {
  justify-content: space-between;
}
.directory-head {
  flex-wrap: wrap;
}
.directory-label,
.hosp-list-heading span,
.hosp-phone-label {
  font: 700 12px/1.6 var(--font-body-zh);
  letter-spacing: 0.13em;
  color: var(--pri);
  margin: 0;
}
.directory h1 {
  margin: 0 !important;
  line-height: var(--site-page-title-line) !important;
}
.coverage {
  gap: clamp(16px, 3vw, 60px);
  margin: 0;
}
.coverage div {
  display: flex;
  align-items: center;
  gap: 10px;
}
.coverage dt,
.hosp-list-heading strong {
  font-size: 14px;
  color: var(--txt-muted);
}
.coverage dd {
  margin: 0;
  font: 700 clamp(22px, 2vw, 38px)/1.25 var(--font-body-zh);
  color: var(--lens-ink);
  font-variant-numeric: tabular-nums;
}
.phone-note {
  margin: var(--site-stack-gap) 0;
  font-size: 15px;
}
.phone-note strong {
  color: var(--lens-ink);
  background: var(--tint);
  padding: 4px 10px;
  border-radius: 9px;
  flex: none;
}
.directory .hosp-map-section {
  grid-template-columns: minmax(0, 1fr);
  scroll-margin-top: 86px;
}
.directory .hosp-map-placeholder {
  background: var(--paper);
  border: 0;
  border-radius: 22px;
}
#main-content .directory :deep(.hospital-unified-map:not(:fullscreen) .unified-map-sidebar) {
  box-shadow: none;
  border: 0;
  background: var(--paper);
  border-radius: 20px;
  margin-block: 0;
  padding: var(--site-section-pad);
  backdrop-filter: none;
}
#main-content .directory :deep(.hospital-unified-map:not(:fullscreen) .unified-map-stage) {
  margin-left: 0;
}
#main-content .directory :deep(.hospital-unified-map:not(:fullscreen) .unified-map-body) {
  box-shadow: none;
  border-radius: 20px;
}
@media (min-width: 1024px) {
  #main-content .directory :deep(.hospital-unified-map:not(:fullscreen)) {
    grid-template-columns: clamp(360px, 31vw, 510px) minmax(0, 1fr);
    gap: var(--site-grid-gap);
  }
  .directory :deep(.unified-map-search input) {
    flex: 1 1 120px;
    min-width: 0;
  }
  .directory :deep(.unified-map-search button) {
    flex: 0 0 auto;
  }
}
@media (scripting: none) {
  .directory .hosp-map-placeholder {
    display: none;
  }
}
</style>
<style scoped>
.hosp-sidebar-filter-details summary {
  cursor: pointer;
  min-height: 44px;
  font-weight: 700;
  font-size: 15px;
}
.hosp-sidebar-filter-details summary span {
  font-weight: 500;
  color: var(--txt-muted);
  font-size: 13px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .hosp-sidebar-filter-details > summary {
    display: none;
  }
}
.hosp-filter-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 4px 0 0;
}
.hosp-select-group {
  position: relative;
  min-width: 0;
}
.hosp-label {
  display: block;
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 4px;
}
.hosp-select {
  display: block;
  width: 100%;
  min-height: 44px;
  background: var(--card-bg-solid);
  color: var(--txt);
  border: 1px solid var(--bd);
  border-radius: 12px;
  font: inherit;
  font-size: 16px;
  padding: 6px 25px 6px 10px;
  appearance: none;
}
.hosp-select:disabled {
  opacity: 0.6;
}
.hosp-select-icon {
  position: absolute;
  right: 12px;
  bottom: 14px;
  pointer-events: none;
  font-size: 10px;
}
.hosp-filter-actions {
  justify-content: space-between;
  flex-wrap: wrap;
  font-size: 14px;
  gap: 4px;
}
.hosp-filter-actions label {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  cursor: pointer;
}
.hosp-alert-box,
.hosp-count-row {
  display: flex;
  gap: 6px;
  font-size: 12px;
  color: var(--txt-muted);
  line-height: 1.6;
  margin: 2px 0;
}
.hosp-alert-box .icon {
  display: none;
}
.hosp-alert-box strong {
  color: var(--txt);
  margin-right: 6px;
}
.hosp-count-row:empty {
  display: none;
}
</style>
<style scoped>
.hosp-list-heading {
  margin: 0 0 4px;
  gap: 4px;
}
.hosp-list-heading strong {
  font-weight: 500;
  font-size: 12px;
}
.hosp-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
}
#main-content .directory .hosp-card {
  min-width: 0;
  background: var(--card-bg-solid);
  border: 1px solid transparent;
  border-radius: 16px;
  box-shadow: none;
  padding: 0 12px;
  margin: 0;
  scroll-margin: 10px;
}
#main-content .directory .hosp-card.selected {
  border-color: var(--pri);
}
.hosp-header-toggle {
  display: grid;
  flex: 1;
  gap: 3px;
  min-height: 54px;
  min-width: 0;
  text-align: left;
  padding: 6px 0;
  background: transparent;
  border: none;
  color: inherit;
  cursor: pointer;
}
.hosp-name {
  font: 700 16px/1.5 var(--font-body-zh);
  margin: 0;
  overflow-wrap: anywhere;
}
.hosp-header-right {
  gap: 5px;
  font-size: 13px;
  color: var(--txt-muted);
}
.hosp-toggle-icon {
  display: inline-flex;
}
.hosp-toggle-icon.expanded {
  transform: rotate(180deg);
}
.directory .hosp-header .hosp-fav-btn {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  background: transparent;
  border: 0;
  color: var(--txt-muted);
  cursor: pointer;
}
.directory .hosp-header .hosp-fav-btn.active {
  color: var(--pri);
}
.hosp-expansion-inner {
  min-height: 0;
  overflow: hidden;
}
.contact-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.hosp-details {
  padding: 8px 0;
  border-top: 1px solid var(--bd);
  font-size: 14px;
}
.hosp-detail-row {
  gap: 6px;
  margin: 4px 0;
  flex-wrap: wrap;
  color: var(--txt);
}
.hosp-link {
  min-height: var(--control-min-height);
  flex-wrap: nowrap;
  text-underline-offset: 4px;
}
.hosp-icon {
  width: 17px;
  flex: none;
  color: var(--pri);
}
.hosp-phone {
  font-size: 17px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.hosp-record-facts {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 10px;
  margin: 6px 0 0;
  border-top: 1px solid var(--bd);
  padding-top: 10px;
  line-height: 1.6;
}
.hosp-record-facts dt {
  color: var(--txt-muted);
}
.hosp-record-facts dd {
  margin: 0;
  white-space: pre-line;
}
.hosp-empty {
  padding: 8px 0;
}
</style>
<style scoped>
.call-plan,
.call-plan ol {
  display: grid;
  gap: var(--site-grid-gap);
  grid-template-columns: 1fr 3fr;
}
.call-plan {
  margin-top: var(--site-section-space);
  padding: var(--site-section-pad) 0 0;
  border-top: 1px solid var(--bd);
}
.call-plan h2 {
  font: 700 clamp(20px, 1.6vw, 32px)/1.5 var(--font-heading-zh);
  margin: 2px 0;
}
.call-name {
  font-size: 14px;
  margin: 0;
}
.call-plan ol {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
  padding: 0;
  margin: 0;
  counter-reset: call;
}
.call-plan li {
  background: var(--paper);
  padding: var(--site-section-pad);
  border-radius: 16px;
  font-size: 15px;
}
.call-plan strong {
  display: block;
  margin-bottom: 6px;
  font-size: 17px;
}
.call-plan strong::before {
  counter-increment: call;
  content: counter(call, decimal-leading-zero);
  margin-right: 10px;
  color: var(--pri);
  font-size: 14px;
}
</style>
<style scoped>
.directory-head {
  min-height: var(--site-page-heading-height);
  gap: var(--site-page-meta-gap);
}
.directory-head > div {
  display: flex;
  flex-direction: column-reverse;
  gap: 2px;
}
.directory .coverage {
  font-variant-numeric: tabular-nums;
}
.directory .phone-note {
  line-height: 1.55;
}
.directory .phone-note strong {
  font-weight: 750;
}
.directory :is(a, button, summary, select):focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 2px;
}
.directory :deep(.unified-map-search) {
  padding-bottom: 4px;
  gap: 4px;
}
.directory :deep(.unified-map-search input) {
  min-height: 44px;
}
.directory :deep(.unified-visible-count) {
  margin-top: 4px;
  padding-top: 6px;
}
.directory :deep(.unified-map-sidebar .unified-map-results) {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 0;
  gap: 4px;
}
.directory :deep(.unified-map-results > p) {
  margin: 2px 0;
}
.directory .hosp-list-heading {
  align-items: baseline;
  flex-wrap: wrap;
}
.directory .hosp-header {
  gap: 6px;
}
.directory .hosp-header-right {
  flex-wrap: wrap;
  gap: 2px 8px;
  line-height: 1.45;
}
.directory-number {
  color: var(--txt);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.hosp-toggle-icon {
  margin-inline-start: auto;
}
.directory .hosp-name {
  line-height: 1.4;
}
.directory .hosp-card.expanded .hosp-name {
  color: var(--lens-ink);
}
.directory .hosp-card.expanded .hosp-header {
  padding-block: 2px;
}
.directory .hosp-details {
  line-height: 1.55;
}
.directory .hosp-detail-row:first-child {
  margin: 0 0 8px;
}
.directory .contact-actions {
  gap: 8px;
}
.directory .contact-actions .btn-app {
  min-height: 44px;
  flex: 1 1 auto;
  padding-inline: 8px;
  white-space: normal;
}
.directory .hosp-link {
  min-height: 44px;
  overflow-wrap: anywhere;
}
.directory .hosp-link span,
.directory .hosp-record-facts dd {
  min-width: 0;
}
.hosp-record-facts dt {
  font-weight: 600;
}
.directory .hosp-location-note {
  margin: 6px 0;
  color: var(--txt-muted);
}
.directory .hosp-filter-actions .btn-app {
  min-height: 44px;
}
.directory .hosp-card:focus-within {
  outline-offset: -2px;
}
@media (min-width: 768px) and (pointer: fine) and (hover: hover) {
  .directory :deep(.hospital-unified-map:not(:fullscreen)) {
    height: clamp(390px, calc(100svh - 232px), 700px);
  }
  .directory :deep(.hospital-unified-map:not(:fullscreen) .unified-map-sidebar) {
    scrollbar-gutter: stable;
  }
  .directory :deep(.unified-map-search > div) {
    flex-wrap: nowrap;
  }
  .directory :deep(.unified-map-search input) {
    flex: 1 1 0;
  }
  .directory :deep(.unified-map-search button) {
    flex: none;
  }
}
@media (max-width: 1000px) {
  .call-plan {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .coverage div {
    gap: 6px;
  }
}
@media (max-width: 767px) {
  .directory-head > div {
    gap: 0;
  }
  .directory .coverage div {
    gap: 4px;
  }
  .directory .hosp-filter-row {
    margin: 0;
  }
  .directory .hosp-sidebar-filter-details summary {
    gap: 4px;
  }
  .directory .hosp-sidebar-filter-details summary span {
    text-align: right;
  }
  .directory :deep(.unified-map-sidebar .unified-map-search) {
    padding: 0;
    gap: 2px;
  }
  .directory :deep(.unified-visible-count) {
    margin-top: 0;
    padding-top: 3px;
  }
  .directory :deep(.unified-map-sidebar .unified-map-results) {
    margin-top: 0;
    padding-top: 2px;
  }
  .directory .hosp-header-right {
    gap: 2px 5px;
  }
  .directory .hosp-card .hosp-map-focus {
    padding-inline: 6px;
  }
  .coverage {
    width: 100%;
    justify-content: space-between;
    gap: 6px;
  }
  .coverage dt {
    font-size: 13px;
  }
  .coverage dd {
    font-size: 19px;
  }
  .phone-note {
    display: block;
    font-size: 14px;
    margin: 6px 0 8px;
  }
  .phone-note strong {
    padding: 0;
    background: none;
    margin-right: 6px;
  }
  .call-plan ol {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .call-plan li {
    padding: 14px;
  }
  .call-plan strong {
    margin: 0;
  }
  #main-content .directory :deep(.hospital-unified-map:not(:fullscreen) .unified-map-sidebar) {
    padding: 8px;
  }
  .hosp-filter-actions {
    font-size: 13px;
  }
}
</style>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .hosp-toggle-icon {
    transition: transform var(--motion-duration-ui) var(--motion-ease-out);
  }
  .hosp-card {
    transition: border-color var(--motion-duration-ui) var(--motion-ease-out);
  }
}
</style>
