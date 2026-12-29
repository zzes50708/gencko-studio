<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useMediaQuery, useOnline } from '@vueuse/core'
import type {
  Map as VectorMap,
  GeoJSONSource,
  MapMouseEvent,
  StyleSpecification,
  Marker,
  EaseToOptions,
  FitBoundsOptions,
  LngLatBoundsLike
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import HospitalMapViews from './HospitalMapViews.vue'
import { localModel } from '~/utils/hospitalLandmarkModels'
import {
  landmarkLoader,
  landmarkLayer,
  landmarkPlace,
  landmarkZoom,
  osmLink,
  nearbyPlaces,
  searchLandmarks,
  type Landmark
} from '~/utils/hospitalLandmarks'
import { useHospitalOrbit } from '~/composables/useHospitalOrbit'
import { buildingLayers, HOSPITAL_GESTURE } from '~/utils/hospitalArchitecture'
import { useMainStore } from '~/stores/useMainStore'
import { hospitalPhone } from '~/utils/hospitalPhone'
import { normalizeHospitalQuery, hospitalPixelRatio } from '~/utils/hospitalExperience'
import type { HospitalMapCameraSnapshot } from '~/composables/useHospitalMapSession'
import { preciseMapHospitals, type MapHospital } from '~/utils/hospitalMap'
import {
  HOSPITAL_MAP_STYLE,
  HOSPITAL_SOURCE,
  HOSPITAL_LAYERS,
  hospitalOverviewBounds,
  hospitalVectorStyle,
  hospitalFeatures,
  hospitalGeographicBounds,
  hospitalMapFeaturePlace,
  hospitalPlaceSearchResults,
  type HospitalMapPlace
} from '~/utils/hospitalVectorMap'

const props = defineProps<{
  directoryOnly?: boolean
  standalone?: boolean
  showDirectory?: boolean
  startPlace?: HospitalMapPlace | null
  placeLink?: (place: HospitalMapPlace) => string
  hospitals: MapHospital[]
  wishlist: (string | number)[]
  selected: string
  visibleHospitals?: MapHospital[]
  focusedHospital?: MapHospital | null
  focusSequence?: number
  fitSequence?: number
  query?: string
  resetSequence?: number
  selectionScope?: string
  searchPerformed?: boolean
  regionLabel?: string
  searchSuggestions?: { value: string; label: string }[]
}>()
const emit = defineEmits<{
  showMap: []
  select: [city: string]
  selectHospital: [hospital: MapHospital]
  showDetails: [hospital: MapHospital]
  clearHospital: []
  toggleFavorite: [id: string | number]
  updateQuery: [query: string]
  interact: []
  search: []
}>()
const compact = useMediaQuery('(max-width: 767px), (pointer: coarse), (hover: none)')
const landscape = useMediaQuery('(max-height: 520px) and (orientation: landscape)')
const sideCard = computed(() => props.standalone && landscape.value)
const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const online = useOnline()
const store = useMainStore()
const pin = ref<HTMLElement | null>(null)
const shell = ref<HTMLElement | null>(null)
const viewport = ref<HTMLElement | null>(null)
const docked = ref(false)
const orbit = useHospitalOrbit()
const awayFromHospital = ref(false)
const canvasHeight = ref(0)
let visibilityObserver: IntersectionObserver | undefined
const inView = ref(true)
const streetsPaused = ref(false)
const simulation = ref(false)
const landmarksOpen = ref(false)
const nearbyRows = shallowRef<Landmark[]>([])
const majorRows = shallowRef<Landmark[]>([])
const landmarkStatus = ref<'loading' | 'ready' | 'error'>('loading')
const landmarkDate = ref('')
const landmarkPanel = ref<HTMLElement>()
const landmarkData = landmarkLoader((rows, status, date) => {
  nearbyRows.value = rows
  landmarkStatus.value = status
  landmarkDate.value = date
})
let majorRequest: Promise<Landmark[]> | undefined
async function loadMajor() {
  if (!majorRequest)
    majorRequest = $fetch<Landmark[]>('/hospital-landmarks/major.json', { timeout: 5000, retry: 0 })
  try {
    majorRows.value = await majorRequest
  } catch {
    majorRequest = undefined
  }
  return majorRows.value
}
const streetView = computed(
  () =>
    ready.value &&
    !failed.value &&
    !reduceMotion.value &&
    metrics.value.zoom >= 16 &&
    metrics.value.pitch > 0
)
const sidebar = ref<HTMLElement | null>(null)
const composing = ref(false)
const searchInput = ref<HTMLInputElement | null>(null)
const hospitalDetails = ref<HTMLElement | null>(null)
const placeDetails = ref<HTMLElement | null>(null)
const sharedDetails = ref<HTMLElement | null>(null)
const resultsPanel = ref<HTMLElement | null>(null)
const retryButton = ref<HTMLButtonElement | null>(null)
const ready = ref(false),
  failed = ref(false),
  recovering = ref(false),
  loading = ref(true),
  tileError = ref(false)
const locationError = ref('')
const localHospital = shallowRef<MapHospital | null>(null)
const selectedPlace = shallowRef<HospitalMapPlace | null>(null)
const sharedHospitals = shallowRef<MapHospital[]>([])
// 已有畫面或替代名錄時就顯示對應院所，不能因搜尋旗標尚未設定而留下空白。
const resultsVisible = computed(
  () => props.directoryOnly || !!props.searchPerformed || ready.value || failed.value
)
const places = shallowRef<HospitalMapPlace[]>([])
const placeLoading = ref(false),
  placeError = ref(false),
  placesSearched = ref(false)
const metrics = ref({
  zoom: 6,
  pitch: 24,
  bearing: 0,
  longitude: 120.96,
  latitude: 23.75,
  paddingLeft: 0,
  paddingRight: 0,
  buildings: 0,
  roads: 0,
  loaded: false
})
const query = computed({ get: () => props.query || '', set: (value) => emit('updateQuery', value) })
const model = computed(() => {
  const view = metrics.value
  if (!ready.value || failed.value || reduceMotion.value || view.pitch < 1) return
  return localModel(view.longitude, view.latitude, view.zoom)
})
const shown = computed(() => props.visibleHospitals || props.hospitals)
const precise = computed(() => preciseMapHospitals(shown.value))
const viewportHospitals = shallowRef<MapHospital[]>([])
const hasRegionFilter = computed(() => props.selected !== 'all')
const listedHospitals = computed(() =>
  props.directoryOnly || props.standalone || failed.value || hasRegionFilter.value
    ? shown.value
    : viewportHospitals.value
)
let viewportRevision = 0
let hospitalEcho: string | undefined
let lastSource: GeoJSONSource | undefined
let lastSourceData = ''
const placeCache = new Map<string, HospitalMapPlace[]>()
const clusterMembers = new Map<number, string[]>()
let pendingPlaceKey = ''
async function syncViewportHospitals() {
  const currentMap = map
  if (!currentMap || !ready.value || (props.standalone && !props.showDirectory)) return
  const revision = ++viewportRevision
  const source = currentMap.getSource(HOSPITAL_SOURCE) as GeoJSONSource | undefined
  if (!source || !currentMap.isSourceLoaded(HOSPITAL_SOURCE)) return
  const features = currentMap.queryRenderedFeatures(undefined, {
    layers: ['gencko-points', 'gencko-clusters']
  })
  const ids = new Set<string>()
  const clusters = new Set<number>()
  for (const feature of features) {
    if (feature.properties?.cluster_id !== undefined)
      clusters.add(Number(feature.properties.cluster_id))
    else if (feature.properties?.id !== undefined) ids.add(String(feature.properties.id))
  }
  try {
    // 群聚編號由目前的 GeoJSON 來源決定，平移時可以沿用已確認的成員。
    const missing = [...clusters].filter((id) => !clusterMembers.has(id))
    const leaves = await Promise.all(
      missing.map((id) => source.getClusterLeaves(id, shown.value.length, 0))
    )
    if (disposed || map !== currentMap || revision !== viewportRevision) return
    leaves.forEach((group, index) =>
      clusterMembers.set(
        missing[index],
        group.map((feature) => String(feature.properties?.id))
      )
    )
    for (const id of clusters) for (const member of clusterMembers.get(id) ?? []) ids.add(member)
    const visible = shown.value.filter((h) => ids.has(String(h.id)))
    if (
      visible.length !== viewportHospitals.value.length ||
      visible.some((h, i) => h !== viewportHospitals.value[i])
    ) {
      const sidebarTop = sidebar.value?.getBoundingClientRect().top || 0
      const oldAnchor = Array.from(
        sidebar.value?.querySelectorAll<HTMLElement>('.hosp-card') || []
      ).find((el) => el.getBoundingClientRect().bottom > sidebarTop)
      const oldTop = oldAnchor?.getBoundingClientRect().top
      viewportHospitals.value = visible
      await nextTick()
      if (revision === viewportRevision && sidebar.value && oldAnchor && oldTop !== undefined) {
        const anchor = Array.from(sidebar.value.querySelectorAll<HTMLElement>('.hosp-card')).find(
          (el) => el.id === oldAnchor.id
        )
        if (anchor) sidebar.value.scrollTop += anchor.getBoundingClientRect().top - oldTop
      }
    }
  } catch {
    // 圖資或資料更新後舊群聚已失效，等下一個 idle 重新核對，不寫入過期清單。
  }
}
const session = useHospitalMapSession()
const sessionSignature = computed(() =>
  JSON.stringify([
    props.selectionScope || props.selected,
    props.query || '',
    shown.value.map((h) => String(h.id)).sort()
  ])
)
const selectedPhone = computed(() => hospitalPhone(localHospital.value?.phone))
const streetZoom = 16.5
const locatedHospital = computed(() =>
  localHospital.value ? preciseMapHospitals([localHospital.value])[0] : undefined
)
const landmarkAnchor = computed(() => (awayFromHospital.value ? undefined : locatedHospital.value))
const nearby = computed(() => {
  if (!landmarksOpen.value || metrics.value.zoom < 12) return []
  const h = landmarkAnchor.value
  return nearbyPlaces(
    nearbyRows.value,
    h ? { longitude: h.longitude!, latitude: h.latitude! } : metrics.value
  )
})
const featured = computed(() =>
  ['w1159328965', 'w1052759757', 'n4449245395', 'n257398161', 'w34170948', 'n5659925908'].flatMap(
    (id) => majorRows.value.filter((row) => row[0] === id).map(landmarkPlace)
  )
)
const relativeHint = ref('')
function retryLandmarks() {
  landmarkData.reset()
  if (map) void landmarkData.refresh(map)
}
function toggleSimulation() {
  simulation.value = !simulation.value
  streetsPaused.value = false
  landmarksOpen.value = false
}
function toggleLandmarks() {
  landmarksOpen.value = !landmarksOpen.value
  if (!landmarksOpen.value) return
  orbit.stop()
  void loadMajor()
  if (map) void landmarkData.refresh(map)
  void nextTick(() => landmarkPanel.value?.focus({ preventScroll: true }))
}
function visitLandmark(place: HospitalMapPlace, event: MouseEvent, relation = '') {
  const from = landmarkAnchor.value?.name || '原地圖中心'
  landmarksOpen.value = false
  void choosePlace(place, event)
  relativeHint.value = relation ? from + ' · ' + relation + '（直線）' : ''
}
const pinnedHospital = computed(() =>
  ready.value && !failed.value && metrics.value.zoom >= 16 ? locatedHospital.value : undefined
)
const cameraAction = computed(() => {
  if (!locatedHospital.value || sharedHospitals.value.length) return null
  if (orbit.active.value) return 'stop'
  if (awayFromHospital.value) return 'return'
  if (!reduceMotion.value && pinnedHospital.value && metrics.value.pitch >= 1) return 'orbit'
  return null
})
let map: VectorMap | undefined,
  library: typeof import('maplibre-gl') | undefined,
  marker: Marker | undefined
let disposed = false,
  styleController: AbortController | undefined,
  searchController: AbortController | undefined
let initializationRevision = 0,
  searchRevision = 0,
  fitRevision = 0,
  recoveryTimer: ReturnType<typeof setTimeout> | undefined
let resizeObserver: ResizeObserver | undefined,
  lastMetrics = 0
let style: StyleSpecification | undefined
let baseStyle: StyleSpecification | undefined
let nightStyle = false
let selectedMarker: Marker | undefined
let flat = false
// 使用獨立於群聚的選取標記，同址院所也能辨別目前查詢的位置。
watch(pinnedHospital, (hospital) => {
  selectedMarker?.remove()
  selectedMarker = undefined
  if (!library || !hospital || !pin.value || !map) return
  selectedMarker = new library.Marker({ element: pin.value, anchor: 'bottom', offset: [0, -3] })
    .setLngLat([hospital.longitude!, hospital.latitude!])
    .addTo(map)
})
let roadLayerCount = 0
let placeLayerIds: string[] = []
let retryCamera: HospitalMapCameraSnapshot | undefined
let restoreMapFocus = false
let navigationIntent = 0
let geolocationIntent: number | null = null
let cameraBeforeStaleGeolocation: HospitalMapCameraSnapshot | undefined
let navigationTarget: EaseToOptions | undefined
let detailTimer: ReturnType<typeof setTimeout> | undefined
const duration = () =>
  reduceMotion.value || !shell.value
    ? 0
    : parseFloat(getComputedStyle(shell.value).getPropertyValue('--motion-duration-scene')) || 0
const streetPitch = () => (flat ? 0 : compact.value ? 48 : 55)
// 絕對留白明確指定四邊，避免數值型設定未套用至目前相機。
const uniformPadding = (value: number) => ({ top: value, bottom: value, left: value, right: value })

function userInteraction() {
  orbit.stop()
  viewportRevision++
  navigationIntent++
  navigationTarget = undefined
  retryCamera = undefined
  fitRevision++
  emit('interact')
}
function mapControlClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) return
  if (!event.target.closest('.maplibregl-ctrl-geolocate')) {
    if (
      event.target.closest(
        '.maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out, .maplibregl-ctrl-compass'
      )
    )
      userInteraction()
    return
  }
  userInteraction()
  geolocationIntent = navigationIntent
  cameraBeforeStaleGeolocation = undefined
}
function manualMapInput(event: Event) {
  landmarksOpen.value = false
  if (event.target instanceof HTMLCanvasElement) userInteraction()
}
function checkHospitalCenter() {
  const hospital = locatedHospital.value
  if (!map || !hospital) return
  // 以目前取景的視覺中心判斷，扣除資訊卡留白，不受倍率與傾角影響。
  const center = map.project(map.getCenter())
  const pinPoint = map.project([hospital.longitude!, hospital.latitude!])
  awayFromHospital.value = map.getZoom() < 16 || center.dist(pinPoint) > 16
}
function runCameraAction() {
  const hospital = locatedHospital.value
  if (!hospital || !map) return
  const action = cameraAction.value
  userInteraction()
  if (action === 'return') focusHospital(hospital)
  if (action === 'orbit') orbit.start(map)
}
watch(reduceMotion, (reduced) => {
  if (reduced) orbit.stop()
})
function updateHospitals() {
  viewportRevision++
  fitRevision++
  const source = map?.getSource(HOSPITAL_SOURCE) as GeoJSONSource | undefined
  if (!source) return
  const data = hospitalFeatures(shown.value, props.wishlist, localHospital.value?.id)
  const signature = JSON.stringify(data)
  if (source !== lastSource || signature !== lastSourceData) {
    clusterMembers.clear()
    lastSource = source
    lastSourceData = signature
    void source.setData(data)
  }
}
function cameraSnapshot(): HospitalMapCameraSnapshot | undefined {
  const padding = map?.getPadding()
  return map
    ? {
        center: map.getCenter().toArray() as [number, number],
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
        padding: {
          top: padding?.top ?? 0,
          bottom: padding?.bottom ?? 0,
          left: padding?.left ?? 0,
          right: padding?.right ?? 0
        }
      }
    : undefined
}
// 保存操作的最終視角；定位回傳時，動畫可能尚未抵達目的地。
function easeCamera(options: EaseToOptions) {
  navigationTarget = { ...cameraSnapshot(), ...options }
  map?.easeTo(options)
}
function changeView(tilted: boolean) {
  if (!map) return
  userInteraction()
  map.stop()
  if (tilted) setFlatView(false)
  easeCamera({
    pitch: !tilted ? 0 : map.getZoom() < 14 ? 36 : streetPitch(),
    duration: duration()
  })
}
function rotateView() {
  if (!map) return
  const bearing = navigationTarget?.bearing ?? map.getBearing()
  userInteraction()
  easeCamera({ bearing: bearing + 45, duration: duration() })
}
function syncPitch() {
  if (map) setFlatView(map.getPitch() < 1)
}
function setFlatView(value: boolean) {
  if (!map) return
  flat = value
  const visibility = flat ? 'none' : 'visible'
  for (const id of buildingLayers) {
    if (map.getLayer(id) && (map.getLayoutProperty(id, 'visibility') ?? 'visible') !== visibility)
      map.setLayoutProperty(id, 'visibility', visibility)
  }
}

