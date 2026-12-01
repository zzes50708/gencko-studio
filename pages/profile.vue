<script setup>
import { FEATURED_ANIMAL_PRICE_TEXT, isFeaturedAnimal } from '~/utils/featured-animal'
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useHead, useSupabaseClient } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { isAuctionMember, memberOwnerKeys } from '~/utils/member-auth'
import { getCleanUrl } from '~/utils/image'
import { readMemberAuctionHistory } from '~/utils/auction-member-history'
import { auctionState } from '~/utils/auction-presentation'
import { createRequestDeadline } from '~/utils/request-deadline'
import { favoritesBackup, parseFavoritesBackup } from '~/utils/favorites-backup'

const store = useMainStore()
const backupStatus = ref('')
const backupState = ref('idle')
const backupPending = computed(() => backupState.value === 'pending')
const backupStateLabel = computed(
  () =>
    ({ pending: '讀取中', success: '完成', warning: '注意', error: '未完成' })[backupState.value] ||
    ''
)
function exportFavorites() {
  if (backupPending.value) return
  try {
    const url = URL.createObjectURL(
      new Blob([favoritesBackup(store.wishlist, store.hospWishlist.map(String))], {
        type: 'application/json'
      })
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'Gencko-收藏備份.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    backupStatus.value = '已匯出收藏；可在另一台裝置的「我的專區」匯入。'
    backupState.value = 'success'
  } catch {
    backupStatus.value = '目前收藏資料無法匯出，請先重新整理後再試。'
    backupState.value = 'error'
  }
}
async function importFavorites(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || backupPending.value) return
  backupState.value = 'pending'
  backupStatus.value = '正在讀取收藏備份…'
  try {
    if (file.size > 300000) throw new Error('收藏檔案太大。')
    const backup = parseFavoritesBackup(await file.text())
    const animals = [...new Set([...store.wishlist, ...backup.animals])]
    const hospitals = [...new Set([...store.hospWishlist.map(String), ...backup.hospitals])]
    // 先檢查合併後上限，避免多次匯入造成無限成長。
    favoritesBackup(animals, hospitals)
    store.wishlist = animals
    store.hospWishlist = hospitals
    try {
      localStorage.setItem('gencko_wishlist', JSON.stringify(animals))
      localStorage.setItem('gencko_hosp_wishlist', JSON.stringify(hospitals))
      backupStatus.value = '已合併收藏，原有收藏會保留。'
      backupState.value = 'success'
    } catch {
      backupStatus.value = '已合併本次收藏；裝置無法儲存，請再匯出備份。'
      backupState.value = 'warning'
    }
  } catch (error) {
    backupState.value = 'error'
    backupStatus.value =
      error instanceof SyntaxError ? '檔案無法讀取，請選擇 Gencko 匯出的收藏檔案。' : error.message
  }
}
const router = useRouter()
const supabase = useSupabaseClient()

useHead({
  title: '我的專區',
  meta: [
    {
      name: 'description',
      content: 'Gencko Studio 個人專屬面板。管理您的收藏清單、特寵醫院地圖書籤與即時競標紀錄。'
    },
    { name: 'robots', content: 'noindex, nofollow' },
    { property: 'og:title', content: '我的專區 | Gencko Studio' },
    { property: 'og:url', content: 'https://www.genckobreeding.com/profile' }
  ],
  link: [{ rel: 'canonical', href: 'https://www.genckobreeding.com/profile' }]
})

// 狀態管理
const activeTab = useState('member-dashboard-tab', () => 'wishlist')
const memberTabs = ref(null)
const memberTabKeys = ['wishlist', 'history', 'hospitals', 'bids']
const memberTabIndex = computed(() => Math.max(0, memberTabKeys.indexOf(activeTab.value)))
function onMemberTabKey(event) {
  const current = Array.from(memberTabs.value?.querySelectorAll('button') || []).indexOf(
    event.target
  )
  if (current < 0) return
  let next = current
  if (event.key === 'ArrowRight') next = (current + 1) % memberTabKeys.length
  else if (event.key === 'ArrowLeft')
    next = (current - 1 + memberTabKeys.length) % memberTabKeys.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = memberTabKeys.length - 1
  else return
  event.preventDefault()
  activeTab.value = memberTabKeys[next]
  memberTabs.value?.querySelectorAll('button')[next]?.focus()
}
const bidsError = ref('')
const {
  data: hospitalDirectory,
  error: hospitalDirectoryError,
  status: hospitalDirectoryStatus,
  refresh: refreshHospitalDirectory
} = await useHospitalDirectoryData()
const myBids = ref([])
const isLoadingBids = ref(false)
let bidRequestId = 0
let bidController
let bidReading = false
let historyTimer
const historyNow = ref(store.auctionNow())
function refreshHistory() {
  if (
    document.hidden ||
    !navigator.onLine ||
    activeTab.value !== 'bids' ||
    !isAuctionMember(store.currentUser) ||
    bidReading
  )
    return
  void fetchMyBids(++bidRequestId, true)
}
watch(activeTab, refreshHistory)
onMounted(() => {
  let ticks = 0
  historyTimer = setInterval(() => {
    if (document.hidden) return
    historyNow.value = store.auctionNow()
    if (++ticks % 15 === 0) refreshHistory()
  }, 1000)
  window.addEventListener('online', refreshHistory)
  document.addEventListener('visibilitychange', refreshHistory)
})

