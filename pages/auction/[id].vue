<script setup>
import { auctionReminder } from '~/utils/shop-discovery'
import { brandDialog, showNotice } from '~/utils/brand-dialog'
import { useCopyFeedback } from '~/composables/useCopyFeedback'
const beginCopy = useCopyFeedback()
import { signalInvalidField } from '~/utils/field-feedback'
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { computed, ref, onMounted, onServerPrefetch, onUnmounted, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import {
  useHead,
  useLazyAsyncData,
  useRequestEvent,
  useSupabaseClient,
  useState,
  setResponseStatus
} from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import {
  auctionState,
  auctionCountdown,
  hasBuyNowPrice,
  readAuctionBids
} from '~/utils/auction-presentation'
import {
  MAX_BID_AMOUNT,
  validBidAmount,
  validBidReceipt,
  restoreBidIntent,
  auctionBidIncrement,
  auctionMinimumBid
} from '~/utils/auction-bid-contract'
import {
  auctionPhotos,
  auctionShareDetails,
  sampleAuctionClock,
  auctionClockNow
} from '~/utils/auction-detail'
import { isAuctionMember, canPlaceAuctionBid, memberOwnerKeys } from '~/utils/member-auth'
import { loadPromoImage } from '~/utils/auction-promo'
import { getLineMessageLink } from '~/utils/animal-inquiry'
import { formatAuctionSex } from '~/utils/incubation-sex'

const route = useRoute()
const store = useMainStore()
const track = useAnalytics()
const supabase = useSupabaseClient()
const auctionId = route.params.id
const lineContactVerified = ref(false)
watch(
  () => store.currentUser?.id,
  () => {
    lineContactVerified.value = false
  }
)

//[SEO] 為了在伺服器端渲染 (SSR) 期間就能拿到該商品資料以產生正確的 Meta
const auctionRequest = useLazyAsyncData(`auction-${auctionId}`, async (_nuxt, { signal }) => {
  if (store.auctionList && store.auctionList.length > 0) {
    const found = store.auctionList.find((a) => a.id === auctionId)
    if (found) return found
  }

  const { data, error } = await supabase
    .from('auctions')
    .select('*')
    .eq('id', auctionId)
    .abortSignal(signal)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  return data
})
const {
  data: currentAuction,
  pending,
  error: auctionLoadError,
  refresh: retryAuction
} = auctionRequest

const displayGender = computed(() => formatAuctionSex(currentAuction.value?.gender))

// SSR 直接讀取最高一筆公開出價，分享預覽不依賴瀏覽器再補讀。
const { data: initialBid } = useLazyAsyncData(`auction-highest-${auctionId}`, async () => {
  if (import.meta.client) return null
  await auctionRequest
  if (!currentAuction.value) return null
  const { data, error } = await supabase
    .from('auction_bids')
    .select('id, auction_id, user_name, amount, bid_time')
    .eq('auction_id', auctionId)
    .order('amount', { ascending: false })
    .limit(1)
  if (error) throw error
  return data || []
})
const requestEvent = useRequestEvent()
if (requestEvent) {
  onServerPrefetch(async () => {
    await auctionRequest
    setResponseStatus(requestEvent, auctionLoadError.value ? 503 : currentAuction.value ? 200 : 404)
  })
}
const photos = computed(() => auctionPhotos(currentAuction.value?.images))
const photoIndex = ref(0)
const photoEl = ref(null)
const photoRetry = ref(0)
const failedThumbnails = ref(new Set())
const selectedPhoto = computed(() => photos.value[photoIndex.value] || '')
const photoUrl = computed(() =>
  selectedPhoto.value.startsWith('/') ? selectedPhoto.value : getCleanUrl(selectedPhoto.value)
)
const onPhotoError = (event) => {
  if (event.target === photoEl.value) photoFailed.value = true
}
const checkPhoto = () => {
  const image = photoEl.value
  if (image?.complete && !image.naturalWidth) photoFailed.value = true
}
const selectPhoto = async (index) => {
  photoIndex.value = index
  photoFailed.value = false
  await nextTick()
  checkPhoto()
}
const retryPhoto = async () => {
  photoFailed.value = false
  photoRetry.value++
  await nextTick()
  checkPhoto()
}
let photoTouch = null
let photoSwipeUntil = 0
const photoTouchStart = (event) => {
  photoTouch = null
  if (event.touches.length !== 1) return
  photoSwipeUntil = 0
  const { identifier, clientX, clientY } = event.touches[0]
  photoTouch = { identifier, x: clientX, y: clientY }
}
const photoTouchEnd = (event) => {
  const start = photoTouch
  photoTouch = null
  if (!start || event.touches.length || photos.value.length < 2) return
  const touch = Array.from(event.changedTouches).find(
    ({ identifier }) => identifier === start.identifier
  )
  if (!touch) return
  const dx = touch.clientX - start.x
  const dy = touch.clientY - start.y
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    photoSwipeUntil = performance.now() + 500
    void selectPhoto(
      (photoIndex.value + (dx < 0 ? 1 : -1) + photos.value.length) % photos.value.length
    )
  }
}
const openPhoto = (event) => {
  const isTrailingClick = event.detail > 0 && performance.now() < photoSwipeUntil
  if (!selectedPhoto.value || photoFailed.value || isTrailingClick) return
  store.openLightbox({ ImageURL: selectedPhoto.value, Morph: currentAuction.value.morph })
}
watch(
  () => JSON.stringify(photos.value),
  () => {
    photoIndex.value = 0
    photoFailed.value = false
    void nextTick(checkPhoto)
  }
)
const realBids = ref([])
const photoFailed = ref(false)
let bidsRefreshTimer = null
let auctionChannel = null

const isPlacingBid = ref(false)
const bidsReady = ref(false)
const bidSummaryKnown = computed(() => bidsReady.value || Array.isArray(initialBid.value))

const currentBids = computed(() => {
  return [...realBids.value].sort((a, b) => b.amount - a.amount)
})

const highestBidAmount = computed(() => {
  if (currentBids.value.length === 0)
    return (
      (!bidsReady.value ? initialBid.value?.[0]?.amount : null) ??
      currentAuction.value?.start_price ??
      0
    )
  return currentBids.value[0].amount
})

const bidIncrement = computed(() => auctionBidIncrement(currentAuction.value?.min_increment))
const minNextBid = computed(() => {
  if (!currentAuction.value) return 0
  const hasBids = currentBids.value.length > 0 || (!bidsReady.value && initialBid.value?.length > 0)
  return auctionMinimumBid(
    currentAuction.value.start_price,
    hasBids ? highestBidAmount.value : null,
    bidIncrement.value
  )
})

const myBidAmount = ref(0)
const bidAmountTouched = ref(false)
const needsLogin = ref(false)
const pendingBid = ref(null)
const bidNotice = ref('')
const requestStorageKey = () =>
  `auction-bid-request:${auctionId}:${encodeURIComponent(pendingBid.value?.owner || memberOwnerKeys(store.currentUser)[0] || '')}`