// 只更新有差異的繪製屬性，保留圖磚、群聚來源、選取與當前鏡頭。
function syncTheme() {
  const night = !store.isDayMode
  if (!map || !baseStyle || !style || !ready.value || nightStyle === night) return
  nightStyle = night
  const next = hospitalVectorStyle(baseStyle, nightStyle)
  if (next.light) map.setLight(next.light)
  for (const [index, layer] of next.layers.entries()) {
    const previous = style.layers[index]?.paint
    if (!layer.paint || !previous || !map.getLayer(layer.id)) continue
    for (const [key, value] of Object.entries(layer.paint)) {
      if (JSON.stringify(Reflect.get(previous, key)) === JSON.stringify(value)) continue
      map.setPaintProperty(layer.id, key as Parameters<VectorMap['setPaintProperty']>[1], value)
    }
  }
  style = next
  map.setPaintProperty(
    'gencko-hospital-names',
    'text-color',
    store.isDayMode ? '#77300c' : '#ffe2ba'
  )
  map.setPaintProperty(
    'gencko-hospital-names',
    'text-halo-color',
    store.isDayMode ? '#fff' : '#171d26'
  )
}
watch(() => store.isDayMode, syncTheme)
function fitCamera(bounds: LngLatBoundsLike, options: FitBoundsOptions) {
  if (!map) return
  const target = map.cameraForBounds(bounds, options)
  navigationTarget = target ? { ...cameraSnapshot(), ...target, ...options } : undefined
  map.fitBounds(bounds, options)
}
// 離開畫面時完成明確的定位操作，避免只保存動畫中途的視角。
// 手動拖曳已由 userInteraction 清除目標，因此仍保留使用者選定的位置。
function settleNavigation() {
  if (map?.isMoving() && navigationTarget) {
    const padding = navigationTarget.padding
    map.jumpTo({
      ...navigationTarget,
      padding:
        typeof padding === 'number'
          ? { top: padding, bottom: padding, left: padding, right: padding }
          : padding
    })
  }
}
function currentPixelRatio() {
  return hospitalPixelRatio(
    window.devicePixelRatio,
    compact.value,
    navigator.hardwareConcurrency,
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  )
}
function adaptivePadding() {
  const padding = uniformPadding(30)
  if (!localHospital.value && !selectedPlace.value && !sharedHospitals.value.length) return padding
  if (sideCard.value) {
    padding.left = Math.min(295, Math.round((viewport.value?.clientWidth || 0) * 0.36) + 20)
    padding.right = 60
    padding.top = 65
  } else if (docked.value) {
    padding.top = 70
    padding.bottom = Math.min(264, Math.round((viewport.value?.clientHeight || 0) * 0.42))
    if ((selectedPlace.value?.height || 0) > 100)
      padding.top = padding.bottom + Math.min(54, canvasHeight.value * 0.06)
  } else if (!compact.value) padding.left = 320
  return padding
}
function resizeMap() {
  if (!map || !viewport.value) return
  orbit.stop()
  canvasHeight.value = viewport.value.clientHeight
  const overlay = props.standalone || !compact.value || document.fullscreenElement === shell.value
  docked.value = overlay && (compact.value || viewport.value.clientWidth < 600)
  map.resize()
  if (localHospital.value || selectedPlace.value || sharedHospitals.value.length)
    map.setPadding(adaptivePadding())
}
function syncPlaceMarker() {
  marker?.remove()
  marker = undefined
  const place = selectedPlace.value
  if (library && map && place) {
    marker = new library.Marker({ color: '#b83923' })
      .setLngLat([place.longitude, place.latitude])
      .addTo(map)
    marker.getElement().setAttribute('aria-label', place.name)
    marker.getElement().title = place.name
  }
}
function overview(animation: number) {
  fitCamera(hospitalOverviewBounds(props.hospitals), {
    absolutePadding: true,
    padding: compact.value ? { top: 66, bottom: 42, left: 16, right: 58 } : uniformPadding(48),
    pitch: flat ? 0 : 24,
    bearing: 0,
    duration: animation,
    maxZoom: 7.5
  })
}
function resetView() {
  userInteraction()
  closeDetails()
  overview(duration())
}
function fitResults() {
  orbit.stop()
  navigationIntent++
  navigationTarget = undefined
  retryCamera = undefined
  const bounds = hospitalGeographicBounds(shown.value)
  if (!bounds || !map) return
  map.stop()
  const points = precise.value
  if (points.length === 1) focusHospital(points[0]!)
  else
    fitCamera(bounds, {
      absolutePadding: true,
      padding: compact.value
        ? uniformPadding(40)
        : {
            top: 55,
            bottom: 55,
            left: localHospital.value ? 320 : 55,
            right: 55
          },
      maxZoom: 16.5,
      pitch: flat ? 0 : 28,
      bearing: 0,
      duration: duration()
    })
}
function focusHospital(hospital: MapHospital, immediate = false) {
  orbit.stop()
  awayFromHospital.value = false
  navigationIntent++
  retryCamera = undefined
  localHospital.value = hospital
  selectedPlace.value = null
  sharedHospitals.value = []
  marker?.remove()
  updateHospitals()
  if (map && preciseMapHospitals([hospital]).length)
    easeCamera({
      center: [hospital.longitude!, hospital.latitude!],
      zoom: Math.max(streetZoom, Math.min(map.getZoom(), 18)),
      pitch: streetPitch(),
      bearing: !flat && map.getZoom() < 14 && !map.getBearing() ? -24 : map.getBearing(),
      padding: adaptivePadding(),
      duration: immediate ? 0 : duration()
    })
}
async function chooseHospital(hospital: MapHospital, event?: MouseEvent) {
  userInteraction()
  focusHospital(hospital)
  hospitalEcho = String(hospital.id)
  emit('selectHospital', hospital)
  void nextTick(() => {
    hospitalEcho = undefined
  })
  if (event?.detail === 0) {
    await nextTick()
    hospitalDetails.value
      ?.querySelector<HTMLButtonElement>('button')
      ?.focus({ preventScroll: true })
  }
}
function closeDetails() {
  relativeHint.value = ''
  landmarksOpen.value = false
  orbit.stop()
  awayFromHospital.value = false
  const hadHospitalSelection = !!localHospital.value
  localHospital.value = null
  selectedPlace.value = null
  sharedHospitals.value = []
  marker?.remove()
  if (map && ready.value) map.setPadding(adaptivePadding())
  emit('clearHospital')
  if (hadHospitalSelection) updateHospitals()
  else {
    // 沒有院所選取樣式要移除時，僅取消舊查詢，不重建相同的群聚資料。
    viewportRevision++
    fitRevision++
  }
}
async function searchHospitalAddress() {
  const address = localHospital.value?.address || localHospital.value?.name || ''
  closeDetails()
  query.value = address
  await nextTick()
  await searchPlaces(address)
}
function mapKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && landmarksOpen.value) {
    event.preventDefault()
    landmarksOpen.value = false
    map?.getCanvas().focus({ preventScroll: true })
    return
  }
  if (event.key === 'Escape' && orbit.active.value) {
    event.preventDefault()
    orbit.stop()
    return
  }
  // 動畫銜接時不一定再次觸發 movestart，直接以使用者輸入確認最新意圖。
  if (
    event.target instanceof HTMLCanvasElement &&
    !event.isComposing &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_'].includes(event.key)
  )
    userInteraction()
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  const target = event.target as Node | null
  const canvas = event.target instanceof HTMLCanvasElement
  if (event.key === 'Home' && canvas) {
    event.preventDefault()
    resetView()
  }
  if (
    event.key === 'Escape' &&
    (canvas ||
      hospitalDetails.value?.contains(target) ||
      placeDetails.value?.contains(target) ||
      sharedDetails.value?.contains(target) ||
      resultsPanel.value?.contains(target))
  ) {
    event.preventDefault()
    void dismissDetails()
  }
}
function canRestoreFocus() {
  const active = document.activeElement
  return (
    active === document.body ||
    active === retryButton.value ||
    viewport.value?.contains(active) ||
    hospitalDetails.value?.contains(active) ||
    placeDetails.value?.contains(active) ||
    sharedDetails.value?.contains(active) ||
    resultsPanel.value?.contains(active)
  )
}
async function restoreFocusWhenReady() {
  if (!restoreMapFocus) return
  await nextTick()
  if (!disposed && ready.value && canRestoreFocus()) map?.getCanvas().focus({ preventScroll: true })
  restoreMapFocus = false
}
async function dismissDetails() {
  closeDetails()
  await nextTick()
  map?.getCanvas().focus({ preventScroll: true })
}
async function clearSearch() {
  query.value = ''
  if (props.searchPerformed) emit('search')
  places.value = []
  placesSearched.value = false
  await nextTick()
  searchInput.value?.focus({ preventScroll: true })
}
async function searchPlaces(value = query.value) {
  if (composing.value) return
  emit('search')
  const q = normalizeHospitalQuery(value)
  const city = props.selected === 'all' ? '' : props.selected
  const key = JSON.stringify([city, q.toLocaleLowerCase('zh-TW')])
  if (placeLoading.value && pendingPlaceKey === key) return
  closeDetails()
  searchController?.abort()
  const revision = ++searchRevision
  placeError.value = false
  places.value = []
  if (q.length < 2 || !online.value) {
    placesSearched.value = false
    placeLoading.value = false
    return
  }
  placesSearched.value = true
  const cached = placeCache.get(key)
  if (cached) {
    places.value = cached
    placeLoading.value = false
    return
  }
  const controller = new AbortController()
  searchController = controller
  pendingPlaceKey = key
  placeLoading.value = true
  let matched: HospitalMapPlace[] = []
  try {
    if (!city) {
      matched = searchLandmarks([...(await loadMajor()), ...nearbyRows.value], q)
      if (disposed || controller.signal.aborted || revision !== searchRevision) return
      places.value = matched
    }
    const result = await $fetch<unknown>('/api/hospital-place-search', {
      query: { q, ...(city ? { city } : {}) },
      signal: controller.signal,
      timeout: 9000,
      retry: 0
    })
    if (disposed || revision !== searchRevision) return
    const parsed = hospitalPlaceSearchResults(result)
    if (!parsed) throw new Error('Invalid place search response')
    places.value = [
      ...matched,
      ...parsed.filter(
        (p) =>
          !matched.some(
            (m) =>
              m.name === p.name &&
              Math.hypot(m.latitude - p.latitude, m.longitude - p.longitude) < 0.001
          )
      )
    ].slice(0, 6)
    if (placeCache.size >= 30) placeCache.delete(placeCache.keys().next().value!)
    if (!matched.length) placeCache.set(key, parsed)
  } catch {
    if (!disposed && revision === searchRevision && !controller.signal.aborted && !matched.length)
      placeError.value = true
  } finally {
    if (revision === searchRevision) {
      placeLoading.value = false
      pendingPlaceKey = ''
    }
  }
}
async function showDirectoryDetails() {
  if (!localHospital.value) return
  await syncViewportHospitals()
  emit('showDetails', localHospital.value)
}
async function focusMap() {
  await nextTick()
  viewport.value?.scrollIntoView({
    behavior: reduceMotion.value ? 'auto' : 'smooth',
    block: 'center'
  })
  map?.getCanvas().focus({ preventScroll: true })
}
defineExpose({ focusMap })
async function choosePlace(place: HospitalMapPlace, event?: MouseEvent) {
  if (props.standalone) emit('showMap')
  userInteraction()
  closeDetails()
  selectedPlace.value = place
  easeCamera({
    center: [place.longitude, place.latitude],
    zoom: landmarkZoom(place),
    pitch: streetPitch(),
    padding: adaptivePadding(),
    duration: duration()
  })
  syncPlaceMarker()
  if (event?.detail === 0) {
    await nextTick()
    placeDetails.value?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }
}
async function handleMapClick(event: MapMouseEvent) {
  if (!map || !ready.value) return
  map.stop()
  userInteraction()
  const revision = fitRevision
  const features = map.queryRenderedFeatures(event.point, {
    layers: HOSPITAL_LAYERS.filter((id) => !!map?.getLayer(id))
  })
  const cluster = features.find((feature) => feature.properties?.cluster_id !== undefined)
  if (cluster) {
    const source = map.getSource(HOSPITAL_SOURCE) as GeoJSONSource
    try {
      const zoom = await source.getClusterExpansionZoom(Number(cluster.properties.cluster_id))
      if (disposed || revision !== fitRevision) return
      const leaves = await source.getClusterLeaves(
        Number(cluster.properties.cluster_id),
        shown.value.length,
        0
      )
      if (disposed || revision !== fitRevision) return
      const ids = new Set(leaves.map((feature) => String(feature.properties?.id)))
      const members = shown.value.filter((hospital) => ids.has(String(hospital.id)))
      const first = members[0]
      if (
        first &&
        members.every((h) => h.latitude === first.latitude && h.longitude === first.longitude)
      )
        sharedHospitals.value = members
      else if (cluster.geometry.type === 'Point')
        easeCamera({
          center: cluster.geometry.coordinates as [number, number],
          zoom: Math.min(19, zoom + 0.2),
          duration: duration()
        })
    } catch {
      /* 圖層剛更新時忽略已失效的群聚。 */
    }
    return
  }
  const points = map.getLayer('gencko-points')
    ? map.queryRenderedFeatures(
        [
          [event.point.x - (compact.value ? 16 : 8), event.point.y - (compact.value ? 16 : 8)],
          [event.point.x + (compact.value ? 16 : 8), event.point.y + (compact.value ? 16 : 8)]
        ],
        { layers: ['gencko-points'] }
      )
    : []
  const ids = new Set(
    [...features, ...points]
      .filter(
        (feature) => feature.source === HOSPITAL_SOURCE && feature.properties?.id !== undefined
      )
      .map((feature) => String(feature.properties?.id))
  )
  const hospitals = shown.value.filter((hospital) => ids.has(String(hospital.id)))
  if (hospitals.length > 1) {
    sharedHospitals.value = hospitals
    return
  }
  if (hospitals[0]) {
    void chooseHospital(hospitals[0])
    return
  }
  const feature = map
    .queryRenderedFeatures(event.point, {
      layers: placeLayerIds.filter((id) => !!map?.getLayer(id))
    })
    .find(
      (feature) =>
        !String(feature.source).startsWith('gencko-') &&
        hospitalMapFeaturePlace(feature, [event.lngLat.lng, event.lngLat.lat]) &&
        feature.layer.type === 'symbol'
    )
  const hit =
    feature?.layer.id === landmarkLayer &&
    nearbyRows.value.find((row) => row[0] === feature.properties.ref)
  const place = hit
    ? landmarkPlace(hit)
    : feature && hospitalMapFeaturePlace(feature, [event.lngLat.lng, event.lngLat.lat])
  if (place) void choosePlace(place)
}
function addHospitalLayers() {
  if (!map || map.getSource(HOSPITAL_SOURCE)) return
  map.addSource(HOSPITAL_SOURCE, {
    type: 'geojson',
    data: hospitalFeatures(shown.value, props.wishlist, localHospital.value?.id),
    cluster: true,
    clusterMaxZoom: 16,
    clusterRadius: 48
  })
  map.addLayer({
    id: 'gencko-cluster-rings',
    type: 'circle',
    source: HOSPITAL_SOURCE,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': '#b83a06',
      'circle-opacity': 0.2,
      'circle-radius': ['step', ['get', 'point_count'], 25, 10, 28, 20, 32]
    }
  })
  map.addLayer({
    id: 'gencko-clusters',
    type: 'circle',
    source: HOSPITAL_SOURCE,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': ['step', ['get', 'point_count'], '#cb490e', 10, '#bf3907', 20, '#aa2b04'],
      'circle-radius': ['step', ['get', 'point_count'], 18, 10, 21, 20, 25],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2
    }
  })
  map.addLayer({
    id: 'gencko-cluster-count',
    type: 'symbol',
    source: HOSPITAL_SOURCE,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['to-string', ['get', 'point_count_abbreviated']],
      'text-font': ['Noto Sans Bold'],
      'text-size': 14,
      'text-allow-overlap': true
    },
    paint: { 'text-color': '#ffffff' }
  })
  map.addLayer({
    id: 'gencko-points',
    type: 'circle',
    source: HOSPITAL_SOURCE,
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': [
        'case',
        ['get', 'selected'],
        '#9a2514',
        ['get', 'saved'],
        '#9d783c',
        '#b83923'
      ],
      'circle-radius': ['case', ['get', 'selected'], 6, 8],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 3
    }
  })
  map.addLayer({
    id: 'gencko-hospital-names',
    type: 'symbol',
    source: HOSPITAL_SOURCE,
    filter: ['!', ['has', 'point_count']],
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 13,
      'text-anchor': 'top',
      'text-offset': [0, 1.25],
      'text-max-width': 12,
      'text-padding': 6
    },
    paint: {
      'text-color': store.isDayMode ? '#77300c' : '#ffe2ba',
      'text-halo-color': store.isDayMode ? '#fff' : '#171d26',
      'text-halo-width': 2
    }
  })
}
function updateMetrics(force = false) {
  if (!map || disposed || (!force && performance.now() - lastMetrics < 200)) return
  // 觸控移動由 MapLibre 直接繪製，放手後再同步 Vue、圖磚狀態與院所清單。
  if (compact.value && (detailTimer || (!force && map.isMoving() && !orbit.active.value))) return
  lastMetrics = performance.now()
  let buildings = metrics.value.buildings
  try {
    if (force)
      buildings =
        map.getLayer('building-3d') && map.getZoom() >= 14
          ? map.queryRenderedFeatures(undefined, { layers: ['building-3d'] }).length
          : 0
  } catch {
    /* 樣式更新時暫不統計。 */
  }
  const padding = map.getPadding()
  metrics.value = {
    zoom: map.getZoom(),
    pitch: map.getPitch(),
    bearing: map.getBearing(),
    longitude: map.getCenter().lng,
    latitude: map.getCenter().lat,
    paddingLeft: padding.left ?? 0,
    paddingRight: padding.right ?? 0,
    buildings,
    roads: roadLayerCount,
    loaded: !map.isMoving() && map.areTilesLoaded()
  }
}
function scheduleRecovery() {
  if (recoveryTimer) clearTimeout(recoveryTimer)
  if (!document.hidden && recovering.value)
    recoveryTimer = setTimeout(() => {
      failed.value = true
      ready.value = false
      recovering.value = false
    }, 5000)
}
function viewportChanged() {
  if (shell.value && window.visualViewport)
    shell.value.style.setProperty(
      '--hospital-viewport-height',
      Math.round(window.visualViewport.height * 0.68) + 'px'
    )
}
function visibilityChanged() {
  if (document.hidden) {
    orbit.stop()
    settleNavigation()
    map?.stop()
  } else {
    map?.resize()
    if (ready.value) updateMetrics(true)
  }
  if (recovering.value) scheduleRecovery()
}
async function initialize(event?: MouseEvent) {
  clearTimeout(detailTimer)
  detailTimer = undefined
  orbit.stop()
  if (event?.detail === 0) restoreMapFocus = true
  const revision = ++initializationRevision
  fitRevision++
  retryCamera = cameraSnapshot() || retryCamera
  if (recoveryTimer) clearTimeout(recoveryTimer)
  recovering.value = false
  resizeObserver?.disconnect()
  styleController?.abort()
  selectedMarker?.remove()
  selectedMarker = undefined
  clusterMembers.clear()
  marker?.remove()
  map?.remove()
  map = undefined
  marker = undefined
  ready.value = false
  failed.value = false
  tileError.value = false
  loading.value = true
  const controller = new AbortController()
  styleController = controller
  try {
    const [module, rawStyle] = await Promise.all([
      import('maplibre-gl'),
      $fetch<StyleSpecification>(HOSPITAL_MAP_STYLE, {
        signal: controller.signal,
        timeout: 10000,
        retry: 0
      })
    ])
    if (
      disposed ||
      revision !== initializationRevision ||
      controller.signal.aborted ||
      !viewport.value
    )
      return
    library = module
    module.setWorkerUrl(workerUrl)
    baseStyle = rawStyle
    nightStyle = !store.isDayMode
    style = hospitalVectorStyle(rawStyle, nightStyle)
    // 地標只查文字圖層，避免把建築與地面圖徵納入點選及游標判斷。
    placeLayerIds = style.layers.filter((layer) => layer.type === 'symbol').map((layer) => layer.id)
    roadLayerCount = style.layers.filter(
      (layer) => layer.type === 'symbol' && /highway-name/.test(layer.id)
    ).length
    // 從名錄直達街區時就從目標取景，省去先載入全台再切換圖磚。
    const start = props.standalone
      ? selectedPlace.value ||
        (props.focusedHospital && preciseMapHospitals([props.focusedHospital])[0])
      : null
    map = new module.Map({
      container: viewport.value,
      style,
      center: start ? [start.longitude!, start.latitude!] : [120.96, 23.75],
      zoom: selectedPlace.value ? landmarkZoom(selectedPlace.value) : start ? streetZoom : 6.2,
      pitch: start ? streetPitch() : 24,
      bearing: start ? -24 : 0,
      maxPitch: 65,
      minZoom: 5,
      maxZoom: 20,
      renderWorldCopies: false,
      // 容器大小由 ResizeObserver 統一處理，避免手機網址列收合時重複重設畫布。
      trackResize: false,
      ...(compact.value || reduceMotion.value ? { fadeDuration: 0 } : {}),
      maxTileCacheSize: compact.value ? 72 : 144,
      pixelRatio: currentPixelRatio(),
      localIdeographFontFamily: 'sans-serif',
      attributionControl: false,
      canvasContextAttributes: { antialias: !compact.value },
      locale: {
        'NavigationControl.ZoomIn': '放大地圖',
        'NavigationControl.ZoomOut': '縮小地圖',
        'NavigationControl.ResetBearing': '北方朝上',
        'FullscreenControl.Enter': '展開地圖',
        'FullscreenControl.Exit': '離開全螢幕',
        'GeolocateControl.FindMyLocation': '我的位置',
        'GeolocateControl.LocationNotAvailable': '無法取得位置',
        'AttributionControl.ToggleAttribution': '顯示圖資來源',
        'Map.Title': '特寵醫院地圖',
        'Marker.Title': '地圖標記'
      }
    })
    map.addControl(new module.NavigationControl({ visualizePitch: true }), 'top-right')
    if (!props.standalone)
      map.addControl(
        new module.FullscreenControl({ container: shell.value || viewport.value }),
        'top-right'
      )
    const geolocate = new module.GeolocateControl({
      positionOptions: { enableHighAccuracy: false, timeout: 8000 },
      trackUserLocation: false
    })
    geolocate.on('geolocate', () => {
      // 原生控制先移動相機才回報成功；過期定位只更新位置標記，不蓋掉新操作。
      if (geolocationIntent !== navigationIntent) {
        if (cameraBeforeStaleGeolocation) {
          map?.stop()
          if (navigationTarget) map?.easeTo({ ...navigationTarget, duration: duration() })
          else map?.jumpTo(cameraBeforeStaleGeolocation)
        }
      } else userInteraction()
      cameraBeforeStaleGeolocation = undefined
      locationError.value = ''
    })
    geolocate.on('error', (event) => {
      locationError.value =
        event.code === 1
          ? '尚未允許位置權限，可繼續搜尋地址或拖曳地圖。'
          : '暫時無法取得位置，可繼續搜尋地址或拖曳地圖。'
    })
    map.addControl(geolocate, 'top-right')
    map.addControl(new module.ScaleControl({ unit: 'metric' }), 'bottom-left')
    map.addControl(new module.AttributionControl({ compact: true }))
    map
      .getCanvas()
      .setAttribute(
        'aria-label',
        '特寵醫院立體地圖，拖曳平移、雙指縮放或旋轉，滾輪與雙擊縮放，方向鍵操作'
      )
    map.on('style.load', () => {
      addHospitalLayers()
      failed.value = false
      ready.value = true
      if (retryCamera) {
        map?.jumpTo(retryCamera)
        retryCamera = undefined
      } else if (selectedPlace.value)
        map?.jumpTo({
          center: [selectedPlace.value.longitude, selectedPlace.value.latitude],
          zoom: landmarkZoom(selectedPlace.value),
          padding: adaptivePadding()
        })
      else if (props.focusedHospital) focusHospital(props.focusedHospital, props.standalone)
      else if (props.fitSequence || props.selected !== 'all') fitResults()
      else overview(0)
      syncPitch()
      syncTheme()
      syncPlaceMarker()
      if (map) void landmarkData.refresh(map)
      updateMetrics(true)
      void restoreFocusWhenReady()
    })
    map.on('click', handleMapClick)
    map.on('pitchend', syncPitch)
    let refreshList = true
    let refreshMetrics = true
    let touchMoving = false
    const settleDelay =
      shell.value && !reduceMotion.value
        ? parseFloat(getComputedStyle(shell.value).getPropertyValue('--motion-duration-fast')) || 0
        : 0
    function touchDetail(moving: boolean) {
      clearTimeout(detailTimer)
      detailTimer = undefined
      if (!map || moving === touchMoving) return
      touchMoving = moving
      map.setGlobalStateProperty(HOSPITAL_GESTURE, moving)
    }
    map.on('dragstart', () => touchDetail(compact.value))
    map.on('pitchstart', (event) => {
      if (event.originalEvent) touchDetail(compact.value)
    })
    map.on('zoomstart', (event) => {
      if (event.originalEvent) touchDetail(compact.value)
    })
    map.on('rotatestart', (event) => {
      if (event.originalEvent) touchDetail(compact.value)
    })
    map.on('sourcedata', (event) => {
      refreshMetrics = true
      if (event.sourceId === HOSPITAL_SOURCE && event.isSourceLoaded) refreshList = true
    })
    map.on('moveend', () => {
      // 連續滑動或換指時沿用簡化樓體，停穩後只恢復一次精細立面與清單。
      if (touchMoving && settleDelay) {
        clearTimeout(detailTimer)
        detailTimer = setTimeout(() => touchDetail(false), settleDelay)
      } else touchDetail(false)
      checkHospitalCenter()
      if (map && ready.value) void landmarkData.refresh(map)
      refreshList = true
      refreshMetrics = true
      lastMetrics = 0
    })
    map.on('movestart', (event) => {
      viewportRevision++
      if (
        (event as { geolocateSource?: boolean }).geolocateSource &&
        geolocationIntent !== navigationIntent
      )
        cameraBeforeStaleGeolocation = cameraSnapshot()
      if (event.originalEvent) userInteraction()
    })
    map.on('render', () => {
      if (refreshMetrics || map?.isMoving()) updateMetrics()
      if (refreshList && !detailTimer && map && !map.isMoving()) {
        refreshList = false
        void syncViewportHospitals()
      }
    })
    map.on('idle', () => {
      loading.value = false
      // 車流和風只改著色器參數，鏡頭與圖磚未變動就不重新查詢建物或更新 Vue。
      if (refreshMetrics && !detailTimer) {
        refreshMetrics = false
        updateMetrics(true)
      }
      if (refreshList && !detailTimer) {
        refreshList = false
        void syncViewportHospitals()
      }
    })
    map.on('error', () => {
      tileError.value = true
      loading.value = false
      if (!ready.value && !recovering.value) failed.value = true
    })
    map.on('webglcontextlost', () => {
      orbit.stop()
      restoreMapFocus = !!(
        viewport.value?.contains(document.activeElement) ||
        hospitalDetails.value?.contains(document.activeElement) ||
        placeDetails.value?.contains(document.activeElement) ||
        sharedDetails.value?.contains(document.activeElement) ||
        resultsPanel.value?.contains(document.activeElement)
      )
      recovering.value = true
      ready.value = false
      scheduleRecovery()
    })
    map.on('webglcontextrestored', () => {
      touchDetail(false)
      refreshMetrics = true
      refreshList = true
      if (recoveryTimer) clearTimeout(recoveryTimer)
      recovering.value = false
      failed.value = false
      ready.value = true
      syncTheme()
      updateHospitals()
      void restoreFocusWhenReady()
    })
    if (!compact.value) map.on('mousemove', pointerHover)
    resizeMap()
    resizeObserver = new ResizeObserver(resizeMap)
    resizeObserver.observe(viewport.value)
  } catch {
    if (!disposed && revision === initializationRevision && !controller.signal.aborted) {
      failed.value = true
      loading.value = false
    }
  }
}
function retryTiles(event?: MouseEvent) {
  if (event?.detail === 0) restoreMapFocus = true
  if (!map || !style) {
    void initialize()
    return
  }
  tileError.value = false
  // 只重讀圖資，保留樣式、院所來源與選定視角，避免整圖閃爍。
  for (const [id, source] of Object.entries(style.sources))
    if ((source.type === 'vector' || source.type === 'raster') && map.getSource(id))
      map.refreshTiles(id)
}
function pointerHover(event: MapMouseEvent) {
  if (!map || compact.value || !ready.value || map.isMoving()) return
  const features = map.queryRenderedFeatures(event.point, {
    layers: [...HOSPITAL_LAYERS, ...placeLayerIds].filter((id) => !!map?.getLayer(id))
  })
  const interactive = features.some(
    (feature) =>
      feature.source === HOSPITAL_SOURCE ||
      hospitalMapFeaturePlace(feature, [event.lngLat.lng, event.lngLat.lat])
  )
  map.getCanvas().style.cursor = interactive ? 'pointer' : ''
}
watch(failed, async (value) => {
  if (!value || !restoreMapFocus) return
  await nextTick()
  if (!disposed && failed.value && canRestoreFocus())
    retryButton.value?.focus({ preventScroll: true })
  else restoreMapFocus = false
})
watch(
  () => props.searchPerformed,
  (value) => {
    if (value) void syncViewportHospitals()
  }
)
watch(
  () => [shown.value, props.wishlist],
  () => {
    if (localHospital.value) {
      const latest = shown.value.find((h) => String(h.id) === String(localHospital.value?.id))
      if (latest) localHospital.value = latest
      else closeDetails()
    }
    const group = new Map(sharedHospitals.value.map((hospital) => [String(hospital.id), hospital]))
    const currentMembers = shown.value.filter((hospital) => {
      const previous = group.get(String(hospital.id))
      return (
        previous &&
        hospital.latitude === previous.latitude &&
        hospital.longitude === previous.longitude
      )
    })
    sharedHospitals.value = currentMembers.length > 1 ? currentMembers : []
    updateHospitals()
  },
  { deep: true }
)
watch(
  () => [props.focusedHospital, props.focusSequence],
  () => {
    if (props.focusedHospital) {
      if (hospitalEcho !== String(props.focusedHospital.id)) focusHospital(props.focusedHospital)
    } else if (localHospital.value) closeDetails()
  }
)
watch(
  () => props.fitSequence,
  () => {
    if (ready.value) fitResults()
  }
)
watch(
  () => props.selected,
  () => {
    closeDetails()
    searchController?.abort()
    searchRevision++
    places.value = []
    placesSearched.value = false
    placeLoading.value = false
  }
)
watch(
  () => props.resetSequence,
  async () => {
    session.value = null
    closeDetails()
    if (ready.value) fitResults()
    await nextTick()
    if (!disposed) searchInput.value?.focus({ preventScroll: true })
  }
)
watch(
  () => props.query,
  () => {
    navigationIntent++
    retryCamera = undefined
    searchController?.abort()
    searchRevision++
    places.value = []
    placesSearched.value = false
    placeLoading.value = false
    placeError.value = false
  }
)
watch(
  () => props.showDirectory,
  (open) => {
    if (!open) return
    orbit.stop()
    void syncViewportHospitals()
  }
)
watch(compact, () => {
  settleNavigation()
  const camera = cameraSnapshot()
  map?.off('mousemove', pointerHover)
  if (map) map.getCanvas().style.cursor = ''
  if (!compact.value) map?.on('mousemove', pointerHover)
  map?.setPixelRatio(currentPixelRatio())
  void nextTick(() => {
    resizeMap()
    if (camera) map?.jumpTo({ ...camera, padding: adaptivePadding() })
  })
})
onMounted(async () => {
  if (props.directoryOnly) return
  if (props.startPlace) selectedPlace.value = props.startPlace
  if (props.standalone) {
    const id =
      new URLSearchParams(window.location.hash.slice(1)).get('landmark') || props.startPlace?.id
    if (id && osmLink(id)) {
      const row = (await loadMajor()).find((row) => row[0] === id)
      if (disposed) return
      if (row) selectedPlace.value = landmarkPlace(row)
    }
  }
  if (viewport.value && 'IntersectionObserver' in window) {
    visibilityObserver = new IntersectionObserver(([entry]) => {
      inView.value = !!entry?.isIntersecting
      if (!entry?.isIntersecting) orbit.stop()
    })
    visibilityObserver.observe(viewport.value)
  }
  const saved = props.standalone ? null : session.value
  if (
    saved?.signature === sessionSignature.value &&
    (!props.focusedHospital || String(props.focusedHospital.id) === saved.hospitalId)
  ) {
    localHospital.value = shown.value.find((h) => String(h.id) === saved.hospitalId) || null
    selectedPlace.value = saved.selectedPlace
    places.value = saved.places
    placesSearched.value = saved.placesSearched
    if (localHospital.value) emit('selectHospital', localHospital.value)
    await nextTick()
    if (disposed) return
    retryCamera = { ...saved.camera, padding: adaptivePadding() }
  }
  void initialize()
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('pageshow', visibilityChanged)
  window.visualViewport?.addEventListener('resize', viewportChanged)
  viewportChanged()
})
onUnmounted(() => {
  landmarkData.reset()
  clearTimeout(detailTimer)
  visibilityObserver?.disconnect()
  viewportRevision++
  settleNavigation()
  const camera = cameraSnapshot() || retryCamera
  if (camera)
    session.value = {
      signature: sessionSignature.value,
      camera,
      hospitalId: localHospital.value ? String(localHospital.value.id) : null,
      selectedPlace: selectedPlace.value,
      places: places.value,
      placesSearched: placesSearched.value && !placeLoading.value && !placeError.value
    }
  disposed = true
  initializationRevision++
  fitRevision++
  searchRevision++
  styleController?.abort()
  searchController?.abort()
  if (recoveryTimer) clearTimeout(recoveryTimer)
  resizeObserver?.disconnect()
  selectedMarker?.remove()
  marker?.remove()
  map?.remove()
  document.removeEventListener('visibilitychange', visibilityChanged)
  window.removeEventListener('pageshow', visibilityChanged)
  window.visualViewport?.removeEventListener('resize', viewportChanged)
  placeCache.clear()
})
</script>