// 監聽 Store 中的 currentUser 變化，以載入或清除競標紀錄
watch(
  () => `${memberOwnerKeys(store.currentUser).join('|')}:${isAuctionMember(store.currentUser)}`,
  () => {
    const user = store.currentUser
    bidController?.abort()
    const requestId = ++bidRequestId
    myBids.value = []
    bidsError.value = ''
    isLoadingBids.value = false
    if (isAuctionMember(user)) {
      void fetchMyBids(requestId)
    }
  },
  { immediate: true }
)
onBeforeUnmount(() => {
  bidRequestId++
  bidController?.abort()
  clearInterval(historyTimer)
  window.removeEventListener('online', refreshHistory)
  document.removeEventListener('visibilitychange', refreshHistory)
})

// 讀取完整個人紀錄；換帳號或離頁時取消舊查詢。
async function fetchMyBids(requestId, quiet = false) {
  bidController?.abort()
  const scope = (bidController = createRequestDeadline())
  const signal = scope.signal
  bidReading = true
  if (!quiet) isLoadingBids.value = true
  bidsError.value = ''
  try {
    const rows = await scope.run((signal) => readMemberAuctionHistory(supabase, signal))
    if (requestId !== bidRequestId || signal.aborted) return
    myBids.value = rows
  } catch {
    if (requestId !== bidRequestId) return
    myBids.value = []
    bidsError.value = '競標紀錄暫時無法載入，請稍後重試。'
  } finally {
    if (requestId === bidRequestId) {
      isLoadingBids.value = false
      bidReading = false
    }
  }
}

// --- LocalStorage 快取資料計算 ---

// 從 store 取得使用者的收藏清單
const wishlistItems = computed(() => {
  return store.inv.filter((item) => store.wishlist.includes(item.ID))
})

// 從 store 取得收藏的特寵醫院
const hospWishlistItems = computed(() => {
  return (hospitalDirectory.value || []).filter((h) =>
    store.hospWishlist.map(String).includes(String(h.id))
  )
})

// 從 store 取得最近瀏覽紀錄 (反轉陣列確保最新在最前)
const historyItems = computed(() => {
  return store.history
    .map((id) => store.inv.find((item) => item.ID === id))
    .filter(Boolean)
    .reverse()
})

// --- 收藏操作邏輯 ---
const toggleWishlist = (id) => {
  if (store.wishlist.includes(id)) {
    store.wishlist = store.wishlist.filter((x) => x !== id)
  } else {
    store.wishlist.push(id)
  }
  if (import.meta.client) {
    try {
      localStorage.setItem('gencko_wishlist', JSON.stringify(store.wishlist))
    } catch {
      /* 儲存被拒絕時保留本次瀏覽的收藏。 */
    }
  }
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
    } catch {
      /* 院所收藏仍可在本次瀏覽操作。 */
    }
  }
}

const retryMyBids = () => {
  if (isAuctionMember(store.currentUser)) void fetchMyBids(++bidRequestId)
}

const getAuctionStatus = (bid) => {
  const state = auctionState(bid, historyNow.value)
  return { ...state, class: state.status === 'active' ? 's-res' : 's-sold' }
}