const persistPendingBid = () => {
  try {
    if (pendingBid.value)
      sessionStorage.setItem(requestStorageKey(), JSON.stringify(pendingBid.value))
    else sessionStorage.removeItem(requestStorageKey())
  } catch {
    /* 儲存空間受限時仍可在目前頁面安全重試。 */
  }
}
const clearPendingBid = (
  intent = pendingBid.value,
  owners = memberOwnerKeys(store.currentUser)
) => {
  try {
    // 同一會員可能有舊版 email 與新版會員編號暫存，確認後必須一起清除。
    const aliases = owners.includes(intent?.owner) ? owners : []
    for (const owner of new Set([intent?.owner, ...aliases].filter(Boolean))) {
      const key = `auction-bid-request:${auctionId}:${encodeURIComponent(owner)}`
      // 離頁後舊回執仍可能抵達，不能刪除同帳號在新頁面建立的另一筆請求。
      const saved = restoreBidIntent(sessionStorage.getItem(key), auctionId, owners)
      if (!saved || saved.requestId === intent.requestId) sessionStorage.removeItem(key)
    }
  } catch {
    /* 不影響本頁狀態清理。 */
  }
  if (pendingBid.value?.requestId === intent?.requestId) pendingBid.value = null
}
const restorePendingBid = () => {
  if (!import.meta.client || pendingBid.value || !canPlaceAuctionBid(store.currentUser)) return
  try {
    const saved = memberOwnerKeys(store.currentUser)
      .map((owner) => {
        try {
          return restoreBidIntent(
            sessionStorage.getItem(`auction-bid-request:${auctionId}:${encodeURIComponent(owner)}`),
            auctionId,
            memberOwnerKeys(store.currentUser)
          )
        } catch {
          return null
        }
      })
      .find(Boolean)
    if (saved) {
      pendingBid.value = saved
      myBidAmount.value = saved.amount
      bidAmountTouched.value = true
      customNickname.value = saved.nickname
      bidNotice.value = '上一筆出價結果待確認，請重試同一筆出價。'
    }
  } catch {
    /* 忽略無效的本機暫存。 */
  }
}
watch(
  () => [
    store.currentUser?.id || '',
    store.currentUser,
    memberOwnerKeys(store.currentUser).join('|')
  ],
  ([ownerId], [previousOwnerId]) => {
    needsLogin.value = false
    if (
      ownerId !== previousOwnerId ||
      (pendingBid.value && !memberOwnerKeys(store.currentUser).includes(pendingBid.value.owner))
    ) {
      // 保留原帳號的待確認暫存，但不可顯示在另一個帳號上。
      pendingBid.value = null
      bidNotice.value = ''
      bidAmountTouched.value = false
      myBidAmount.value = minNextBid.value
      customNickname.value = ''
    }
    restorePendingBid()
  }
)
const isBidsExpanded = ref(false)
const nicknameField = ref(null)
const amountField = ref(null)
const bidFieldError = ref(null)
function showBidFieldError(field, message) {
  bidFieldError.value = { field, message }
  signalInvalidField(field)
}
const customNickname = ref('')

watch(
  minNextBid,
  (newVal) => {
    if (!bidAmountTouched.value && !pendingBid.value) {
      myBidAmount.value = newVal
    }
  },
  { immediate: true }
)

const bidsLoading = ref(false)
const bidsError = ref('')
const metadataError = ref('')
let bidsController = null
let metadataBusy = false
let metadataController = null
let readRevision = 0
const invalidateReads = () => {
  readRevision++
  bidsController?.abort()
  metadataController?.abort()
  bidsLoading.value = false
  metadataBusy = false
}
let disposed = false
let bidsRefreshPending = false
let metadataRefreshPending = false
const loadBids = async (id = auctionId) => {
  if (disposed) return
  if (bidsLoading.value || isPlacingBid.value) {
    bidsRefreshPending = true
    return
  }
  bidsRefreshPending = false
  const revision = readRevision
  bidsLoading.value = true
  const controller = new AbortController()
  bidsController = controller
  try {
    const rows = await readAuctionBids(
      supabase,
      [id],
      'id, auction_id, user_name, amount, bid_time',
      controller.signal
    )
    if (disposed || controller.signal.aborted || revision !== readRevision) return
    realBids.value = rows
    bidsReady.value = true
    bidsError.value = ''
  } catch {
    if (!disposed && !controller.signal.aborted && revision === readRevision)
      bidsError.value = '出價紀錄無法更新，請重試；目前顯示的資料可能不是最新。'
  } finally {
    if (bidsController === controller) {
      bidsLoading.value = false
      // 讀取期間收到的新事件合併補讀，不等待下一輪定時更新。
      if (bidsRefreshPending && !disposed && !isPlacingBid.value) void loadBids(id)
    }
  }
}
const refreshMetadata = async () => {
  if (disposed) return
  if (pending.value || metadataBusy || isPlacingBid.value) {
    metadataRefreshPending = true
    return
  }
  metadataRefreshPending = false
  const revision = readRevision
  const controller = new AbortController()
  metadataController = controller
  metadataBusy = true
  try {
    const { data, error } = await supabase
      .from('auctions')
      .select('*')
      .eq('id', auctionId)
      .abortSignal(controller.signal)
      .maybeSingle()
    if (error) throw error
    if (disposed || controller.signal.aborted || revision !== readRevision) return
    currentAuction.value = data
    metadataError.value = ''
  } catch {
    if (!disposed && !controller.signal.aborted && revision === readRevision)
      metadataError.value = '場次資料無法更新，請重試。'
  } finally {
    if (metadataController === controller) {
      metadataBusy = false
      if (metadataRefreshPending && !disposed && !isPlacingBid.value) void refreshMetadata()
    }
  }
}
watch(pending, (loading) => {
  if (!loading && metadataRefreshPending) void refreshMetadata()
})
const refreshAuction = async () => {
  await Promise.all([loadBids(), refreshMetadata(), syncClock()])
}
const resumeRefresh = () => {
  if (!document.hidden) void refreshAuction()
}
watch(
  () => store.auctionList.find((a) => a.id === auctionId),
  (item, old) => {
    if ((item || old) && import.meta.client) void refreshMetadata()
  },
  { deep: true }
)

const serverEpoch = useState(`auction-time-${auctionId}`, () =>
  import.meta.server ? Date.now() : null
)
let clockAnchor = {
  epoch: serverEpoch.value || 0,
  monotonic: import.meta.client ? performance.now() : 0
}
const now = ref(clockAnchor.epoch)
const confirmedForReminder = ref(0)
const remindersEnabled = ref(false)
watch(
  () => memberOwnerKeys(store.currentUser).join('|'),
  () => {
    confirmedForReminder.value = 0
  }
)
const reminderText = computed(() =>
  remindersEnabled.value && !metadataError.value
    ? auctionReminder(
        currentAuction.value,
        now.value,
        confirmedForReminder.value,
        bidsReady.value && !bidsError.value ? Number(highestBidAmount.value) : 0
      )
    : ''
)
const clockReady = ref(serverEpoch.value !== null)
let clockBusy = false
const syncClock = async () => {
  if (clockBusy || disposed) return
  clockBusy = true
  const sentAt = performance.now()
  try {
    const result = await $fetch('/api/server-time', { retry: 0, timeout: 4000, cache: 'no-store' })
    if (disposed) return
    const anchor = sampleAuctionClock(result.serverTime, sentAt, performance.now())
    if (anchor) {
      clockAnchor = anchor
      now.value = anchor.epoch
      clockReady.value = true
    }
  } catch {
    /* 使用最近一次伺服器時間繼續推進，下次恢復連線時重試。 */
  } finally {
    clockBusy = false
  }
}
let timer = null