<template>
  <section
    ref="shell"
    class="hospital-unified-map"
    :class="{ 'directory-only': directoryOnly, 'map-tab': standalone }"
    :aria-label="directoryOnly ? '特寵醫院名錄' : '特寵醫院立體地圖'"
    @keydown="mapKeydown"
  >
    <aside
      v-show="!standalone || showDirectory"
      ref="sidebar"
      class="unified-map-sidebar"
      aria-label="地圖搜尋與篩選"
      :data-lenis-prevent-wheel="directoryOnly ? undefined : ''"
    >
      <form class="unified-map-search" @submit.prevent="searchPlaces()">
        <label for="hospital-unified-search">搜尋院所、路名或地標</label>
        <div>
          <input
            id="hospital-unified-search"
            ref="searchInput"
            v-model="query"
            type="search"
            maxlength="80"
            list="hospital-search-suggestions"
            @compositionstart="composing = true"
            @compositionend="composing = false"
            placeholder="搜尋醫院、地址或台北101"
            aria-label="在地圖搜尋醫院或地標"
          />
          <button
            class="ui-press ui-compact"
            type="submit"
            :aria-describedby="!online ? 'hospital-map-offline-note' : undefined"
          >
            搜尋
          </button>
          <button class="ui-press ui-compact" v-if="query" type="button" @click="clearSearch">
            清除
          </button>
        </div>
      </form>
      <datalist id="hospital-search-suggestions">
        <option
          v-for="item in searchSuggestions"
          :key="item.value + item.label"
          :value="item.value"
        >
          {{ item.label }}
        </option>
      </datalist>
      <p v-if="placeLoading" role="status" class="unified-map-hint">
        正在搜尋地點，院所清單仍可操作。
      </p>
      <slot name="filters" />
      <strong class="unified-visible-count" data-testid="hospital-visible-count">
        {{
          (directoryOnly || standalone) && !hasRegionFilter
            ? `符合條件 ${listedHospitals.length} 間院所`
            : failed
              ? `地圖無法顯示，符合條件 ${listedHospitals.length} 間`
              : hasRegionFilter
                ? `${regionLabel || selected} ${listedHospitals.length} 間院所`
                : !ready
                  ? '正在確認畫面內院所…'
                  : `畫面內 ${viewportHospitals.length} 間院所`
        }}
      </strong>
      <small v-if="hasRegionFilter && ready && !failed" class="unified-region-visible">
        地圖畫面內 {{ viewportHospitals.length }} 間
      </small>
      <p v-if="!resultsVisible" class="unified-search-prompt">
        輸入關鍵字或選擇條件，再搜尋院所與地標。
      </p>
      <div
        v-if="resultsVisible"
        id="hospital-unified-results"
        ref="resultsPanel"
        class="unified-map-results"
        :aria-busy="!directoryOnly && !ready && !failed"
        :data-lenis-prevent-wheel="directoryOnly ? undefined : ''"
      >
        <p v-if="placeError" role="status">
          地點搜尋暫時無法使用，院所篩選仍可操作。
          <button class="ui-press ui-compact" type="button" @click="searchPlaces()">
            重試地點搜尋
          </button>
        </p>
        <p v-if="placesSearched && !placeLoading && !places.length && !placeError">
          沒有符合的開放地標資料。
        </p>
        <component
          :is="directoryOnly ? 'a' : 'button'"
          v-for="place in places"
          :key="place.id"
          :type="directoryOnly ? undefined : 'button'"
          :href="directoryOnly ? placeLink?.(place) : undefined"
          :target="directoryOnly ? '_blank' : undefined"
          :rel="directoryOnly ? 'noopener noreferrer' : undefined"
          class="unified-place-result ui-press ui-compact"
          @click="!directoryOnly && choosePlace(place, $event)"
        >
          <b>{{ place.name }}{{ directoryOnly ? ' ↗' : '' }}</b>
          <small>{{ place.address }}</small>
        </component>
        <slot name="results" :hospitals="listedHospitals">
          <button
            v-for="hospital in listedHospitals"
            :key="hospital.id"
            type="button"
            class="unified-hospital-result ui-press ui-compact"
            @click="chooseHospital(hospital, $event)"
          >
            <b>{{ hospital.name }}</b>
            <small>{{ hospital.city }} {{ hospital.district }}</small>
          </button>
        </slot>
      </div>

      <details
        data-disclosure
        v-if="
          !directoryOnly &&
          searchPerformed &&
          !failed &&
          !hasRegionFilter &&
          shown.length > precise.length
        "
        class="unified-unlocated"
      >
        <summary>{{ shown.length - precise.length }} 間尚未定位，未計入地圖清單</summary>
        <button
          class="ui-press ui-compact"
          v-for="hospital in shown.filter((h) => !preciseMapHospitals([h]).length)"
          :key="hospital.id"
          type="button"
          @click="chooseHospital(hospital, $event)"
        >
          {{ hospital.name }}
        </button>
      </details>
      <div class="unified-map-guidance">
        <p v-if="!directoryOnly" class="unified-map-hint">
          拖曳平移 · 滾輪或雙指縮放 · 雙指旋轉／調整角度 · 放大到街區查看建築、路名與地標
        </p>
        <p v-if="locationError" class="unified-map-hint" role="status">{{ locationError }}</p>
        <p v-if="!online" id="hospital-map-offline-note" class="unified-map-hint" role="status">
          目前離線，已載入的圖資與院所篩選仍可使用；地標搜尋與新圖資需恢復網路後再試。
        </p>
      </div>
    </aside>
    <div v-if="!directoryOnly" class="unified-map-stage" :inert="standalone && showDirectory">
      <div
        class="unified-map-body"
        :class="{ 'is-docked': docked }"
        :data-map-ready="ready"
        :data-map-recovering="recovering"
        data-map-engine="vector-3d"
        :data-map-zoom="metrics.zoom"
        :data-map-pitch="metrics.pitch"
        :data-map-bearing="metrics.bearing"
        :data-map-longitude="metrics.longitude"
        :data-map-latitude="metrics.latitude"
        :data-map-padding-left="metrics.paddingLeft"
        :data-map-padding-right="metrics.paddingRight"
        :data-map-buildings="metrics.buildings"
        :data-map-road-layers="metrics.roads"
        :data-map-loaded="metrics.loaded"
        :data-visible-hospital-count="viewportHospitals.length"
      >
        <div
          ref="viewport"
          class="unified-map-canvas"
          @click.capture="mapControlClick"
          @pointerdown.capture="manualMapInput"
          @wheel.capture.passive="manualMapInput"
          :inert="!ready || failed"
          :aria-hidden="!ready || failed"
          :aria-busy="!ready && !failed"
          data-lenis-prevent-wheel
        />
        <HospitalMapViews
          v-if="ready && !failed"
          :street-view="streetView"
          :landmarks-open="landmarksOpen"
          :simulation="simulation"
          @landmarks="toggleLandmarks"
          :paused="streetsPaused"
          @toggle-motion="streetsPaused = !streetsPaused"
          :tilted="metrics.pitch >= 1"
          :action="cameraAction"
          :progress="orbit.progress(metrics.bearing)"
          :height="canvasHeight"
          :docked="docked && !sideCard"
          :offset="(metrics.paddingLeft - metrics.paddingRight) / 2"
          @action="runCameraAction"
          @overview="resetView"
          @view="changeView"
          @rotate="rotateView"
        />
        <aside
          v-if="landmarksOpen && ready && !failed"
          class="landmark-panel ui-panel"
          ref="landmarkPanel"
          aria-label="地標與圖資"
          tabindex="-1"
          data-lenis-prevent-wheel
        >
          <div class="landmark-title">
            <strong>{{ metrics.zoom < 12 ? '台灣地標' : '附近地標' }}</strong>
            <button
              class="btn-app btn-app--secondary btn-app--sm btn-app--pill"
              type="button"
              @click="toggleLandmarks"
            >
              關閉
            </button>
          </div>
          <template v-if="metrics.zoom >= 12">
            <small>以{{ landmarkAnchor?.name || '地圖中心' }}為準 · 直線距離</small>
            <p v-if="landmarkStatus === 'loading'" role="status">正在查詢附近地標…</p>
            <p v-else-if="landmarkStatus === 'error'" role="status">
              地標資料暫時無法載入。
              <button
                class="btn-app btn-app--secondary btn-app--sm"
                type="button"
                @click="retryLandmarks"
              >
                重試
              </button>
            </p>
            <p v-else-if="!nearby.length">兩公里內尚無收錄地標。</p>
            <button
              v-for="item in nearby"
              :key="item.place.id"
              class="landmark-row btn-app btn-app--secondary btn-app--sm"
              type="button"
              @click="visitLandmark(item.place, $event, item.label)"
            >
              <span>
                <small>{{ item.kind }}</small>
                {{ item.place.name }}
              </span>
              <span class="ui-number">{{ item.label }}</span>
            </button>
          </template>
          <template v-else>
            <small>選擇地標定位，放大後可查看附近地點。</small>
            <button
              v-for="place in featured"
              :key="place.id"
              class="landmark-row btn-app btn-app--secondary btn-app--sm"
              type="button"
              @click="visitLandmark(place, $event)"
            >
              {{ place.name }}
              <small>{{ place.address }}</small>
            </button>
          </template>
          <small>
            建築高度可能由樓層估算，缺值只畫輪廓。地標位置不一定是入口，營業狀態請以現場為準。
            <a href="/hospital-landmarks/models.md" target="_blank" rel="noopener">建模依據 ↗</a>
          </small>
          <small>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
              © OpenStreetMap 貢獻者
            </a>
            ·
            <a href="/hospital-landmarks/index.json" target="_blank" rel="noopener">
              圖資版本 {{ landmarkDate }}
            </a>
          </small>
          <button
            v-if="streetView"
            class="btn-app btn-app--secondary btn-app--sm btn-app--pill"
            type="button"
            :aria-pressed="simulation"
            @click="toggleSimulation"
          >
            {{ simulation ? '關閉街景模擬' : '開啟街景模擬' }}
          </button>
          <small v-if="streetView">模擬中的店面外觀、騎樓、站牌與人車動態僅供示意。</small>
        </aside>
        <button
          v-if="simulation && streetView && !landmarksOpen"
          type="button"
          class="simulation-tag btn-app btn-app--secondary btn-app--sm btn-app--pill"
          @click="simulation = false"
        >
          街景模擬中 ×
        </button>
        <LazyHospitalStreets
          v-if="map && (model || (streetView && simulation))"
          :key="(model || '') + String(streetView && simulation)"
          :model="model"
          :simulate="streetView && simulation"
          :map="map"
          :active="inView && !streetsPaused && !showDirectory"
          :mobile="compact"
          :night="!store.isDayMode"
        />
        <div v-show="pinnedHospital" ref="pin" class="hospital-pin" aria-hidden="true">
          <svg viewBox="0 0 52 66" width="52" height="66" fill="none">
            <path
              d="M26 63C21 54 3 43 3 26a23 23 0 1 1 46 0c0 17-18 28-23 37Z"
              fill="#de4609"
              stroke="white"
              stroke-width="3"
            />
            <path
              d="M26 13v25m-12.5-12.5h25"
              stroke="white"
              stroke-width="7"
              stroke-linecap="round"
            />
          </svg>
        </div>
        <div v-if="!ready && !failed" class="unified-map-state" role="status">
          {{ recovering ? '正在恢復地圖…' : '正在載入立體地圖…' }}
        </div>
        <div
          v-if="standalone && ready && loading && !failed"
          class="unified-map-network map-tiles-loading"
          role="status"
        >
          正在載入圖資…
        </div>
        <div v-if="failed" class="unified-map-state" role="alert">
          <strong>地圖暫時無法載入</strong>
          <span>院所清單仍可使用。</span>
          <button ref="retryButton" type="button" :disabled="!online" @click="initialize">
            重新載入地圖
          </button>
        </div>
        <div v-if="tileError && !failed" class="unified-map-network" role="status">
          部分圖資暫時未載入
          <button type="button" :disabled="!online" @click="retryTiles">重試圖資</button>
        </div>
        <aside
          v-if="sharedHospitals.length"
          ref="sharedDetails"
          class="unified-map-card"
          :inert="!ready || failed"
          :aria-hidden="!ready || failed"
          aria-label="同位置院所"
        >
          <button type="button" aria-label="關閉同位置院所" @click="dismissDetails">關閉</button>
          <strong>此處有多間院所</strong>
          <button
            v-for="hospital in sharedHospitals"
            :key="hospital.id"
            type="button"
            @click="chooseHospital(hospital, $event)"
          >
            {{ hospital.name }}
          </button>
        </aside>
        <aside
          v-else-if="localHospital"
          ref="hospitalDetails"
          class="unified-map-card hospital-summary"
          :inert="!ready || failed"
          :aria-hidden="!ready || failed"
          aria-label="院所資訊"
        >
          <button
            class="ui-press ui-compact"
            type="button"
            aria-label="關閉院所資訊"
            @click="dismissDetails"
          >
            ×
          </button>
          <strong>{{ localHospital.name }}</strong>
          <span>{{ localHospital.address }}</span>
          <span class="hospital-number ui-number">
            {{ selectedPhone.number || '尚未提供電話'
            }}{{ selectedPhone.extension ? ` 分機 ${selectedPhone.extension}` : '' }}
          </span>
          <p v-if="!locatedHospital">此院所尚無定位座標，可搜尋地址確認位置。</p>
          <div class="hospital-contact">
            <a
              v-if="selectedPhone.href"
              class="btn-app btn-app--primary btn-app--sm btn-app--pill"
              :href="selectedPhone.href"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z"
                />
              </svg>
              撥打電話
            </a>
            <a
              class="btn-app btn-app--sm btn-app--pill"
              :class="selectedPhone.href ? 'btn-app--secondary' : 'btn-app--primary'"
              :href="`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((localHospital.name || '') + ' ' + (localHospital.address || ''))}`"
              target="_blank"
              rel="noopener noreferrer"
            >
              導航 ↗
            </a>
          </div>
          <div class="unified-card-actions">
            <button
              class="ui-press ui-compact"
              type="button"
              :aria-pressed="wishlist.map(String).includes(String(localHospital.id))"
              @click="emit('toggleFavorite', localHospital.id)"
            >
              {{
                wishlist.map(String).includes(String(localHospital.id)) ? '取消收藏' : '收藏院所'
              }}
            </button>
            <button class="ui-press ui-compact" type="button" @click="showDirectoryDetails">
              院所資料
            </button>
            <button
              v-if="locatedHospital"
              class="ui-press ui-compact"
              type="button"
              @click="focusHospital(localHospital)"
            >
              重新定位
            </button>
            <button v-else class="ui-press ui-compact" type="button" @click="searchHospitalAddress">
              搜尋此地址
            </button>
          </div>
        </aside>
        <aside
          v-else-if="selectedPlace"
          ref="placeDetails"
          class="unified-map-card"
          :inert="!ready || failed"
          :aria-hidden="!ready || failed"
          aria-label="地點資訊"
        >
          <button type="button" aria-label="關閉地點資訊" @click="dismissDetails">×</button>
          <strong>{{ selectedPlace.name }}</strong>
          <span>{{ selectedPlace.address }}</span>
          <span
            v-if="model && ['w1159328965', 'w34170948', 'w1052759757'].includes(selectedPlace.id)"
          >
            外觀與立面比例為示意 ·
            <a href="/hospital-landmarks/models.md" target="_blank" rel="noopener">建模依據 ↗</a>
          </span>
          <span v-if="relativeHint">{{ relativeHint }}</span>
          <div class="unified-card-actions">
            <button type="button" @click="choosePlace(selectedPlace)">重新定位</button>
            <a
              v-if="osmLink(selectedPlace.id)"
              :href="osmLink(selectedPlace.id)"
              target="_blank"
              rel="noopener noreferrer"
            >
              圖資來源 ↗
            </a>
            <a
              v-if="selectedPlace.part && osmLink(selectedPlace.part)"
              :href="osmLink(selectedPlace.part)"
              target="_blank"
              rel="noopener noreferrer"
            >
              分件 ↗
            </a>
            <a
              :href="`https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.latitude},${selectedPlace.longitude}`"
              target="_blank"
              rel="noopener noreferrer"
            >
              導航 ↗
            </a>
          </div>
        </aside>
      </div>
    </div>
  </section>