const getMapLink = (h) => {
  if (h.mapUrl) return h.mapUrl
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.name + ' ' + h.address)}`
}
</script>

<template>
  <div class="site-document-page profile-page-wrapper" data-testid="member-dashboard">
    <div class="profile-document-meta" aria-label="會員專區說明">
      <span>GENCKO MEMBER DESK</span>
      <span>SAVED / VIEWED / CONNECTED</span>
    </div>
    <header class="profile-heading">
      <div>
        <div class="profile-kicker">PERSONAL FIELD DESK</div>
        <h1>我的專區</h1>
      </div>
    </header>

    <!-- 🌟 App-like 使用者資訊卡片 (包含訪客狀態) -->
    <div class="user-card" :class="{ 'guest-card': !store.currentUser }">
      <div class="user-info">
        <template v-if="store.currentUser">
          <img
            v-if="store.currentUser.picture"
            :src="store.currentUser.picture"
            alt="Avatar"
            class="user-avatar"
            loading="lazy"
            decoding="async"
          />
          <!-- 🌟 修正 Bug：加入短路求值保護，避免 name 為空導致 charAt 報錯白畫面 -->
          <div v-else class="user-avatar-placeholder">
            {{ (store.currentUser.name || '?').charAt(0).toUpperCase() }}
          </div>
          <div class="user-text">
            <h2 class="user-name">{{ store.currentUser.name || 'User' }}</h2>
            <span class="user-type">
              {{ store.currentUser.type === 'line' ? 'LINE 登入' : 'Google 登入' }}
            </span>
          </div>
        </template>
        <template v-else>
          <div class="user-avatar-placeholder" style="background: var(--bd); color: var(--txt)">
            👤
          </div>
          <div class="user-text">
            <h2 class="user-name">訪客</h2>
            <span class="user-type">收藏保存在此瀏覽器，登入可查看競標</span>
          </div>
        </template>
      </div>

      <div class="header-actions">
        <NuxtLink
          v-if="store.currentUser?.type === 'google' && store.currentUser?.auctionAdmin"
          to="/shop/curate"
          no-prefetch
          class="btn-logout"
        >
          分類與封面管理
        </NuxtLink>
        <NuxtLink
          v-if="store.currentUser?.auctionAdmin"
          to="/auction-management"
          no-prefetch
          class="btn-logout"
        >
          競標管理
        </NuxtLink>
        <button v-if="store.currentUser" type="button" @click="store.logout" class="btn-logout">
          登出
        </button>
        <div v-else class="quick-login-row" style="flex-wrap: wrap">
          <p style="flex-basis: 100%; margin: 0">
            新出價請使用 LINE 登入；Google 可查詢原帳號紀錄。收藏儲存在這台裝置，不會隨登入同步。
          </p>
          <button
            type="button"
            @click="store.loginWithLine"
            class="btn-quick line"
            title="LINE 登入"
            aria-label="LINE 登入"
          >
            <span class="line-wordmark" aria-hidden="true">LINE</span>
          </button>
          <button
            type="button"
            @click="store.loginWithGoogle"
            class="btn-quick google"
            title="Google 登入"
            aria-label="Google 登入"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>

    <div class="favorites-backup">
      <button type="button" class="btn-outline" :disabled="backupPending" @click="exportFavorites">
        <span class="backup-direction" aria-hidden="true">↧</span>
        匯出收藏
      </button>
      <label class="btn-outline" :class="{ 'is-pending': backupPending }">
        <span class="backup-direction" aria-hidden="true">↥</span>
        匯入收藏
        <input
          type="file"
          accept=".json,application/json"
          aria-label="匯入 Gencko 收藏備份"
          :disabled="backupPending"
          @change="importFavorites"
        />
      </label>
      <span>換裝置可匯入，會保留原有收藏。</span>
      <p v-if="backupStatus" class="backup-status" :data-state="backupState" role="status">
        <strong>{{ backupStateLabel }}</strong>
        <span>{{ backupStatus }}</span>
      </p>
    </div>
    <!-- 🌟 App-like 分段切換器 (新增歷史紀錄) -->
    <div
      ref="memberTabs"
      class="segmented-tabs"
      role="group"
      aria-label="會員資料分類"
      :style="{ '--profile-tab': memberTabIndex }"
      @keydown="onMemberTabKey"
    >
      <button
        type="button"
        class="seg-tab"
        :class="{ active: activeTab === 'wishlist' }"
        :aria-pressed="activeTab === 'wishlist'"
        @click="activeTab = 'wishlist'"
      >
        收藏
        <span>{{ wishlistItems.length }}</span>
      </button>
      <button
        type="button"
        class="seg-tab"
        :class="{ active: activeTab === 'history' }"
        :aria-pressed="activeTab === 'history'"
        @click="activeTab = 'history'"
      >
        瀏覽
        <span>{{ historyItems.length }}</span>
      </button>
      <button
        type="button"
        class="seg-tab"
        :class="{ active: activeTab === 'hospitals' }"
        :aria-pressed="activeTab === 'hospitals'"
        @click="activeTab = 'hospitals'"
      >
        醫院
        <span>{{ hospWishlistItems.length }}</span>
      </button>
      <button
        type="button"
        class="seg-tab"
        :class="{ active: activeTab === 'bids' }"
        :aria-pressed="activeTab === 'bids'"
        @click="activeTab = 'bids'"
      >
        競標
        <span v-if="store.currentUser">{{ myBids.length }}</span>
        <span v-else>🔒</span>
      </button>
    </div>

    <!-- 🌟 內容顯示區 -->
    <div class="tab-content-area">
      <!-- Tab 1: 商品收藏 (本機) -->
      <div v-show="activeTab === 'wishlist'">
        <div v-if="wishlistItems.length === 0" class="empty-state">
          <div class="empty-icon">❤</div>
          <p>尚無收藏個體。</p>
          <button
            type="button"
            class="btn-hero"
            @click="router.push('/shop')"
            style="margin-top: 15px"
          >
            前往商城
          </button>
        </div>

        <div v-else class="grid photo-grid">
          <article
            class="card slim-card profile-animal-card"
            v-for="i in wishlistItems"
            :key="i.ID"
          >
            <NuxtLink
              no-prefetch
              :to="`/product/${i.ID}`"
              class="profile-card-link"
              :aria-label="`查看 ${i.Morph}（${i.ID}）詳情`"
            />
            <div v-if="i.Status === 'Sold'" class="sold-stamp">SOLD</div>
            <div style="position: absolute; top: 5px; right: 5px; z-index: 10">
              <button
                type="button"
                class="fav-btn active"
                @click.stop.prevent="toggleWishlist(i.ID)"
                aria-label="取消收藏"
                :aria-pressed="true"
              >
                <span aria-hidden="true">♥</span>
              </button>
            </div>
            <div class="profile-card-photo">
              <!-- 🌟 核心修正：NuxtImg 替換為原生 img -->
              <ArticleImage
                v-if="i.ImageURL"
                :src="getCleanUrl(i.ImageURL, 400)"
                :alt="i.Morph"
                class="card-img slim-img"
                loading="lazy"
                decoding="async"
              />
              <div
                v-else
                class="card-img slim-img"
                style="
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  font-size: 2rem;
                  background: #000;
                "
              >
                🦎
              </div>
            </div>
            <div class="card-body slim-body">
              <div class="profile-card-heading">
                <h3 class="slim-title" style="margin: 0">{{ i.Morph }}</h3>
                <span class="profile-card-arrow" aria-hidden="true">↗</span>
              </div>
              <div class="slim-price-row" style="margin-top: 4px">
                <div v-if="i.Status !== 'ForSale'">
                  <span v-if="i.Status === 'Sold'" class="status-badge s-sold">已售出</span>
                  <span v-else-if="i.Status === 'SelfKeep'" class="status-badge s-nfs">非賣</span>
                </div>
                <div v-else class="price slim-price">
                  {{ isFeaturedAnimal(i) ? FEATURED_ANIMAL_PRICE_TEXT : `$${i.ListingPrice}` }}
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>

      <!-- Tab 2: 瀏覽紀錄 (本機 - 新增功能) -->
      <div v-show="activeTab === 'history'">
        <div v-if="historyItems.length === 0" class="empty-state">
          <div class="empty-icon">👀</div>
          <p>尚無瀏覽紀錄。</p>
          <button
            type="button"
            class="btn-hero"
            @click="router.push('/shop')"
            style="margin-top: 15px"
          >
            前往商城
          </button>
        </div>

        <div v-else class="grid photo-grid">
          <article
            class="card slim-card profile-animal-card"
            v-for="i in historyItems"
            :key="`hist-${i.ID}`"
          >
            <NuxtLink
              no-prefetch
              :to="`/product/${i.ID}`"
              class="profile-card-link"
              :aria-label="`查看 ${i.Morph}（${i.ID}）詳情`"
            />
            <div v-if="i.Status === 'Sold'" class="sold-stamp">SOLD</div>
            <div style="position: absolute; top: 5px; right: 5px; z-index: 10">
              <button
                type="button"
                class="fav-btn"
                :class="{ active: store.wishlist.includes(i.ID) }"
                @click.stop.prevent="toggleWishlist(i.ID)"
                :aria-label="store.wishlist.includes(i.ID) ? '取消收藏' : '加入收藏'"
                :aria-pressed="store.wishlist.includes(i.ID)"
              >
                <span aria-hidden="true">{{ store.wishlist.includes(i.ID) ? '♥' : '♡' }}</span>
              </button>
            </div>
            <div class="profile-card-photo">
              <!-- 🌟 核心修正：NuxtImg 替換為原生 img -->
              <ArticleImage
                v-if="i.ImageURL"
                :src="getCleanUrl(i.ImageURL, 400)"
                :alt="i.Morph"
                class="card-img slim-img"
                loading="lazy"
                decoding="async"
              />
              <div
                v-else
                class="card-img slim-img"
                style="
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  font-size: 2rem;
                  background: #000;
                "
              >
                🦎
              </div>
            </div>
            <div class="card-body slim-body">
              <div class="profile-card-heading">
                <h3 class="slim-title" style="margin: 0">{{ i.Morph }}</h3>
                <span class="profile-card-arrow" aria-hidden="true">↗</span>
              </div>
              <div class="slim-price-row" style="margin-top: 4px">
                <div v-if="i.Status !== 'ForSale'">
                  <span v-if="i.Status === 'Sold'" class="status-badge s-sold">已售出</span>
                  <span v-else-if="i.Status === 'SelfKeep'" class="status-badge s-nfs">非賣</span>
                </div>
                <div v-else class="price slim-price">
                  {{ isFeaturedAnimal(i) ? FEATURED_ANIMAL_PRICE_TEXT : `$${i.ListingPrice}` }}
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>

      <!-- Tab 3: 收藏醫院 (本機) -->
      <div v-show="activeTab === 'hospitals'">
        <div v-if="hospitalDirectoryStatus === 'pending'" role="status" class="empty-state">
          讀取收藏醫院中…
        </div>
        <div v-else-if="hospitalDirectoryError" role="alert" class="empty-state">
          <p>收藏醫院暫時無法載入。</p>
          <button type="button" class="btn-hero" @click="refreshHospitalDirectory()">
            重新載入醫院
          </button>
        </div>
        <div v-else-if="hospWishlistItems.length === 0" class="empty-state">
          <div class="empty-icon">🏥</div>
          <p>您尚未收藏任何特寵醫院。</p>
          <button
            type="button"
            class="btn-hero"
            @click="router.push('/hospital')"
            style="margin-top: 15px"
          >
            前往醫院地圖
          </button>
        </div>

        <div v-else class="hosp-list">
          <article v-for="h in hospWishlistItems" :key="h.id" class="hosp-card">
            <div class="hosp-content-row">
              <div class="hosp-info">
                <h3 class="hosp-name">{{ h.name }}</h3>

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

                <div class="hosp-detail-row">
                  <svg
                    class="hosp-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
                    ></path>
                  </svg>
                  <span style="font-family: monospace">{{ h.phone }}</span>
                </div>
              </div>

              <div class="hosp-actions">
                <div style="display: flex; align-items: center; gap: 8px">
                  <span class="hosp-tag">{{ h.city }} {{ h.district }}</span>
                  <button
                    type="button"
                    class="fav-btn active"
                    :aria-label="`取消收藏 ${h.name}`"
                    @click.stop.prevent="toggleHospWishlist(h.id)"
                    style="
                      position: relative;
                      top: auto;
                      right: auto;
                      z-index: 10;
                      box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
                    "
                  >
                    ❤
                  </button>
                </div>
                <a
                  v-if="h.phone"
                  :href="'tel:' + String(h.phone || '').replace(/[^\d]/g, '')"
                  class="hosp-call-btn"
                  style="width: 100%; text-align: center"
                >
                  撥打電話
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>

      <!-- Tab 4: 競標紀錄 (雲端 - 需登入) -->
      <div v-show="activeTab === 'bids'">
        <AuctionMyOutcomes
          v-if="activeTab === 'bids' && isAuctionMember(store.currentUser)"
          :member-id="store.currentUser.id"
          :key="store.currentUser.id"
        />
        <!-- 🌟 將登入區塊移至此，保護雲端資料 -->
        <div v-if="!isAuctionMember(store.currentUser)" class="login-prompt-box">
          <div class="empty-icon">🔐</div>
          <h3 style="margin-bottom: 10px; color: var(--txt)">
            使用 Google 或 LINE 登入查看競標紀錄
          </h3>
          <p style="color: #888; font-size: 0.9rem; margin-bottom: 25px">
            查看參與過的拍賣與出價進度。
          </p>

          <div class="login-buttons">
            <button type="button" @click="store.loginWithLine" class="btn-login line">
              LINE 登入
            </button>
            <button type="button" @click="store.loginWithGoogle" class="btn-login google">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              使用 Google 帳號登入
            </button>
          </div>
        </div>

        <div v-else-if="isLoadingBids" style="text-align: center; padding: 40px; color: #888">
          <div class="loader" style="margin: 0 auto 15px auto"></div>
          讀取中...
        </div>

        <div v-else-if="bidsError" role="alert" class="empty-state">
          <p>{{ bidsError }}</p>
          <button type="button" class="btn-hero" @click="retryMyBids">重新載入競標紀錄</button>
        </div>
        <div v-else-if="myBids.length === 0" class="empty-state">
          <div class="empty-icon">🔨</div>
          <p>您尚未參與任何競標活動。</p>
          <button
            type="button"
            class="btn-hero"
            @click="router.push('/auction')"
            style="margin-top: 15px"
          >
            去競標區看看
          </button>
        </div>

        <div v-else class="bid-list">
          <NuxtLink
            no-prefetch
            :to="`/auction/${bid.auction_id}`"
            class="bid-card"
            v-for="bid in myBids"
            :key="bid.auction_id"
          >
            <!-- 🌟 核心修正：NuxtImg 替換為原生 img -->
            <ArticleImage
              :alt="bid.morph || '競標個體'"
              empty-text="尚無個體照片"
              :src="bid.image ? getCleanUrl(bid.image) : ''"
              class="bid-img"
              loading="lazy"
              decoding="async"
            />
            <div class="bid-info">
              <div
                style="
                  display: flex;
                  justify-content: space-between;
                  align-items: flex-start;
                  margin-bottom: 8px;
                "
              >
                <h3 style="margin: 0; font-size: 1.1rem; color: var(--txt); line-height: 1.3">
                  {{ bid.morph }}
                </h3>
                <span class="status-badge" :class="getAuctionStatus(bid).class">
                  {{ getAuctionStatus(bid).text }}
                </span>
              </div>
              <div class="bid-detail-row">
                <span>我的最高出價</span>
                <strong style="color: var(--pri); font-size: 1.1rem">${{ bid.my_max_bid }}</strong>
              </div>
              <div style="font-size: 0.8rem; color: #888; margin-top: 8px">
                您共出價了 {{ bid.bid_count }} 次
              </div>
            </div>
          </NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.segmented-tabs {
  position: relative;
}
.segmented-tabs::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: calc((100% - 9px) / 4);
  height: 2px;
  background: var(--pri);
  pointer-events: none;
  transform: translateX(calc(var(--profile-tab, 0) * (100% + 3px)));
  transition: transform 260ms var(--motion-ease-out);
}
.segmented-tabs .seg-tab.active {
  border-bottom-color: transparent;
}
.tab-content-area > div {
  animation: member-panel-enter 180ms ease both;
}
@keyframes member-panel-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .segmented-tabs::after {
    transition: none;
  }
  .tab-content-area > div {
    animation: none;
  }
}
.favorites-backup {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-block: 12px;
  font-size: 0.85rem;
}
.favorites-backup .btn-outline {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--bd);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  transition:
    border-color 160ms ease,
    background-color 160ms ease;
}
.backup-direction {
  color: var(--pri);
  font-size: 16px;
}
.favorites-backup :is(button:disabled, .is-pending) {
  opacity: 0.55;
  cursor: wait;
}
.favorites-backup button:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .favorites-backup .btn-outline:not(:disabled):not(.is-pending):hover {
    border-color: var(--pri);
    background: color-mix(in srgb, var(--pri) 5%, var(--card-bg-solid));
  }
}
@media (prefers-reduced-motion: reduce) {
  .favorites-backup .btn-outline {
    transition: none;
  }
}
.favorites-backup input {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: pointer;
}
.favorites-backup label:focus-within {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
.favorites-backup p {
  flex-basis: 100%;
  margin: 0;
  overflow-wrap: anywhere;
}
.favorites-backup .backup-status {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 10px 12px;
  border-inline-start: 2px solid var(--pri);
  background: color-mix(in srgb, var(--pri) 5%, var(--card-bg-solid));
  line-height: 1.6;
}
.backup-status strong {
  flex-shrink: 0;
  color: var(--pri);
  font-size: 0.75rem;
}
.backup-status span {
  min-width: 0;
}
.favorites-backup .backup-status[data-state='error'] {
  border-inline-start-width: 4px;
}
/*[局部樣式修復] 
  已清除所有重複的宣告與不必要的 :global(body.day-mode) 覆寫。
*/
.profile-page-wrapper {
  max-width: 1080px;
  margin: 0 auto;
  padding: 8px 18px 48px;
  min-height: 70vh;
}

.profile-document-meta {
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

.profile-document-meta span:first-child {
  color: var(--pri);
}

.profile-heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 0.65fr);
  gap: 30px;
  align-items: end;
  margin-bottom: 16px;
  padding: clamp(24px, 5vw, 48px);
  border: 1px solid var(--bd);
  border-radius: calc(var(--radius-lg) + 8px);
  background:
    radial-gradient(circle at 90% 10%, var(--pri-glow-soft), transparent 35%), var(--card-bg);
  box-shadow: var(--shadow-card);
}

.profile-kicker {
  color: var(--pri);
  font-size: 0.72rem;
  font-weight: 900;
  letter-spacing: 0.16em;
}

.profile-heading h1 {
  margin: 8px 0 0;
  color: var(--txt);
  font-size: clamp(2.4rem, 6vw, 5rem);
  line-height: 0.96;
  letter-spacing: -0.055em;
}

.profile-heading p {
  margin: 0;
  color: var(--txt-muted);
  line-height: 1.75;
}
.dt-only {
  display: block;
}
.page-title span {
  font-size: 1rem;
  color: var(--txt);
  opacity: 0.5;
  font-weight: normal;
  margin-left: 10px;
}

/* App-like 使用者卡片 */
.user-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--card-bg);
  border: 1px solid var(--pri);
  border-radius: var(--radius-lg);
  padding: 18px 20px;
  margin-bottom: 16px;
  box-shadow: 0 4px 15px rgba(255, 69, 0, 0.05);
}
.user-card.guest-card {
  border-color: var(--bd);
  box-shadow: none;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 15px;
}
.user-avatar {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--pri);
}
.user-avatar-placeholder {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: var(--pri);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.5rem;
  font-weight: bold;
}
.user-name {
  margin: 0;
  font-size: 1.2rem;
  color: var(--txt);
}
.user-type {
  font-size: 0.8rem;
  color: var(--txt);
  opacity: 0.6;
}

.header-actions {
  display: flex;
  align-items: center;
}
.btn-logout {
  min-height: var(--control-min-height);
  background: transparent;
  border: 1px solid var(--bd);
  color: var(--txt);
  opacity: 0.8;
  padding: 6px 12px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: bold;
  transition: 0.2s;
}

.quick-login-row {
  display: flex;
  gap: 8px;
}
.btn-quick {
  width: 36px;
  min-width: var(--control-min-height);
  min-height: var(--control-min-height);
  height: var(--control-min-height);
  border-radius: 50%;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: 0.2s;
}
.btn-quick.line {
  background: #06c755;
}
.line-wordmark {
  color: #fff;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: -0.04em;
}
.btn-quick.google {
  background: var(--card-bg);
  border: 1px solid var(--bd);
}

/* App-like 頁籤 (Segmented Control) */
.segmented-tabs {
  display: flex;
  background: rgba(128, 128, 128, 0.05);
  border: 1px solid var(--bd);
  border-radius: var(--radius-lg);
  padding: 4px;
  margin-bottom: 20px;
  overflow-x: auto;
  scrollbar-width: none;
}
.segmented-tabs::-webkit-scrollbar {
  display: none;
}

.seg-tab {
  flex: 1;
  min-height: var(--control-min-height);
  text-align: center;
  padding: 10px 0;
  border-radius: 25px;
  font-size: 0.9rem;
  font-weight: bold;
  color: var(--txt);
  opacity: 0.6;
  cursor: pointer;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
  min-width: 80px;
  background: transparent;
  border: none;
  font-family: inherit;
}
.seg-tab span {
  background: rgba(128, 128, 128, 0.2);
  padding: 2px 6px;
  border-radius: 10px;
  font-size: 0.75rem;
  color: var(--txt);
}
.seg-tab.active {
  background: var(--pri);
  color: #fff;
  opacity: 1;
  box-shadow: 0 4px 10px rgba(255, 69, 0, 0.2);
}
.seg-tab.active span {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

/* 狀態區塊 */
.empty-state {
  text-align: center;
  padding: 50px 20px;
  background: rgba(128, 128, 128, 0.05);
  border: 1px dashed var(--bd);
  border-radius: 12px;
  color: var(--txt);
  opacity: 0.8;
}
.empty-icon {
  font-size: 3rem;
  margin-bottom: 10px;
  opacity: 0.5;
}

/* 登入區塊 (移入內容區) */
.login-prompt-box {
  background: var(--card-bg);
  border: 1px dashed var(--bd);
  border-radius: 12px;
  padding: 40px 20px;
  text-align: center;
  max-width: 500px;
  margin: 20px auto;
}
.login-buttons {
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.btn-login {
  min-height: var(--control-min-height);
  padding: 12px;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: bold;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: none;
  transition: 0.2s;
}
.btn-login.line {
  background: #06c755;
  color: #fff;
}
.btn-login.google {
  background: var(--card-bg);
  color: var(--txt);
  border: 1px solid var(--bd);
}

/* 競標列表 */
.bid-list {
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.bid-card {
  display: flex;
  background: var(--card-bg);
  border: 1px solid var(--bd);
  border-radius: 10px;
  overflow: hidden;
  text-decoration: none;
  transition: 0.2s;
}
.bid-img {
  width: 120px;
  height: 120px;
  object-fit: cover;
  border-right: 1px solid var(--bd);
}
.bid-info {
  padding: 12px 15px;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.bid-detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(128, 128, 128, 0.05);
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--bd);
  color: var(--txt);
}

/* 醫院卡片樣式 */
.hosp-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.hosp-card {
  padding: 15px;
  border: 1px solid var(--bd);
  background: var(--card-bg);
  position: relative;
  transition: 0.3s;
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}
.hosp-content-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.hosp-info {
  flex: 1;
}
.hosp-name {
  font-size: 1.1rem;
  font-weight: bold;
  margin-bottom: 8px;
  color: var(--txt);
}
.hosp-detail-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.85rem;
  color: var(--txt);
  opacity: 0.7;
  margin-bottom: 6px;
  line-height: 1.4;
}
.hosp-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--pri);
}
.hosp-link {
  text-decoration: none;
  color: inherit;
  transition: 0.2s;
  display: flex;
  align-items: center;
}
.hosp-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  flex-shrink: 0;
  justify-content: center;
}
.hosp-tag {
  font-size: 0.65rem;
  font-weight: bold;
  padding: 3px 8px;
  border: 1px solid var(--bd);
  background: rgba(128, 128, 128, 0.05);
  color: var(--pri);
  font-family: monospace;
  border-radius: 4px;
}
.hosp-call-btn {
  padding: 10px 14px;
  min-height: 44px;
  font-size: 0.82rem;
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 1px;
  border: 1px solid var(--pri);
  color: var(--pri);
  text-decoration: none;
  transition: 0.2s;
  border-radius: 6px;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.hosp-actions .fav-btn {
  min-width: var(--control-min-height);
  min-height: var(--control-min-height);
}
.btn-hero,
.fav-btn {
  min-height: var(--control-min-height);
}
.fav-btn {
  min-width: var(--control-min-height);
}

.btn-hero:focus-visible,
.btn-logout:focus-visible,
.btn-quick:focus-visible,
.seg-tab:focus-visible,
.fav-btn:focus-visible,
.btn-login:focus-visible,
.hosp-call-btn:focus-visible,
.bid-card:focus-visible,
.hosp-link:focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: 2px;
}

/* Mobile Optimizations */
@media (max-width: 768px) {
  .dt-only {
    display: none !important;
  }

  .profile-page-wrapper {
    padding: 4px 10px 32px;
  }

  .profile-heading {
    grid-template-columns: 1fr;
    gap: 12px;
    padding: 22px 16px;
  }

  .user-card {
    padding: 12px 15px;
    margin-bottom: 15px;
  }
  .user-avatar,
  .user-avatar-placeholder {
    width: 40px;
    height: 40px;
  }
  .user-name {
    font-size: 1rem;
  }
  .btn-logout {
    padding: 6px 10px;
    font-size: 0.8rem;
  }

  .segmented-tabs {
    margin-bottom: 15px;
  }
  .seg-tab {
    font-size: 0.85rem;
    padding: 8px 0;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .seg-tab span {
    padding: 1px 5px;
  }

  .bid-card {
    flex-direction: column;
  }
  .bid-img {
    width: 100%;
    height: 160px;
    border-right: none;
    border-bottom: 1px solid var(--bd);
  }
  .bid-detail-row {
    font-size: 0.9rem;
  }

  .hosp-content-row {
    flex-direction: column;
  }
  .hosp-actions {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    margin-top: 10px;
    border-top: 1px solid var(--bd);
    padding-top: 10px;
  }

  .btn-hero {
    width: 100%;
    max-width: 280px;
  }
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .btn-logout:hover {
    border-color: #f44336;
    color: #f44336;
    background: rgba(244, 67, 54, 0.1);
    opacity: 1;
  }
  .btn-quick:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.1);
  }
  .btn-login.line:hover {
    background: #05b04a;
    transform: translateY(-2px);
  }
  .btn-login.google:hover {
    background: rgba(128, 128, 128, 0.05);
    transform: translateY(-2px);
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.05);
  }
  .bid-card:hover {
    transform: translateY(-3px);
    border-color: var(--pri);
    box-shadow: 0 5px 15px rgba(0, 0, 0, 0.1);
  }
  .hosp-card:hover {
    border-color: var(--pri);
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(0, 0, 0, 0.1);
  }
  .hosp-link:hover {
    color: var(--pri);
  }
  .hosp-call-btn:hover {
    background: var(--pri);
    color: #fff;
  }
}

@media (prefers-reduced-motion: reduce) {
  .btn-logout,
  .btn-quick,
  .seg-tab,
  .btn-hero,
  .fav-btn,
  .btn-login,
  .bid-card,
  .hosp-card,
  .hosp-link,
  .hosp-call-btn {
    transition: none !important;
    animation: none !important;
  }
}
/* 會員工具保留資料密度，改用規整面板與小圓角呈現。 */
.profile-page-wrapper,
.profile-heading,
.profile-panel,
.profile-card,
.profile-empty,
.profile-modal {
  border-radius: 0;
  box-shadow: none;
}

.profile-heading h1,
.profile-section-title {
  font-family: 'Noto Serif TC', serif;
  letter-spacing: -0.03em;
}

.profile-heading,
.profile-card {
  background-image: none;
}

.profile-tab,
.profile-action,
.profile-input,
.profile-select {
  border-radius: 2px;
  box-shadow: none;
}

.user-card,
.segmented-tabs,
.content-section,
.fav-card,
.profile-page-wrapper .card {
  border-radius: 0;
  box-shadow: none;
}

.seg-tab,
.btn-logout,
.profile-page-wrapper input,
.profile-page-wrapper select,
.profile-page-wrapper button:not(.btn-quick) {
  border-radius: 2px;
  box-shadow: none;
}

/* 帳戶頁以帳務清單取代 app 式浮卡，保留登入與操作控制的可辨識性。 */
.profile-heading {
  padding: 32px 0;
  border-width: 1px 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.user-card,
.segmented-tabs,
.content-section,
.empty-state,
.login-prompt-box {
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.user-card {
  padding: 18px 0;
  border-width: 1px 0;
}

.segmented-tabs {
  padding: 0;
  border-width: 0 0 1px;
}

.seg-tab {
  border-width: 0 0 2px;
  border-radius: 0;
  box-shadow: none;
  opacity: 1;
}

.seg-tab.active {
  border-color: var(--pri);
  background: transparent;
  color: var(--pri);
  box-shadow: none;
}

.seg-tab span,
.seg-tab.active span {
  border-radius: 0;
  background: transparent;
  color: inherit;
}

.bid-list,
.hosp-list {
  gap: 0;
  border-top: 1px solid var(--bd);
}

.bid-card,
.hosp-card {
  border-width: 0 0 1px;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.bid-detail-row,
.hosp-tag,
.hosp-call-btn,
.btn-logout,
.btn-login {
  border-radius: 0;
  box-shadow: none;
}

.bid-detail-row {
  padding-left: 0;
  padding-right: 0;
  border-width: 1px 0;
  background: transparent;
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .bid-card:hover,
  .hosp-card:hover,
  .btn-login.line:hover,
  .btn-login.google:hover {
    transform: none;
    box-shadow: none;
  }
}
/* 帳戶頁依據動作與資料分層，不以大型空框包住全部內容。 */
.profile-page-wrapper {
  padding: 8px 18px 28px;
}
.profile-heading {
  padding: 20px 0;
  margin-bottom: 18px;
}
.profile-heading h1 {
  font-family: var(--font-heading-zh);
  font-size: clamp(2rem, 4.5vw, 3.5rem);
  line-height: 1.3;
}
.user-card {
  margin-bottom: 18px;
}
.login-prompt-box {
  padding: 22px 0;
  border: 0;
  border-bottom: 1px solid var(--bd);
}
.empty-state {
  padding: 28px 0;
  min-height: 0;
}
.btn-login,
.btn-quick,
.btn-logout,
.btn-hero,
.hosp-call-btn {
  min-height: 44px;
  border-radius: 2px;
  box-shadow: none;
}
.seg-tab {
  min-height: 44px;
  white-space: nowrap;
}
.segmented-tabs {
  overflow-x: auto;
}
.slim-title,
.hosp-name {
  font-family: var(--font-heading-zh);
  line-height: 1.5;
}
.slim-price {
  font-family: var(--font-body-zh);
  font-variant-numeric: tabular-nums;
}
.slim-card {
  border-radius: 0;
  box-shadow: none;
}
.hosp-link {
  text-decoration: underline;
  text-underline-offset: 4px;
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
.empty-state {
  border: 0;
  border-bottom: 1px solid var(--bd);
}
</style>

<style scoped>
.profile-heading {
  padding: 10px 0;
  margin-bottom: 10px;
  gap: 10px;
}
.user-card {
  padding: 12px 0;
  margin-bottom: 10px;
}
.segmented-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 3px;
  margin-bottom: 10px;
  overflow: visible;
}
.seg-tab {
  min-width: 0;
  padding: 8px 2px;
  gap: 4px;
}
.empty-state,
.login-prompt-box {
  padding: 16px 0;
}
.empty-icon {
  font-size: 28px;
  margin-bottom: 6px;
}
.user-text,
.bid-info,
.hosp-info {
  min-width: 0;
  overflow-wrap: anywhere;
}
.profile-page-wrapper .fav-btn {
  width: 44px;
  height: 44px;
  min-height: 44px;
  border: 1px solid var(--bd);
  border-radius: 50%;
  background: var(--card-bg-solid);
  color: var(--txt-muted);
  box-shadow: 0 2px 8px rgb(0 0 0 / 10%);
  text-shadow: none;
  filter: none;
  transform: none;
  animation: none;
}
.profile-page-wrapper .fav-btn.active {
  color: var(--pri);
  border-color: color-mix(in srgb, var(--pri) 35%, var(--bd));
}
.profile-card-link {
  position: absolute;
  inset: 0;
  z-index: 1;
}
.profile-card-link:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: -2px;
}
.profile-card-photo {
  position: relative;
  padding: 6px;
  overflow: hidden;
  border-bottom: 1px solid var(--bd);
  background: var(--card-bg-solid);
}
.profile-card-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.profile-card-heading .slim-title {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.profile-card-arrow {
  display: inline-grid;
  place-items: center;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  border: 1px solid var(--bd);
  border-radius: 50%;
  color: var(--pri);
  font-size: 14px;
  line-height: 1;
}
.profile-animal-card:has(.profile-card-link:focus-visible) .profile-card-arrow {
  background: var(--pri-btn);
  border-color: var(--pri-btn);
  color: #fff;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .profile-animal-card:hover .profile-card-arrow {
    background: var(--pri-btn);
    border-color: var(--pri-btn);
    color: #fff;
  }
}
@media (max-width: 767px) {
  .profile-page-wrapper {
    min-height: 0;
  }
  .seg-tab {
    font-size: 13px;
  }
  .seg-tab span {
    padding: 2px 4px;
    font-size: 11px;
  }
  .profile-heading p {
    margin: 0;
  }
  .user-card {
    gap: 8px;
  }
}
</style>
<style scoped>
@media (max-width: 767px) {
  .seg-tab {
    flex-direction: row;
    min-height: 44px;
    height: 44px;
    box-sizing: border-box;
  }
}
</style>