onMounted(() => {
  if (import.meta.client) {
    restorePendingBid()
    checkPhoto()
    void refreshAuction()
    // 即時通知只觸發重新讀取公開資料，不能直接把事件中的舊快照覆寫到畫面。
    auctionChannel = supabase
      .channel(`auction-detail-${auctionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'auction_bids',
          filter: `auction_id=eq.${auctionId}`
        },
        resumeRefresh
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'auctions', filter: `id=eq.${auctionId}` },
        resumeRefresh
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') resumeRefresh()
      })
    bidsRefreshTimer = setInterval(resumeRefresh, 15000)
    document.addEventListener('visibilitychange', resumeRefresh)
    window.addEventListener('online', resumeRefresh)
    timer = setInterval(() => {
      now.value = auctionClockNow(clockAnchor, performance.now())
    }, 1000)
  }
})

onUnmounted(() => {
  disposed = true
  invalidateReads()
  promoController?.abort()
  if (import.meta.client) {
    if (auctionChannel) void supabase.removeChannel(auctionChannel)
    document.removeEventListener('visibilitychange', resumeRefresh)
    window.removeEventListener('online', resumeRefresh)
  }
  if (import.meta.client) {
    if (timer) clearInterval(timer)
    if (bidsRefreshTimer) clearInterval(bidsRefreshTimer)
  }
})

const getAuctionStatus = (item) => auctionState(item, now.value)

const isEndingSoon = (item) => {
  if (!item) return false
  if (getAuctionStatus(item).status !== 'active') return false
  const diff = new Date(item.end_time).getTime() - now.value
  return diff > 0 && diff <= 180000
}

const getCountdownText = (item) =>
  clockReady.value ? auctionCountdown(item, now.value) : '時間同步中'

const formatTime = (isoString) => {
  if (!isoString) return ''
  const d = new Date(isoString)
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`
}

const formatPrice = (value) => {
  const amount = Number(value)
  if (value == null || value === '' || !Number.isFinite(amount)) return 'NT$ —'
  return `NT$ ${amount.toLocaleString('zh-TW')}`
}

const auctionPublisher = {
  '@type': 'Organization',
  name: 'Gencko Breeding Studio',
  alternateName: ['Gencko Studio'],
  url: 'https://www.genckobreeding.com',
  logo: 'https://cdn.jsdelivr.net/gh/zzes50708/gencko-assets@main/img/11.png',
  sameAs: [
    'https://www.instagram.com/gencko_breeding',
    'https://www.facebook.com/profile.php?id=61579393505049',
    'https://line.me/R/ti/p/@219abdzn'
  ]
}

// 動態生成 SEO 與社群分享卡片 (Open Graph) 資料
const siteData = computed(() => {
  if (currentAuction.value) {
    const a = currentAuction.value
    const summary = auctionShareDetails(a, {
      known: bidSummaryKnown.value,
      highest: bidsReady.value
        ? (currentBids.value[0]?.amount ?? null)
        : (initialBid.value?.[0]?.amount ?? null),
      now: now.value
    })
    const isEnded = summary.status === 'ended'
    const sexSym = a.gender === '公' ? '♂' : a.gender === '母' ? '♀' : ''
    const baseTitle = `${a.morph}${sexSym ? ' ' + sexSym : ''}`
    const title = summary.title
    const desc = summary.desc
    const img = photos.value.length
      ? getCleanUrl(photos.value[0])
      : 'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
    const url = `https://www.genckobreeding.com/auction/${a.id}`
    const endIso = Number.isFinite(Date.parse(a.end_time))
      ? new Date(a.end_time).toISOString()
      : null

    // 競標個體資訊不宣稱目前出價就是可成交的售價。
    const product = {
      '@type': 'Product',
      '@id': `${url}#product`,
      name: `${a.morph}${sexSym ? ' ' + sexSym : ''} - ${a.id}`,
      image: [img],
      description: desc,
      sku: a.id,
      productID: a.id,
      category: '寵物 > 爬蟲 > 守宮',
      brand: { '@type': 'Brand', name: 'Gencko Breeding Studio' },
      additionalProperty: [
        ...(a.gender
          ? [{ '@type': 'PropertyValue', name: '性別', value: formatAuctionSex(a.gender) }]
          : []),
        ...(a.birth_year
          ? [{ '@type': 'PropertyValue', name: '孵化日', value: a.birth_year }]
          : []),
        ...(a.diet ? [{ '@type': 'PropertyValue', name: '飲食', value: a.diet }] : []),
        ...(a.feeding_freq
          ? [{ '@type': 'PropertyValue', name: '餵食頻率', value: a.feeding_freq }]
          : []),
        ...(a.tongs_fed ? [{ '@type': 'PropertyValue', name: '夾食訓練', value: a.tongs_fed }] : [])
      ]
    }

    // WebPage 包覆
    const webPageLd = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': url,
      url: url,
      name: title,
      inLanguage: 'zh-TW',
      isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
      primaryImageOfPage: { '@type': 'ImageObject', url: img },
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['.m-gender', '.bid-amount']
      },
      mainEntity: product
    }

    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '首頁',
          item: 'https://www.genckobreeding.com/home'
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: SITE_NAV_LABELS['/auction'],
          item: 'https://www.genckobreeding.com/auction'
        },
        { '@type': 'ListItem', position: 3, name: baseTitle, item: url }
      ]
    }

    return {
      ...summary,
      title,
      desc,
      img,
      url,
      isEnded,
      currentPrice: summary.currentPrice,
      buyNowPrice: a.buy_now_price || null,
      endIso,
      script: [
        { type: 'application/ld+json', innerHTML: serializeJsonLd(webPageLd) },
        { type: 'application/ld+json', innerHTML: serializeJsonLd(breadcrumb) }
      ]
    }
  }
  return {
    ...auctionShareDetails(null, { error: !!auctionLoadError.value }),
    img: 'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85',
    url: `https://www.genckobreeding.com/auction/${auctionId}`,
    isEnded: false,
    currentPrice: null,
    buyNowPrice: null,
    endIso: null,
    script: []
  }
})

useHead({
  title: computed(() => siteData.value.title),
  meta: [
    { name: 'description', content: computed(() => siteData.value.desc) },
    // 已結標的競標 → noindex（避免過期內容污染索引）
    {
      name: 'robots',
      content: computed(() =>
        siteData.value.indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow'
      )
    },
    // Open Graph
    { property: 'og:title', content: computed(() => siteData.value.title) },
    { property: 'og:description', content: computed(() => siteData.value.desc) },
    { property: 'og:image', content: computed(() => siteData.value.img) },
    { property: 'og:image:alt', content: computed(() => `${siteData.value.title} - 守宮競標`) },
    { property: 'og:url', content: computed(() => siteData.value.url) },
    { property: 'og:type', content: 'website' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: computed(() => siteData.value.title) },
    { name: 'twitter:description', content: computed(() => siteData.value.desc) },
    { name: 'twitter:image', content: computed(() => siteData.value.img) },
    { name: 'twitter:label1', content: computed(() => siteData.value.priceLabel) },
    {
      name: 'twitter:data1',
      content: computed(() =>
        siteData.value.currentPrice !== null ? `NT$ ${siteData.value.currentPrice}` : '資料更新中'
      )
    },
    {
      name: 'twitter:label2',
      content: computed(() => (siteData.value.status === 'active' ? '結標時間' : '狀態'))
    },
    {
      name: 'twitter:data2',
      content: computed(() =>
        siteData.value.status !== 'active'
          ? currentAuction.value
            ? getAuctionStatus(currentAuction.value).text
            : '資料待確認'
          : siteData.value.endIso
            ? new Date(siteData.value.endIso).toLocaleString('zh-TW', { hour12: false })
            : ''
      )
    }
  ],
  link: [{ rel: 'canonical', href: computed(() => siteData.value.url) }],
  script: computed(() => siteData.value.script || [])
})