</template>

<style scoped>
.landmark-panel,
.simulation-tag {
  position: absolute;
  top: 64px;
  right: 62px;
  z-index: 4;
  background: var(--card-bg-solid);
  color: var(--txt);
  box-shadow: var(--ui-rim), var(--ui-float);
}
.landmark-panel {
  display: grid;
  gap: 7px;
  padding: 14px;
  max-height: calc(100% - 108px);
  width: min(344px, calc(100% - 72px));
  border: 1px solid var(--bd);
  border-radius: 18px;
  overflow: auto;
  overscroll-behavior: contain;
  font-size: 14px;
  line-height: 1.5;
}
.landmark-title,
.landmark-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  text-align: left;
}
.landmark-row span:first-child {
  white-space: normal;
  overflow-wrap: anywhere;
}
.landmark-row small {
  display: block;
  font-weight: 400;
}
.landmark-row span:last-child {
  font-size: 12px;
  white-space: nowrap;
}
.landmark-panel small {
  font-size: 12px;
}
.unified-map-card > span a,
.landmark-panel a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.landmark-panel button,
.simulation-tag {
  min-height: 44px;
}
.hospital-unified-map.directory-only,
.hospital-unified-map.map-tab {
  display: block;
  min-height: 0;
  height: auto;
}
.hospital-unified-map.directory-only .unified-map-sidebar {
  height: auto;
  max-height: none;
  overflow: visible;
  overscroll-behavior: auto;
}
.hospital-unified-map.map-tab {
  position: relative;
  flex: 1;
}
.hospital-unified-map.map-tab .unified-map-sidebar {
  position: absolute;
  inset: 0;
  z-index: 5;
  height: 100%;
  max-height: none;
}
.hospital-unified-map.map-tab .unified-map-stage,
.hospital-unified-map.map-tab .unified-map-body,
.hospital-unified-map.map-tab .unified-map-body .unified-map-canvas {
  height: 100%;
  min-height: 0;
  padding-top: 0;
}
.hospital-unified-map.map-tab .unified-map-body .unified-map-card {
  position: absolute;
  border-radius: 18px;
}
.hospital-unified-map.map-tab .map-tiles-loading {
  inset: 76px auto auto 10px;
  background: var(--card-bg-solid);
  color: var(--txt);
  pointer-events: none;
}
@media (max-width: 359px) {
  .hospital-unified-map.map-tab .unified-map-body.is-docked .unified-map-card {
    bottom: 60px;
  }
}
.hospital-unified-map.map-tab .unified-map-sidebar .unified-place-result,
.hospital-unified-map.directory-only .unified-map-sidebar .unified-place-result {
  display: grid;
  gap: 4px;
  padding-block: 10px;
  color: var(--txt);
  border-bottom: 1px solid var(--bd);
}
@media (max-height: 520px) and (orientation: landscape) {
  .hospital-unified-map.map-tab .unified-map-body.is-docked .unified-map-card {
    inset: 12px auto auto 10px;
    width: min(36%, 275px);
    max-height: calc(100% - 58px);
  }
}
.hospital-unified-map {
  min-width: 0;
  color: var(--txt);
}
.hospital-unified-map:fullscreen {
  display: flex;
  flex-direction: column;
  padding: 12px;
  background: var(--card-bg-solid, #fff);
}
.hospital-unified-map:fullscreen .unified-map-body {
  flex: 1;
  min-height: 0;
  height: auto;
  padding-top: 0;
}
.hospital-unified-map:fullscreen .unified-map-body .unified-map-canvas {
  height: 100%;
  bottom: 0;
}
.hospital-unified-map:fullscreen .unified-map-card {
  position: absolute;
  left: 10px;
  top: 10px;
  max-height: calc(100% - 80px);
  width: min(270px, calc(100% - 80px));
}
.unified-map-search {
  display: grid;
  gap: 5px;
  padding-block: 10px;
}
.unified-map-search > label {
  font-size: 13px;
  font-weight: 700;
}
.unified-map-search > div {
  display: flex;
  gap: 6px;
}
.unified-map-search input {
  flex: 1;
  min-width: 0;
  width: 100%;
  font-size: 16px;
  padding: 9px 12px;
  min-height: 44px;
  border: 1px solid var(--bd);
  background: var(--card-bg-solid);
  color: var(--txt);
}
button,
.unified-card-actions a {
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--bd);
  background: var(--card-bg-solid);
  color: var(--txt);
  font: inherit;
  cursor: pointer;
  text-decoration: none;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
button:focus-visible,
input:focus-visible,
a:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
.unified-map-body {
  position: relative;
  min-width: 0;
  height: 580px;
  border: 1px solid var(--bd);
  background: #edf1ec;
}
.unified-map-canvas {
  position: absolute;
  inset: 0;
}
.hospital-pin {
  pointer-events: none;
  line-height: 0;
  filter: drop-shadow(0 4px 4px rgb(54 22 4 / 32%));
}
.unified-map-state {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: #f6f7f3e8;
  z-index: 4;
}
.unified-map-network {
  position: absolute;
  bottom: 38px;
  left: 10px;
  padding: 6px 10px;
  background: #fff;
  color: #344b40;
  z-index: 2;
  font-size: 12px;
}
.unified-map-results,
.unified-map-card {
  position: absolute;
  left: 12px;
  top: 12px;
  width: 270px;
  max-height: calc(100% - 90px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 14px;
  background: #fffffff5;
  border: 1px solid #d7ddd4;
  color: #344b40;
  border-radius: 6px;
  display: grid;
  gap: 8px;
  z-index: 2;
  font-size: 14px;
}
.unified-map-results > button {
  display: grid;
  gap: 4px;
  text-align: left;
  border: 0;
  border-bottom: 1px solid #e5e9e1;
  background: transparent;
  color: inherit;
}
.unified-map-results small {
  color: #647262;
}
.unified-map-card > button:first-child {
  justify-self: end;
  min-width: 44px;
}
.unified-map-card strong {
  font-size: 17px;
}
.unified-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.unified-card-actions > * {
  flex: 1 1 90px;
  text-align: center;
  font-size: 13px;
}
.unified-map-hint {
  margin: 8px 0;
  color: var(--txt-muted);
  font-size: 12px;
}
:deep(.maplibregl-ctrl-group button) {
  width: 44px;
  height: 44px;
}
@media (max-width: 767px), (pointer: coarse) {
  .hospital-unified-map {
    --hospital-map-height: clamp(240px, 68svh, 540px);
  }
  .unified-map-body {
    height: var(--hospital-map-height);
    min-height: 0;
  }
  .unified-map-results,
  .unified-map-card {
    position: relative;
    left: auto;
    top: auto;
    width: auto;
    max-height: 300px;
    margin: 0;
    border-radius: 0;
  }
  .unified-map-body:has(.unified-map-results),
  .unified-map-body:has(.unified-map-card) {
    height: auto;
    padding-top: calc(var(--hospital-map-height) - 2px);
  }
  .unified-map-body:has(.unified-map-results) .unified-map-canvas,
  .unified-map-body:has(.unified-map-card) .unified-map-canvas {
    height: calc(var(--hospital-map-height) - 2px);
    bottom: auto;
  }
}
</style>

<style scoped>
/* 搜尋側欄與地圖保持同一個工作區，避免重複的頁首搜尋與頁底清單。 */
.hospital-unified-map {
  display: grid;
  grid-template-columns: minmax(290px, 340px) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}
.unified-map-sidebar {
  min-width: 0;
  max-height: 780px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--bd);
  background: var(--card-bg-solid);
  padding: 14px;
}
.unified-map-stage {
  min-width: 0;
}
.unified-map-search {
  padding-top: 0;
}
.unified-map-search > div {
  flex-wrap: wrap;
}
.unified-map-search input {
  flex-basis: 100%;
}
.unified-map-search button {
  flex: 1;
}
.unified-search-prompt {
  padding: 12px 0 0;
  border-top: 1px solid var(--bd);
  color: var(--txt-muted);
  font-size: 13px;
  line-height: 1.6;
}
.unified-visible-count {
  display: block;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--bd);
  font-size: 14px;
}
.unified-region-visible {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--txt-muted);
}
.unified-map-guidance {
  padding-top: 10px;
  margin-top: 10px;
  border-top: 1px solid var(--bd);
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  /* 左右使用同一個高度；清單在欄內捲動，不再推高整列。 */
  .hospital-unified-map {
    height: 700px;
    align-items: stretch;
  }
  .unified-map-sidebar {
    height: 100%;
    min-height: 0;
    max-height: none;
  }
  .unified-map-stage {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .unified-map-stage .unified-map-body {
    flex: 1;
    height: auto;
    min-height: 0;
  }
  .hospital-unified-map:fullscreen {
    height: 100%;
  }
}
.unified-map-sidebar .unified-map-results {
  position: static;
  width: auto;
  max-height: none;
  padding: 12px 0 0;
  margin-top: 12px;
  border: 0;
  border-top: 1px solid var(--bd);
  border-radius: 0;
  background: transparent;
  color: var(--txt);
  overflow: visible;
}
.unified-unlocated {
  margin-top: 14px;
  font-size: 13px;
  color: var(--txt-muted);
}
.unified-unlocated summary {
  cursor: pointer;
  padding: 10px 0;
}
.unified-unlocated button {
  display: block;
  width: 100%;
  margin-top: 4px;
  text-align: left;
}
.unified-map-body {
  height: 700px;
  background: #e9e5df;
}
.hospital-unified-map:fullscreen {
  display: grid;
  grid-template-columns: minmax(290px, 340px) minmax(0, 1fr);
  align-items: stretch;
}
.hospital-unified-map:fullscreen .unified-map-sidebar {
  max-height: calc(100dvh - 24px);
}
.hospital-unified-map:fullscreen .unified-map-stage {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
@media (max-width: 767px), (pointer: coarse) {
  .hospital-unified-map,
  .hospital-unified-map:fullscreen {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .unified-map-sidebar {
    max-height: 50svh;
    padding: 10px;
  }
  .unified-map-search > div {
    flex-wrap: nowrap;
  }
  .unified-map-search input {
    flex: 1 1 0;
    width: 0;
  }
  .unified-map-search button {
    flex: 0 0 auto;
    padding-inline: 10px;
  }
  .unified-map-body {
    height: var(--hospital-map-height);
  }
  .hospital-unified-map:fullscreen {
    display: flex;
  }
  .hospital-unified-map:fullscreen .unified-map-sidebar {
    max-height: 38dvh;
    flex: 0 0 auto;
  }
  .hospital-unified-map:fullscreen .unified-map-stage {
    flex: 1;
    min-height: 0;
  }
}
</style>

<style scoped>
.unified-map-card {
  background: var(--card-bg-solid);
  color: var(--txt);
  border-color: var(--bd);
  overflow-wrap: anywhere;
}
/* 側欄壓縮地圖或觸控全螢幕時，保留上緣視角控制與中央定位點。 */
.hospital-unified-map .unified-map-body.is-docked .unified-map-card {
  inset: auto 10px 42px 10px;
  width: auto;
  max-height: min(216px, 34%);
  padding: 10px 14px;
  gap: 4px;
  grid-template-columns: minmax(0, 1fr) auto;
}
.hospital-summary {
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 6px;
}
.hospital-summary > strong {
  line-height: 1.35;
}
.hospital-summary .hospital-number {
  font-weight: 650;
}
.hospital-contact {
  display: flex;
  gap: 6px;
  grid-column: 1 / -1;
}
.hospital-contact a {
  flex: 1;
}
.hospital-summary .unified-card-actions > button {
  flex: 1 1 0;
  padding-inline: 3px;
}
.hospital-summary .unified-card-actions > button[aria-pressed='true'] {
  color: var(--pri);
  border-color: currentColor;
}
:is(.is-docked .unified-map-card, .hospital-summary) > button:first-child {
  grid-column: 2;
  grid-row: 1 / 3;
  align-self: start;
}
:is(.is-docked .unified-map-card, .hospital-summary) > :is(strong, span) {
  grid-column: 1;
}
:is(.is-docked .unified-map-card, .hospital-summary)
  > :is(.unified-card-actions, button:not(:first-child), p) {
  grid-column: 1 / -1;
}
@media (max-width: 767px), (pointer: coarse) {
  .hospital-unified-map:fullscreen .unified-map-body.is-docked .unified-map-card {
    bottom: 64px;
  }
  .hospital-unified-map:fullscreen .unified-map-sidebar {
    max-height: 28dvh;
  }
}
.unified-map-card strong,
.unified-map-card span,
.unified-place-result {
  min-width: 0;
  overflow-wrap: anywhere;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .hospital-unified-map {
    height: clamp(480px, calc(100dvh - 150px), 700px);
  }
  .hospital-unified-map:fullscreen {
    height: 100%;
  }
}
@media (min-width: 1024px) and (pointer: coarse) {
  .hospital-unified-map {
    grid-template-columns: minmax(300px, 34%) minmax(0, 1fr);
    align-items: start;
  }
  .unified-map-sidebar {
    max-height: 70svh;
  }
}
@media (max-width: 767px) {
  .unified-map-card {
    max-height: min(300px, 45svh);
  }
}
@media (max-width: 767px) and (orientation: landscape) {
  .hospital-unified-map {
    --hospital-map-height: clamp(200px, 75svh, 420px);
  }
  .unified-map-sidebar {
    max-height: 45svh;
  }
}
</style>

<style scoped>
@media (max-width: 767px), (pointer: coarse) {
  .hospital-unified-map {
    --hospital-map-height: clamp(200px, min(68svh, var(--hospital-viewport-height, 68svh)), 540px);
  }
}
</style>