const placeBid = async () => {
  if (isPlacingBid.value || disposed) return
  if (!canPlaceAuctionBid(store.currentUser) || needsLogin.value) {
    showNotice('請先使用 LINE 登入後再出價。')
    return
  }
  const owner = memberOwnerKeys(store.currentUser)[0]
  if (!pendingBid.value && !lineContactVerified.value) {
    bidNotice.value = '請先完成官方 LINE 聯絡驗證後再出價'
    return
  }
  if (pendingBid.value && !memberOwnerKeys(store.currentUser).includes(pendingBid.value.owner)) {
    showNotice('請使用原出價帳號登入，確認上一筆出價結果。')
    return
  }
  const retrying = !!pendingBid.value
  if (!pendingBid.value) {
    if (!bidsReady.value || bidsError.value || metadataError.value) return
    if (!clockReady.value) {
      showNotice('正在同步競標時間，請稍候再試。')
      return
    }
    if (!currentAuction.value || getAuctionStatus(currentAuction.value).status !== 'active') {
      showNotice('此競標已結束，無法再出價。')
      return
    }
    const amount = Number(myBidAmount.value)
    if (!validBidAmount(amount)) {
      showBidFieldError(amountField.value, '請輸入有效的正整數金額。')
      return
    }
    if (amount < minNextBid.value) {
      showBidFieldError(
        amountField.value,
        `目前最低出價為 ${formatPrice(minNextBid.value)}，請自行調整金額。`
      )
      return
    }
    const nickname = customNickname.value.trim()
    if ([...nickname].length > 15) {
      showBidFieldError(nicknameField.value, '暱稱不可超過 15 個字。')
      return
    }
    const accepted = await brandDialog.ask(
      `確認出價 ${formatPrice(amount)}？\n${currentAuction.value.morph}（${auctionId}）\n公開名稱：${nickname || '系統匿名'}${nickname ? '（完整顯示，不遮蔽）' : ''}\n送出後無法自行撤回。`,
      '確認出價'
    )
    if (!accepted) return
    if (disposed || isPlacingBid.value || pendingBid.value) return
    if (
      !memberOwnerKeys(store.currentUser).includes(owner) ||
      !canPlaceAuctionBid(store.currentUser) ||
      needsLogin.value ||
      !lineContactVerified.value ||
      !bidsReady.value ||
      bidsError.value ||
      metadataError.value ||
      !clockReady.value ||
      !currentAuction.value ||
      getAuctionStatus(currentAuction.value).status !== 'active' ||
      amount < minNextBid.value ||
      Number(myBidAmount.value) !== amount ||
      customNickname.value.trim() !== nickname
    ) {
      showNotice('競標資訊或出價內容已變更，請重新確認後再出價。')
      return
    }
    pendingBid.value = { requestId: crypto.randomUUID(), auctionId, amount, nickname, owner }
    persistPendingBid()
  }
  const intent = { ...pendingBid.value }
  const intentOwners = memberOwnerKeys(store.currentUser)
  bidAmountTouched.value = true
  isPlacingBid.value = true
  bidNotice.value = ''
  invalidateReads()
  try {
    const result = await $fetch(`/api/auctions/${encodeURIComponent(auctionId)}/bid`, {
      method: 'POST',
      retry: 0,
      timeout: 15000,
      body: { amount: intent.amount, nickname: intent.nickname, requestId: intent.requestId }
    })
    if (!validBidReceipt(result, auctionId, intent.amount)) throw new Error('回執不完整')
    clearPendingBid(intent, intentOwners)
    if (disposed || !memberOwnerKeys(store.currentUser).includes(intent.owner)) return
    if (!realBids.value.some((bid) => bid.id === result.bid.id)) realBids.value.push(result.bid)
    // 重試回執是原成交快照，不能倒退其他出價已延長的截止；完整場次仍由補查核對。
    const currentEnd = Date.parse(currentAuction.value?.end_time)
    if (!Number.isFinite(currentEnd) || Date.parse(result.auction.end_time) > currentEnd)
      currentAuction.value = { ...currentAuction.value, end_time: result.auction.end_time }
    isBidsExpanded.value = true
    bidNotice.value = `已確認出價 ${formatPrice(intent.amount)}。`
    confirmedForReminder.value = Math.max(confirmedForReminder.value, Number(intent.amount))
    track('bid_success', { item_id: auctionId, extended: !!result.extended, surface: 'auction' })
    showNotice(result.extended ? '出價成功！結標時間已自動延長 3 分鐘。' : '出價成功！')
  } catch (err) {
    const detail = err?.data?.data
    const status = err?.statusCode || err?.response?.status
    // 明確拒絕才解除待確認；連線中斷可能已成立，必須保留原請求編號。
    const rejected =
      detail?.outcome === 'rejected' ||
      (detail?.outcome === 'not_submitted' && !retrying && status !== 401)
    if (rejected) clearPendingBid(intent, intentOwners)
    if (disposed || !memberOwnerKeys(store.currentUser).includes(intent.owner)) return
    if (rejected || status === 401) {
      track('bid_failed', {
        surface: 'auction',
        outcome: status === 401 ? 'login_required' : 'rejected'
      })
      if (status === 401) needsLogin.value = true
      bidNotice.value = err?.data?.message || '此筆出價未成立，請確認最新資料。'
    } else {
      track('bid_failed', { surface: 'auction', outcome: 'pending' })
      bidNotice.value = `出價 ${formatPrice(intent.amount)} 的結果待確認，請重試同一筆出價；不會重複成立。`
    }
    showNotice(bidNotice.value)
  } finally {
    invalidateReads()
    isPlacingBid.value = false
    if (!disposed) void refreshAuction()
  }
}

const mayInquireBuyNow = computed(
  () =>
    hasBuyNowPrice(currentAuction.value) &&
    getAuctionStatus(currentAuction.value).status === 'active' &&
    bidsReady.value &&
    !bidsError.value &&
    !metadataError.value &&
    !pendingBid.value &&
    !isPlacingBid.value &&
    (currentBids.value.length === 0 ||
      highestBidAmount.value < Number(currentAuction.value.buy_now_price))
)
const buyNow = async () => {
  const price = currentAuction.value?.buy_now_price
  if (!mayInquireBuyNow.value) return
  if (
    (await brandDialog.ask(
      `前往官方 LINE 詢問直購（${formatPrice(currentAuction.value.buy_now_price)}）？\n此操作不會保留個體或結束競標，請以工作室確認為準。`,
      '詢問直購'
    )) &&
    !disposed &&
    mayInquireBuyNow.value &&
    currentAuction.value.buy_now_price === price
  ) {
    window.open(
      getLineMessageLink(
        'https://line.me/R/ti/p/@219abdzn',
        `Hi Gencko，我想詢問直購競標個體 ${currentAuction.value.morph}\n編號：${currentAuction.value.id}\n頁面直購價：${formatPrice(currentAuction.value.buy_now_price)}\n請協助確認是否仍可直購。\nhttps://www.genckobreeding.com/auction/${encodeURIComponent(currentAuction.value.id)}`
      ),
      '_blank'
    )
  }
}

// 🌟 方案一：原生系統分享
const shareMessage = ref('')
const manualShareUrl = ref('')
const shareLink = async () => {
  shareMessage.value = ''
  manualShareUrl.value = ''
  const feedback = beginCopy()
  const url = window.location.href
  if (navigator.share) {
    try {
      await navigator.share({
        title: siteData.value.title,
        text: siteData.value.desc,
        url: window.location.href
      })
      return
    } catch (err) {
      if (err?.name === 'AbortError') return
    }
  }
  try {
    if (!feedback.current() || url !== window.location.href) return
    await navigator.clipboard.writeText(window.location.href)
    if (!feedback.current() || url !== window.location.href) return
    feedback.success()
    shareMessage.value = '連結已複製'
  } catch {
    if (!feedback.current() || url !== window.location.href) return
    shareMessage.value = '無法自動複製，請選取下方連結手動複製。'
    manualShareUrl.value = window.location.href
  }
}

// 🌟 方案二：生成正方形 IG 宣傳圖卡 (Canvas 升級版)
const generatedImage = ref(null)
const isGenerating = ref(false)
let promoController = null
const promoPagePath = route.path
const promoTriggerEl = ref(null)
const promoModal = useHistoryModal('auction-promo', () => Boolean(generatedImage.value))
const promoDialogEl = promoModal.dialog

const generatePromo = async () => {
  if (!currentAuction.value || isGenerating.value || route.path !== promoPagePath) return
  isGenerating.value = true
  const controller = new AbortController()
  promoController = controller

  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1080
    const ctx = canvas.getContext('2d')

    if (!ctx) throw new Error('此瀏覽器無法產生圖片，請改用分享連結。')
    const targetUrl = photoUrl.value
    const img = targetUrl ? await loadPromoImage(targetUrl, { signal: controller.signal }) : null
    if (disposed || route.path !== promoPagePath || controller.signal.aborted) return
    const imgAreaHeight = 820
    if (img) {
      ctx.filter = 'blur(40px)'
      const bgScale = Math.max(1080 / img.width, imgAreaHeight / img.height)
      const bgW = img.width * bgScale
      const bgH = img.height * bgScale
      ctx.drawImage(img, (1080 - bgW) / 2, (imgAreaHeight - bgH) / 2, bgW, bgH)
      ctx.filter = 'none'
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'
      ctx.fillRect(0, 0, 1080, imgAreaHeight)
      const scale = Math.min(1080 / img.width, imgAreaHeight / img.height)
      const w = img.width * scale
      const h = img.height * scale
      ctx.drawImage(img, (1080 - w) / 2, (imgAreaHeight - h) / 2, w, h)
    } else {
      ctx.fillStyle = '#f4f1eb'
      ctx.fillRect(0, 0, 1080, imgAreaHeight)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#27251f'
      ctx.font = '900 110px Arial, sans-serif'
      ctx.fillText('GENCKO', 540, 380)
      ctx.fillStyle = '#77736b'
      ctx.font = '32px sans-serif'
      ctx.fillText('照片尚未提供', 540, 470)
    }

    // 底部資訊背景
    ctx.fillStyle = '#FF4500'
    ctx.fillRect(0, imgAreaHeight, 1080, 1080 - imgAreaHeight)

    // 繪製文字
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'left'

    ctx.font = 'bold 75px sans-serif'
    ctx.fillText(currentAuction.value.morph.substring(0, 16), 50, 930)

    // 不顯示價格，顯示狀態與性別
    ctx.font = 'bold 45px sans-serif'
    const statusTxt = getAuctionStatus(currentAuction.value).text
    const genderTxt =
      currentAuction.value.gender && currentAuction.value.gender !== '未定'
        ? `(${displayGender.value})`
        : ''
    ctx.fillText(`${statusTxt}   ${genderTxt}`, 50, 1010)

    // 品牌 Logo 文字
    ctx.textAlign = 'right'
    ctx.font = '900 65px Arial, sans-serif'
    ctx.fillText('GENCKO', 1030, 930)
    ctx.font = 'bold 35px Arial, sans-serif'
    ctx.fillText('STUDIO', 1030, 1000)

    generatedImage.value = canvas.toDataURL('image/jpeg', 0.9)
    promoModal.open()
  } catch (err) {
    if (disposed || route.path !== promoPagePath || err?.name === 'AbortError') return
    showNotice(
      err?.name === 'SecurityError'
        ? '圖片無法匯出，請改用分享連結。'
        : err?.message || '圖卡生成失敗，請稍後重試。'
    )
  } finally {
    isGenerating.value = false
  }
}

const closePromo = () => promoModal.close()
function onBidInput() {
  bidAmountTouched.value = true
  bidFieldError.value = null
}
</script>

<template>
  <div class="site-document-page auction-page-wrapper">
    <!-- SEO：sr-only h1（爬蟲可讀、視覺隱藏；視覺主標題用 h2 維持原版面） -->
    <h1 v-if="currentAuction && !auctionLoadError" class="sr-only">
      {{ currentAuction.morph }}
      <template v-if="currentAuction.gender && currentAuction.gender !== '未定'">
        （{{ displayGender }}）
      </template>
      守宮競標｜Gencko Breeding Studio
    </h1>
    <TheBackButton
      v-if="pending || (currentAuction && !auctionLoadError)"
      fallback="/auction"
      text="返回列表"
    />

    <div v-if="pending" class="loading-state">
      <div class="loader"></div>
      <p>載入競標資料中...</p>
    </div>

    <div v-else-if="auctionLoadError" class="not-found" role="alert">
      <h1>競標資料載入失敗</h1>
      <button type="button" class="btn-app btn-app--secondary" @click="retryAuction">重試</button>
      <TheBackButton fallback="/auction" text="返回競標列表" wrapper-class="not-found__action" />
    </div>
    <div v-else-if="currentAuction" class="detail-layout">
      <div class="left-col">
        <div
          class="auction-gallery"
          @touchstart.passive="photoTouchStart"
          @touchend.passive="photoTouchEnd"
          @touchcancel="photoTouch = null"
        >
          <button
            type="button"
            v-if="selectedPhoto && !photoFailed"
            class="main-img"
            aria-label="放大競標商品圖片"
            @click="openPhoto"
            @keydown.right.prevent="selectPhoto((photoIndex + 1) % photos.length)"
            @keydown.left.prevent="selectPhoto((photoIndex - 1 + photos.length) % photos.length)"
          >
            <img
              ref="photoEl"
              :key="`${selectedPhoto}:${photoRetry}`"
              :src="photoUrl"
              :alt="`${currentAuction.morph}，照片 ${photoIndex + 1}`"
              @error="onPhotoError"
              loading="eager"
              decoding="async"
            />
            <div class="zoom-hint">點擊放大圖片</div>
          </button>
          <div v-else class="auction-photo-error" role="status">
            <span>{{ selectedPhoto ? '照片載入失敗' : '照片尚未提供' }}</span>
            <button
              v-if="selectedPhoto"
              type="button"
              class="btn-app btn-app--ghost btn-app--sm"
              @click="retryPhoto"
            >
              重新載入照片
            </button>
          </div>
          <div
            v-if="photos.length > 1"
            class="auction-photo-controls"
            role="group"
            aria-label="競標照片切換"
          >
            <button
              v-for="(photo, index) in photos"
              :key="index"
              type="button"
              class="btn-app btn-app--icon btn-app--sm photo-number"
              :aria-label="`查看第 ${index + 1} 張照片`"
              :aria-pressed="photoIndex === index"
              @click="selectPhoto(index)"
            >
              <img
                v-if="!failedThumbnails.has(photo)"
                :src="getCleanUrl(photo, 160)"
                alt=""
                loading="lazy"
                decoding="async"
                @error="failedThumbnails.add(photo)"
              />
              <span>{{ index + 1 }}</span>
            </button>
            <button
              type="button"
              class="btn-app btn-app--icon btn-app--sm photo-arrow"
              aria-label="上一張照片"
              @click="selectPhoto((photoIndex - 1 + photos.length) % photos.length)"
            >
              ←
            </button>
            <button
              type="button"
              class="btn-app btn-app--icon btn-app--sm photo-arrow"
              aria-label="下一張照片"
              @click="selectPhoto((photoIndex + 1) % photos.length)"
            >
              →
            </button>
          </div>
          <span v-if="photos.length > 1" class="photo-page-count" aria-hidden="true">
            {{ photoIndex + 1 }} / {{ photos.length }}
          </span>
          <span v-if="photos.length > 1" class="sr-only" aria-live="polite">
            目前顯示第 {{ photoIndex + 1 }} 張，共 {{ photos.length }} 張
          </span>
        </div>
      </div>

      <div class="right-col">
        <div class="header-info">
          <ClientOnly>
            <div
              class="status-badge"
              role="status"
              :aria-label="`競標狀態：${getAuctionStatus(currentAuction).text}`"
              :class="getAuctionStatus(currentAuction).class"
            >
              {{ getAuctionStatus(currentAuction).text }}
            </div>
            <template #fallback>
              <div class="status-badge badge-active">計算中</div>
            </template>
          </ClientOnly>
          <h2 class="page-title">
            {{ currentAuction.morph }}
            <span class="m-gender" v-if="currentAuction.gender && currentAuction.gender !== '未定'">
              ({{ displayGender }})
            </span>
          </h2>
        </div>

        <p v-if="metadataError" role="alert">
          {{ metadataError }}
          <button class="btn-app btn-app--secondary" type="button" @click="refreshAuction">
            重試
          </button>
        </p>
        <div class="quote">
          <div class="price-dashboard">
            <div class="price-row">
              <span class="p-lbl">
                {{ bidsReady && !currentBids.length ? '起標價：' : '最高出價：' }}
              </span>
              <span class="highest-price">
                {{ bidSummaryKnown ? formatPrice(highestBidAmount) : '等待出價資料' }}
              </span>
            </div>
            <div class="price-row sub">
              <span>最低增額：{{ formatPrice(bidIncrement) }}</span>
              <span v-if="hasBuyNowPrice(currentAuction)">
                直購價：{{ formatPrice(currentAuction.buy_now_price) }}
              </span>
            </div>
          </div>

          <ClientOnly>
            <div
              class="timer-box"
              role="timer"
              aria-label="競標剩餘時間"
              :class="{ 'ending-soon': isEndingSoon(currentAuction) }"
            >
              <div class="timer-title">
                {{ getAuctionStatus(currentAuction).status === 'active' ? '剩餘時間' : '場次狀態' }}
              </div>
              <div class="timer-value">{{ getCountdownText(currentAuction) }}</div>
              <div class="timer-note">結標前 3 分鐘出價自動延長。</div>
            </div>
            <template #fallback>
              <div class="timer-box" role="timer" aria-label="競標剩餘時間">
                <div class="timer-title">剩餘時間</div>
                <div class="timer-value">時間計算中</div>
              </div>
            </template>
          </ClientOnly>
        </div>
        <div class="bid-panel">
          <ClientOnly>
            <p v-if="bidNotice" role="status" class="bid-hint">{{ bidNotice }}</p>
            <div
              class="action-box"
              v-if="getAuctionStatus(currentAuction).status === 'active' || pendingBid"
            >
              <template v-if="canPlaceAuctionBid(store.currentUser) && !needsLogin">
                <div class="user-info-box">
                  <span v-if="store.currentUser.type === 'line'" class="u-name">
                    LINE：{{ store.currentUser.name }}
                  </span>
                  <span v-else class="u-name">Google：{{ store.currentUser.email }}</span>
                  <button
                    type="button"
                    @click="store.logout"
                    class="btn-app btn-app--ghost btn-app--xs btn-logout"
                  >
                    登出
                  </button>
                </div>
                <div class="nick-input-wrap">
                  <AuctionLineContact
                    :auction-id="auctionId"
                    :member-id="store.currentUser.id"
                    @verified="lineContactVerified = $event"
                  />
                  <input
                    type="text"
                    v-model="customNickname"
                    ref="nicknameField"
                    :aria-invalid="!!bidFieldError && bidFieldError.field === nicknameField"
                    @input="bidFieldError = null"
                    placeholder="選填暱稱（填寫內容會完整公開）"
                    class="nick-input"
                    aria-label="自訂顯示暱稱"
                    :aria-describedby="
                      bidFieldError?.field === nicknameField
                        ? 'nickname-public-notice bid-error'
                        : 'nickname-public-notice'
                    "
                  />
                  <p id="nickname-public-notice" class="bid-hint">
                    未填時由系統匿名顯示；填寫後會完整公開你輸入的文字，不會再遮蔽。請勿填本名、電話等個人資料。
                  </p>
                </div>
                <div id="bid-minimum" class="bid-hint">
                  您的出價必須 ≥ {{ formatPrice(minNextBid) }}
                </div>
                <div class="input-group ui-field-group">
                  <span class="currency">NT$</span>
                  <input
                    type="number"
                    v-model="myBidAmount"
                    ref="amountField"
                    :aria-describedby="
                      bidFieldError?.field === amountField ? 'bid-error bid-minimum' : 'bid-minimum'
                    "
                    :aria-invalid="!!bidFieldError && bidFieldError.field === amountField"
                    @input="onBidInput"
                    :disabled="isPlacingBid || !!pendingBid"
                    :max="MAX_BID_AMOUNT"
                    :min="minNextBid"
                    :step="bidIncrement"
                    aria-label="出價金額"
                  />
                </div>
                <p v-if="bidFieldError" role="alert" id="bid-error" class="bid-hint">
                  {{ bidFieldError.message }}
                </p>
                <div class="action-buttons">
                  <button
                    type="button"
                    class="btn-app btn-app--primary btn-app--md btn-bid"
                    :aria-busy="isPlacingBid"
                    @click="placeBid"
                    :disabled="
                      isPlacingBid ||
                      (!pendingBid &&
                        (!bidsReady || !!bidsError || !!metadataError || !lineContactVerified))
                    "
                  >
                    {{ isPlacingBid ? '處理中...' : pendingBid ? '重試同一筆出價' : '確認出價' }}
                  </button>
                  <button
                    type="button"
                    v-if="hasBuyNowPrice(currentAuction)"
                    class="btn-app btn-app--secondary btn-app--md btn-buy-now"
                    :disabled="!mayInquireBuyNow"
                    @click="buyNow"
                  >
                    詢問直購（{{ formatPrice(currentAuction.buy_now_price) }}）
                  </button>
                </div>
                <p
                  v-if="
                    hasBuyNowPrice(currentAuction) &&
                    currentBids.length &&
                    highestBidAmount >= Number(currentAuction.buy_now_price)
                  "
                  class="bid-hint"
                >
                  目前出價已達直購價，請依競標出價。
                </p>
                <p v-if="currentAuction.workflow_enabled" class="bid-hint">
                  得標後請在本頁複製訊息至官方 LINE 領標，並於結標後 24
                  小時內付款；逾期會限制網站出價。
                </p>
              </template>

              <template v-else>
                <div class="login-prompt">
                  <p>競標出價請使用 LINE 登入；Google 僅供管理與查閱歷史紀錄。</p>
                  <button
                    type="button"
                    @click="store.loginWithLine"
                    class="btn-login-line btn-app btn-app--primary btn-app--md"
                  >
                    LINE 登入
                  </button>
                </div>
              </template>
            </div>
            <div class="action-box ended" v-else>
              {{ getAuctionStatus(currentAuction).text }}
              <template v-if="getAuctionStatus(currentAuction).status === 'ended'">
                <br />
                <span v-if="!bidsReady || bidsError">得標結果待確認</span>
                <span v-else class="winner-name">
                  {{
                    currentBids.length
                      ? `最高出價者：${currentBids[0].user_name}（結果以工作室確認為準）`
                      : '無出價紀錄'
                  }}
                </span>
              </template>
              <div
                v-if="
                  !isAuctionMember(store.currentUser) &&
                  getAuctionStatus(currentAuction).status === 'ended'
                "
                class="login-prompt"
              >
                <p>得標者請使用出價時的帳號登入，複製確認訊息至官方 LINE 領標。</p>
                <button
                  type="button"
                  class="btn-login-line btn-app btn-app--primary btn-app--md"
                  @click="store.loginWithLine"
                >
                  LINE 登入
                </button>
                <button
                  type="button"
                  class="btn-login-google btn-app btn-app--ghost btn-app--md"
                  @click="store.loginWithGoogle"
                >
                  Google 登入
                </button>
              </div>
            </div>
            <AuctionWinnerClaim
              v-if="
                getAuctionStatus(currentAuction).status === 'ended' &&
                isAuctionMember(store.currentUser)
              "
              :auction-id="auctionId"
              :member-id="store.currentUser.id"
              :key="store.currentUser.id"
            />
          </ClientOnly>
        </div>
        <div
          class="lot-reminder"
          v-if="['active', 'scheduled'].includes(getAuctionStatus(currentAuction).status)"
        >
          <label>
            <input v-model="remindersEnabled" type="checkbox" />
            本頁開標與結標前 10 分鐘提醒
          </label>
          <small v-if="remindersEnabled">
            請保持此頁開啟。本頁成功出價後，若有更高出價也會提醒。
          </small>
          <p role="status" aria-live="polite">
            <strong>{{ reminderText }}</strong>
          </p>
        </div>
        <div class="bid-history">
          <div class="history-header">
            <h3>出價紀錄 ({{ currentBids.length }})</h3>
            <button
              type="button"
              v-if="currentBids.length > 1"
              :aria-expanded="isBidsExpanded"
              @click="isBidsExpanded = !isBidsExpanded"
              class="btn-app btn-app--ghost btn-app--sm btn-toggle"
            >
              {{ isBidsExpanded ? '收起' : '展開全部' }}
            </button>
          </div>

          <p v-if="bidsError" role="alert">
            {{ bidsError }}
            <button
              class="btn-app btn-app--secondary"
              type="button"
              :disabled="bidsLoading"
              @click="loadBids()"
            >
              重試
            </button>
          </p>
          <p v-if="!bidsReady && bidsLoading" role="status">載入出價紀錄中…</p>
          <div v-if="bidsReady && !bidsError && currentBids.length === 0" class="empty-history">
            <p>目前尚無出價紀錄。</p>
            <div class="bid-example">
              <span class="bid-example__label">顯示範例</span>
              <br />
              <strong>使用者***（未填暱稱）</strong>
              出價
              <span>{{ formatPrice(minNextBid) }}</span>
            </div>
          </div>
          <ul v-if="currentBids.length" class="history-list">
            <template v-if="isBidsExpanded">
              <li
                v-for="(bid, index) in currentBids"
                :key="bid.id || bid.bid_time"
                :class="{ 'highest-bid': index === 0 }"
              >
                <span class="bidder">{{ bid.user_name }}</span>
                <span class="bid-amount">{{ formatPrice(bid.amount) }}</span>
                <span class="bid-time">{{ formatTime(bid.bid_time) }}</span>
              </li>
            </template>
            <template v-else>
              <li class="highest-bid">
                <span class="bidder">{{ currentBids[0].user_name }}</span>
                <span class="bid-amount">{{ formatPrice(currentBids[0].amount) }}</span>
                <span class="bid-time">{{ formatTime(currentBids[0].bid_time) }}</span>
              </li>
            </template>
          </ul>
        </div>
        <div class="share">
          <div class="action-sub-buttons">
            <button
              type="button"
              class="btn-app btn-app--ghost btn-app--md btn-share"
              @click="shareLink"
            >
              分享連結
            </button>
            <button
              ref="promoTriggerEl"
              type="button"
              class="btn-app btn-app--ghost btn-app--md btn-promo"
              @click="generatePromo"
              :disabled="isGenerating"
            >
              {{ isGenerating ? '生成中...' : '產生圖卡' }}
            </button>
          </div>

          <p v-if="shareMessage" role="status">{{ shareMessage }}</p>
          <input
            v-if="manualShareUrl"
            class="manual-share-url"
            :value="manualShareUrl"
            readonly
            aria-label="手動複製競標連結"
            @focus="$event.target.select()"
          />
        </div>
      </div>
      <div class="info-section">
        <div class="info-head">
          <h3>個體與飼養資料</h3>
          <NuxtLink class="btn-app btn-app--ghost btn-app--sm" to="/buying-guide" no-prefetch>
            購買指南 ↗
          </NuxtLink>
        </div>
        <ul class="specs-list">
          <li>
            <strong>品系：</strong>
            {{ currentAuction.morph }}
          </li>
          <li>
            <strong>性別：</strong>
            {{ displayGender || '-' }}
          </li>
          <li>
            <strong>生日：</strong>
            {{ currentAuction.birth_year || '-' }}
          </li>
          <li>
            <strong>夾餵：</strong>
            {{ currentAuction.tongs_fed || '-' }}
          </li>
          <li>
            <strong>餌料：</strong>
            {{ currentAuction.diet || '-' }}
          </li>
          <li>
            <strong>餵食頻率：</strong>
            {{ currentAuction.feeding_freq || '-' }}
          </li>
          <li>
            <strong>運送／面交：</strong>
            {{ currentAuction.shipping_info || '-' }}
          </li>
        </ul>
        <div class="note-box" v-if="currentAuction.note">
          <strong>個體注意事項：</strong>
          <span class="note-content">{{ currentAuction.note }}</span>
        </div>
      </div>
    </div>
    <div v-else class="not-found">
      <h1>找不到此競標商品</h1>
      <p>這筆競標可能已下架，或網址不正確。</p>
      <TheBackButton fallback="/auction" text="返回列表" wrapper-class="not-found__action" />
    </div>

    <Teleport to="body">
      <dialog
        ref="promoDialogEl"
        class="promo-modal-overlay ui-modal ui-panel"
        aria-labelledby="promo-dialog-title"
        @cancel.prevent="closePromo"
        @click.self="closePromo"
      >
        <div v-if="generatedImage" class="promo-modal-content" tabindex="-1" @click.stop>
          <button
            type="button"
            class="btn-app btn-app--ghost btn-app--xs btn-close-promo"
            autofocus
            aria-label="關閉宣傳圖卡"
            @click="closePromo"
          >
            關閉
          </button>
          <p class="promo-modal-eyebrow">SHARE CARD</p>
          <h3 id="promo-dialog-title">宣傳圖卡已生成</h3>
          <p class="promo-modal-desc">長按圖片儲存，或在桌機點擊右鍵另存，即可分享至社群。</p>
          <img
            :src="generatedImage"
            :alt="`${currentAuction?.morph || 'Gencko'} 競標宣傳圖卡`"
            class="promo-result-img"
            loading="lazy"
            decoding="async"
          />
        </div>
      </dialog>
    </Teleport>
  </div>
</template>

<style scoped>
.promo-modal-content {
  max-width: 420px;
  padding: 24px;
  border: 1px solid var(--bd);
  border-radius: 0;
  box-shadow: none;
  text-align: left;
}

.btn-close-promo {
  top: 14px;
  right: 14px;
  width: auto;
  padding-inline: 12px;
  border: 1px solid var(--bd);
  font-size: 0.78rem;
  opacity: 1;
}

.promo-modal-eyebrow {
  margin: 0 0 8px;
  color: var(--pri);
  font-size: 0.66rem;
  font-weight: 800;
  letter-spacing: 0.16em;
}

.promo-modal-content h3 {
  margin: 0;
  padding-right: 64px;
  color: var(--txt);
  font-family: 'Noto Serif TC', serif;
  font-size: 1.55rem;
}

.promo-modal-desc {
  margin: 10px 0 0;
  color: var(--txt-muted);
  font-size: 0.9rem;
  line-height: 1.7;
}

.promo-result-img {
  margin-top: 16px;
  border-radius: 0;
  box-shadow: none;
}

.auction-photo-error {
  min-height: 160px;
  display: grid;
  place-items: center;
  border: 1px solid var(--bd);
}
.manual-share-url {
  width: 100%;
  min-height: 40px;
  font-size: 16px;
}
dialog.promo-modal-overlay {
  margin: auto;
  border: 0;
  padding: 16px;
  width: min(560px, calc(100vw - 24px));
  height: auto;
  max-height: calc(100dvh - 24px);
  overflow: auto;
  background: var(--card-bg-solid);
  color: var(--txt);
}
dialog.promo-modal-overlay:not([open]) {
  display: none;
}
dialog.promo-modal-overlay[open] {
  display: block;
}

.promo-modal-content {
  position: relative;
  margin: auto;
  max-width: 100%;
  border: 0;
  padding: 18px;
}
.btn-close-promo {
  position: absolute;
}
.promo-result-img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 14px;
}
.auction-page-wrapper {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  color: var(--txt);
  padding-block: 12px 40px;
  max-width: none;
}
.detail-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--site-grid-gap);
  align-items: start;
  margin-top: 12px;
  overflow-wrap: anywhere;
}
.left-col,
.right-col {
  min-width: 0;
}
.auction-gallery {
  position: relative;
  min-width: 0;
}
#main-content .auction-gallery .main-img,
.auction-photo-error {
  display: grid;
  place-items: center;
  position: relative;
  aspect-ratio: 1;
  width: 100%;
  border: 0;
  border-radius: 22px;
  padding: 0;
  overflow: hidden;
  background: var(--soft);
  box-shadow: none;
  cursor: zoom-in;
  touch-action: pan-y pinch-zoom;
}
.auction-photo-error {
  cursor: auto;
  align-content: center;
  gap: 10px;
}
.main-img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
#main-content .auction-gallery .zoom-hint,
.photo-page-count {
  position: absolute;
  right: 14px;
  bottom: 14px;
  font-size: 13px;
  border: 0;
  color: var(--txt);
  background: var(--card-bg-solid);
  border-radius: 40px;
  padding: 7px 14px;
}
.photo-page-count {
  top: 14px;
  bottom: auto;
  pointer-events: none;
}
.auction-photo-controls,
.action-sub-buttons,
.history-header,
.info-head,
.action-buttons,
.user-info-box,
.login-prompt,
.input-group {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.auction-photo-controls {
  margin-top: 12px;
}
.auction-photo-controls .photo-number {
  padding: 3px;
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 16px;
  background: var(--card-bg-solid);
  border: 2px solid var(--bd);
}
.photo-number img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 11px;
}
.photo-number span {
  position: absolute;
  bottom: 3px;
  right: 3px;
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 8px;
  background: var(--card-bg-solid);
}
.auction-photo-controls button[aria-pressed='true'] {
  border-color: var(--pri);
  color: var(--pri);
}
.auction-photo-controls .photo-arrow {
  display: none;
}
.header-info {
  padding-bottom: var(--site-stack-gap);
}
.status-badge {
  font-weight: 700;
  color: var(--txt-muted);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
}
.status-badge:before {
  content: '';
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: currentColor;
}
.badge-active {
  color: var(--pri);
}
.header-info .page-title {
  font: 700 clamp(30px, 3vw, 60px)/1.3 var(--font-heading-zh);
  margin: 8px 0 0;
  overflow-wrap: anywhere;
}
.m-gender {
  font: 500 17px/1.4 var(--font-body-zh);
  color: var(--txt-muted);
}
.quote {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--soft);
  padding: var(--site-card-pad);
  border-radius: 22px;
  gap: 16px;
}
#main-content .quote :is(.price-dashboard, .timer-box) {
  background: none;
  box-shadow: none;
  border: 0;
  padding: 0;
  border-radius: 0;
  min-width: 0;
}
#main-content .quote .timer-box {
  border-left: 1px solid var(--bd);
  padding-left: clamp(12px, 1.5vw, 26px);
}
.p-lbl,
.timer-title,
.timer-note,
.price-row.sub,
.bid-hint,
.empty-history,
.bid-time,
.bid-example {
  font-size: 14px;
  color: var(--txt-muted);
  line-height: 1.65;
}
#main-content .quote .highest-price,
.timer-value {
  display: block;
  font: 700 clamp(22px, 2.1vw, 42px)/1.35 var(--font-body-zh);
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  margin: 2px 0 6px;
}
#main-content .quote .highest-price,
.ending-soon .timer-value,
.highest-bid .bid-amount,
.bid-example__label {
  color: var(--pri);
}
.quote .price-row {
  display: grid;
  border: none;
  padding: 0;
  margin: 0;
  gap: 0;
  justify-content: stretch;
  text-align: left;
}
.bid-panel,
.bid-history,
.share {
  margin-top: var(--site-stack-gap);
}
.login-prompt,
.user-info-box,
.history-header,
.info-head {
  justify-content: space-between;
}
.login-prompt p {
  flex: 1 1 220px;
  font-size: 15px;
  line-height: 1.7;
  margin: 0;
}
.action-box.ended {
  line-height: 1.8;
}
.ended .login-prompt,
.nick-input,
.action-buttons,
.bid-hint,
.manual-share-url {
  margin-top: 12px;
}
.nick-input,
.input-group,
.manual-share-url {
  background: var(--soft);
  color: var(--txt);
  border-radius: 14px;
  border: 1px solid var(--bd);
  width: 100%;
  padding: 12px;
  font-size: 16px;
  min-width: 0;
  box-sizing: border-box;
}
.input-group {
  flex-wrap: nowrap;
  font-weight: 650;
}
.input-group input {
  flex: 1;
  border: 0;
  background: transparent;
  min-width: 0;
  color: var(--txt);
  font-size: 22px;
  font-weight: 650;
}
.action-buttons button {
  flex: 1 1 auto;
  min-height: 48px;
}
.bid-hint {
  margin-bottom: 10px;
}
#bid-error,
[role='alert'] {
  color: var(--pri);
}
.bid-history,
.share,
.info-section {
  padding-top: var(--site-stack-gap);
  border-top: 1px solid var(--bd);
}
.history-header h3,
.info-head h3 {
  margin: 0;
  font: 700 clamp(21px, 1.7vw, 34px)/1.4 var(--font-heading-zh);
}
.history-list,
.specs-list {
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}
.history-list {
  max-height: 340px;
  overflow: auto;
}
.history-list li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 14px;
  align-items: center;
  padding: 14px 12px;
  border-bottom: 1px solid var(--bd);
}
.history-list .highest-bid,
.bid-example {
  border: 0;
  background: var(--soft);
  border-radius: 14px;
  padding: 16px;
}
.bid-amount,
.bid-time {
  font-variant-numeric: tabular-nums;
}
.bid-amount {
  font-weight: 700;
}
.action-sub-buttons button {
  flex: 1;
  min-height: 44px;
}
.info-section {
  grid-column: 1/-1;
}
#main-content .info-section .specs-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
#main-content .info-section .specs-list li {
  background: var(--soft);
  padding: 18px 22px;
  border-radius: 16px;
  font-size: 16px;
  border: 0;
  line-height: 1.5;
}
#main-content .info-section .specs-list strong {
  color: var(--txt-muted);
  font-size: 14px;
}
#main-content .info-section .note-box {
  margin-top: 16px;
  padding: 12px 18px;
  border-left: 3px solid var(--pri);
  background: none;
}
.note-content {
  display: block;
  white-space: pre-line;
  overflow-wrap: anywhere;
  margin-top: 6px;
  line-height: 1.7;
}
.not-found,
.loading-state {
  padding: 60px 16px;
  text-align: center;
}

.lot-reminder label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  cursor: pointer;
}
.lot-reminder input {
  width: 20px;
  height: 20px;
  accent-color: var(--pri);
  flex: none;
}
.lot-reminder p {
  margin: 0;
  color: var(--pri);
}
.lot-reminder small {
  display: block;
  line-height: 1.6;
}
#bid-minimum {
  font-weight: 700;
  color: var(--txt);
  margin-bottom: 6px;
}
.input-group:focus-within {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
.user-info-box .btn-logout,
.history-header button {
  min-height: 44px;
}
.price-row.sub {
  color: var(--txt);
  font-variant-numeric: tabular-nums;
}
.quote .timer-value {
  min-height: 1.35em;
}

@media (min-width: 1001px) {
  .detail-layout {
    grid-template-columns: minmax(0, min(49%, calc(73svh + 88px))) minmax(0, 1fr);
  }
  .auction-gallery {
    display: flex;
    flex-direction: row-reverse;
    align-items: flex-start;
    justify-content: center;
    gap: 12px;
  }
  #main-content .auction-gallery .main-img,
  .auction-photo-error {
    min-width: 0;
    max-width: 73svh;
  }
  .auction-photo-controls {
    flex: 0 0 76px;
    flex-direction: column;
    flex-wrap: nowrap;
    overflow: auto;
    max-height: 73svh;
    margin: 0;
    scrollbar-width: thin;
  }
  .auction-photo-controls .photo-number {
    flex-shrink: 0;
  }

  .right-col .login-prompt {
    padding-block: 6px;
  }
  .right-col .lot-reminder {
    margin-top: 6px;
  }
  .info-section {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    column-gap: var(--site-grid-gap);
    align-items: start;
  }
  .info-head,
  .specs-list:last-child {
    grid-column: 1/-1;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .main-img img,
  .history-list li {
    animation: reveal var(--motion-duration-ui) var(--motion-ease-out);
  }
  @keyframes reveal {
    from {
      opacity: 0.5;
      translate: 0 4px;
    }
  }
}
@media (max-width: 1000px) {
  .history-list li {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px;
  }
  .bid-time {
    grid-column: 1/-1;
  }
}
@media (max-width: 768px) {
  .detail-layout {
    grid-template-columns: minmax(0, 45fr) minmax(0, 55fr);
    gap: 10px 12px;
    align-items: start;
  }
  .left-col,
  .right-col {
    display: contents;
  }
  .auction-gallery {
    grid-column: 1;
    grid-row: 1 / 3;
  }
  .header-info {
    grid-column: 2;
    grid-row: 1;
    align-self: end;
    padding: 0;
  }
  .header-info .status-badge {
    width: fit-content;
  }
  .header-info .page-title {
    font-size: clamp(22px, 5.8vw, 32px);
  }
  .m-gender {
    display: block;
    margin-top: 8px;
    font-size: 14px;
  }
  .right-col > :not(.header-info),
  .info-section {
    grid-column: 1/-1;
    min-width: 0;
  }
  .auction-photo-controls {
    margin: 8px 0 0;
    gap: 6px;
  }
  .auction-photo-controls .photo-number,
  #main-content .auction-gallery .zoom-hint {
    display: none;
  }
  .auction-photo-controls .photo-arrow {
    display: inline-flex;
    flex: 1;
    min-height: 44px;
  }
  .photo-page-count {
    top: 6px;
    right: 6px;
    padding: 3px 8px;
    font-size: 12px;
  }
  .auction-photo-error {
    font-size: 12px;
    text-align: center;
  }
  .auction-photo-error button {
    max-width: 100%;
    white-space: normal;
    padding-inline: 4px;
  }

  .quote {
    display: contents;
  }
  .price-dashboard {
    grid-column: 2;
    grid-row: 2;
    min-width: 0;
  }
  #main-content .quote .timer-box {
    grid-column: 1/-1;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 10px;
    padding: 10px 12px;
    border: 0;
    background: var(--soft);
    border-radius: 14px;
  }
  .timer-value {
    margin: 0;
  }
  .timer-note {
    flex: 1 1 160px;
  }
  .login-prompt {
    gap: 6px;
  }
  .action-buttons button {
    flex-basis: 100%;
  }
  #main-content .quote .highest-price,
  .timer-value {
    font-size: clamp(18px, 5vw, 26px);
  }
  .timer-title,
  .timer-note,
  .price-row.sub,
  .p-lbl {
    font-size: 13px;
  }
  .bid-panel,
  .bid-history,
  .share {
    margin-top: 0;
  }
  .login-prompt button {
    flex: 1 1 auto;
  }
  #main-content .info-section .specs-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  #main-content .info-section .specs-list li {
    padding: 14px;
    font-size: 15px;
  }
  .bid-history,
  .info-section,
  .share {
    padding-top: 16px;
  }
}
</style>
