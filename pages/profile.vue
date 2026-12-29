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

// 商品頁將最新紀錄加到陣列開頭，保留原順序。
const historyItems = computed(() => {
  return store.history.map((id) => store.inv.find((item) => item.ID === id)).filter(Boolean)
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
// 只捲動鍵盤焦點，滑鼠與觸控操作保持原位置。
function revealControl(event) {
  const el = event.target
  if (!(el instanceof HTMLElement) || !el.matches(':focus-visible')) return
  const target = el.matches('input[type=file]') ? el.parentElement : el
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}
</script>

<template>
  <div
    class="site-document-page profile-page-wrapper"
    data-testid="member-dashboard"
    @focusin="revealControl"
  >
    <header class="desk-title">
      <div>
        <p class="desk-label">GENCKO　/　MEMBER DESK</p>
        <h1>我的專區</h1>
      </div>
      <nav class="desk-shortcuts" aria-label="專區捷徑">
        <NuxtLink no-prefetch class="btn-app btn-app--text" to="/profile-care">飼養紀錄 ↗</NuxtLink>
        <NuxtLink no-prefetch class="btn-app btn-app--text" to="/shop/finder">到貨提醒 ↗</NuxtLink>
        <NuxtLink no-prefetch class="btn-app btn-app--secondary" to="/certificates">
          查詢個體證書 ↗
        </NuxtLink>
      </nav>
    </header>
    <div class="desk-layout">
      <aside class="account">
        <div class="account-card" :class="{ 'guest-card': !store.currentUser }">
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
              <div class="user-avatar-placeholder">
                <svg
                  viewBox="0 0 24 24"
                  width="30"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
              </div>
              <div class="user-text">
                <h2 class="user-name">訪客</h2>
                <span class="user-type">收藏保存在此瀏覽器</span>
              </div>
            </template>
          </div>

          <div class="header-actions">
            <NuxtLink
              v-if="store.currentUser?.type === 'google' && store.currentUser?.auctionAdmin"
              to="/shop/curate"
              no-prefetch
              class="btn-logout btn-app btn-app--ghost btn-app--sm"
            >
              分類與封面管理
            </NuxtLink>
            <NuxtLink
              v-if="store.currentUser?.auctionAdmin"
              to="/auction-management"
              no-prefetch
              class="btn-logout btn-app btn-app--ghost btn-app--sm"
            >
              競標管理
            </NuxtLink>
            <button
              v-if="store.currentUser"
              type="button"
              @click="store.logout"
              class="btn-logout btn-app btn-app--ghost btn-app--sm"
            >
              登出
            </button>
            <div v-else class="quick-login-row">
              <p style="flex-basis: 100%; margin: 0">
                使用 LINE 登入即可出價。Google 登入可查詢原帳號紀錄。
              </p>
              <button
                type="button"
                @click="store.loginWithLine"
                class="btn-quick line btn-app btn-app--secondary"
                title="LINE 登入"
                aria-label="LINE 登入"
              >
                <span class="line-wordmark" aria-hidden="true">LINE 登入</span>
              </button>
              <button
                type="button"
                @click="store.loginWithGoogle"
                class="btn-quick google btn-app btn-app--secondary"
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
                Google 登入
              </button>
            </div>
          </div>
        </div>

        <div class="favorites-backup">
          <h2>收藏備份</h2>
          <p>收藏不會隨登入同步。換裝置時可匯入備份，原有收藏會保留。</p>
          <button
            type="button"
            class="btn-outline btn-app btn-app--ghost btn-app--sm"
            :disabled="backupPending"
            :aria-busy="backupPending"
            @click="exportFavorites"
          >
            <span class="backup-direction" aria-hidden="true">↧</span>
            匯出收藏
          </button>
          <label
            class="btn-outline btn-app btn-app--ghost btn-app--sm"
            :class="{ 'is-pending': backupPending }"
          >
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

          <p v-if="backupStatus" class="backup-status" :data-state="backupState" role="status">
            <strong>{{ backupStateLabel }}</strong>
            <span>{{ backupStatus }}</span>
          </p>
        </div>
      </aside>
      <section class="records" aria-label="我的紀錄">
        <div
          ref="memberTabs"
          class="desk-tabs"
          role="group"
          aria-label="會員資料分類"
          :style="{ '--profile-tab': memberTabIndex }"
          @keydown="onMemberTabKey"
        >
          <button
            type="button"
            class="seg-tab btn-app btn-app--sm btn-app--ghost btn-app--toggle"
            :class="{ active: activeTab === 'wishlist' }"
            :aria-pressed="activeTab === 'wishlist'"
            @click="activeTab = 'wishlist'"
          >
            收藏
            <span>{{ wishlistItems.length }}</span>
          </button>
          <button
            type="button"
            class="seg-tab btn-app btn-app--sm btn-app--ghost btn-app--toggle"
            :class="{ active: activeTab === 'history' }"
            :aria-pressed="activeTab === 'history'"
            @click="activeTab = 'history'"
          >
            瀏覽
            <span>{{ historyItems.length }}</span>
          </button>
          <button
            type="button"
            class="seg-tab btn-app btn-app--sm btn-app--ghost btn-app--toggle"
            :class="{ active: activeTab === 'hospitals' }"
            :aria-pressed="activeTab === 'hospitals'"
            @click="activeTab = 'hospitals'"
          >
            醫院
            <span>{{ hospWishlistItems.length }}</span>
          </button>
          <button
            type="button"
            class="seg-tab btn-app btn-app--sm btn-app--ghost btn-app--toggle"
            :class="{ active: activeTab === 'bids' }"
            :aria-pressed="activeTab === 'bids'"
            @click="activeTab = 'bids'"
          >
            競標
            <span v-if="store.currentUser">{{ myBids.length }}</span>
            <svg
              v-else
              width="15"
              height="16"
              viewBox="0 0 16 18"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              aria-hidden="true"
            >
              <rect x="2" y="8" width="12" height="9" rx="2" />
              <path d="M4 8V5a4 4 0 0 1 8 0v3" />
            </svg>
          </button>
        </div>

        <!-- 🌟 內容顯示區 -->
        <div class="tab-content-area">
          <!-- Tab 1: 商品收藏 (本機) -->
          <div v-show="activeTab === 'wishlist'">
            <div v-if="wishlistItems.length === 0" class="record-note">
              <img class="panel-photo" src="/images/guide/hero-gecko.webp" alt="" />
              <p>尚無收藏個體。</p>
              <span>在商城點選愛心，就能在這裡找到喜歡的守宮。</span>
              <button
                type="button"
                class="btn-hero btn-app btn-app--primary"
                @click="router.push('/shop')"
              >
                前往商城
              </button>
            </div>

            <div v-else class="photo-grid">
              <article class="profile-animal-card ui-card" v-for="i in wishlistItems" :key="i.ID">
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
                    class="fav-btn btn-app btn-app--icon active"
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
                    class="animal-image"
                    loading="lazy"
                    decoding="async"
                  />
                  <div v-else class="missing-photo">暫無照片</div>
                </div>
                <div class="tile-body">
                  <small>{{ i.ID }}</small>
                  <div class="profile-card-heading">
                    <h3 class="tile-title" style="margin: 0">{{ i.Morph }}</h3>
                    <span class="profile-card-arrow" aria-hidden="true">↗</span>
                  </div>
                  <div class="tile-price" style="margin-top: 4px">
                    <div v-if="i.Status !== 'ForSale'">
                      <span v-if="i.Status === 'Sold'" class="status-badge s-sold">已售出</span>
                      <span v-else-if="i.Status === 'SelfKeep'" class="status-badge s-nfs">
                        非賣
                      </span>
                    </div>
                    <div v-else class="amount">
                      {{ isFeaturedAnimal(i) ? FEATURED_ANIMAL_PRICE_TEXT : `$${i.ListingPrice}` }}
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>

          <!-- Tab 2: 瀏覽紀錄 (本機 - 新增功能) -->
          <div v-show="activeTab === 'history'">
            <div v-if="historyItems.length === 0" class="record-note">
              <img class="panel-photo" src="/images/home-gecko.webp" alt="" />
              <p>尚無瀏覽紀錄。</p>
              <span>看過的個體會依瀏覽順序排列，最新的在最前面。</span>
              <button
                type="button"
                class="btn-hero btn-app btn-app--primary"
                @click="router.push('/shop')"
              >
                前往商城
              </button>
            </div>

            <div v-else class="photo-grid">
              <article
                class="profile-animal-card ui-card"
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
                    class="fav-btn btn-app btn-app--icon"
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
                    class="animal-image"
                    loading="lazy"
                    decoding="async"
                  />
                  <div v-else class="missing-photo">暫無照片</div>
                </div>
                <div class="tile-body">
                  <small>{{ i.ID }}</small>
                  <div class="profile-card-heading">
                    <h3 class="tile-title" style="margin: 0">{{ i.Morph }}</h3>
                    <span class="profile-card-arrow" aria-hidden="true">↗</span>
                  </div>
                  <div class="tile-price" style="margin-top: 4px">
                    <div v-if="i.Status !== 'ForSale'">
                      <span v-if="i.Status === 'Sold'" class="status-badge s-sold">已售出</span>
                      <span v-else-if="i.Status === 'SelfKeep'" class="status-badge s-nfs">
                        非賣
                      </span>
                    </div>
                    <div v-else class="amount">
                      {{ isFeaturedAnimal(i) ? FEATURED_ANIMAL_PRICE_TEXT : `$${i.ListingPrice}` }}
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>

          <!-- Tab 3: 收藏醫院 (本機) -->
          <div v-show="activeTab === 'hospitals'">
            <div v-if="hospitalDirectoryStatus === 'pending'" role="status" class="record-note">
              讀取收藏醫院中…
            </div>
            <div v-else-if="hospitalDirectoryError" role="alert" class="record-note">
              <p>收藏醫院暫時無法載入。</p>
              <button
                type="button"
                class="btn-hero btn-app btn-app--primary"
                @click="refreshHospitalDirectory()"
              >
                重新載入醫院
              </button>
            </div>
            <div v-else-if="hospWishlistItems.length === 0" class="record-note">
              <img class="panel-photo" src="/images/guide/fat-tailed-gecko.webp" alt="" />
              <p>您尚未收藏任何特寵醫院。</p>
              <span>在地圖收藏常用醫院，方便查地址與電話。</span>
              <button
                type="button"
                class="btn-hero btn-app btn-app--primary"
                @click="router.push('/hospital')"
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
                        class="fav-btn btn-app btn-app--icon active"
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
                      class="hosp-call-btn btn-app btn-app--secondary"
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
            <div v-if="!isAuctionMember(store.currentUser)" class="record-note bid-login">
              <img class="panel-photo" src="/images/guide/leopard-gecko.webp" alt="" />
              <h3>使用 Google 或 LINE 登入查看競標紀錄</h3>
              <p class="bid-intro">查看參與過的拍賣與出價進度。</p>

              <div class="login-buttons">
                <button
                  type="button"
                  @click="store.loginWithLine"
                  class="btn-login line btn-app btn-app--secondary"
                >
                  LINE 登入
                </button>
                <button
                  type="button"
                  @click="store.loginWithGoogle"
                  class="btn-login google btn-app btn-app--secondary"
                >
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

            <div v-else-if="isLoadingBids" class="bids-loading" role="status" aria-busy="true">
              <div class="loader" style="margin: 0 auto 15px auto"></div>
              讀取中...
            </div>

            <div v-else-if="bidsError" role="alert" class="record-note">
              <p>{{ bidsError }}</p>
              <button type="button" class="btn-hero btn-app btn-app--primary" @click="retryMyBids">
                重新載入競標紀錄
              </button>
            </div>
            <div v-else-if="myBids.length === 0" class="record-note">
              <img class="panel-photo" src="/images/home-gecko.webp" alt="" />
              <p>您尚未參與任何競標活動。</p>
              <button
                type="button"
                class="btn-hero btn-app btn-app--primary"
                @click="router.push('/auction')"
              >
                去競標區看看
              </button>
            </div>

            <div v-else class="bid-list">
              <NuxtLink
                no-prefetch
                :to="`/auction/${bid.auction_id}`"
                class="bid-card ui-card"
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
                  <div class="bid-heading">
                    <h3 style="margin: 0; font-size: 1.1rem; color: var(--txt); line-height: 1.3">
                      {{ bid.morph }}
                    </h3>
                    <span class="status-badge" :class="getAuctionStatus(bid).class">
                      {{ getAuctionStatus(bid).text }}
                    </span>
                  </div>
                  <div class="bid-detail-row">
                    <span>我的最高出價</span>
                    <strong style="color: var(--pri); font-size: 1.1rem">
                      ${{ bid.my_max_bid }}
                    </strong>
                  </div>
                  <div style="font-size: 0.8rem; color: var(--txt-muted); margin-top: 8px">
                    您共出價了 {{ bid.bid_count }} 次
                  </div>
                </div>
              </NuxtLink>
            </div>
          </div>
        </div>
      </section>
    </div>
    <nav class="desk-links" aria-label="常用工具">
      <NuxtLink
        no-prefetch
        v-for="entry in [
          { name: '個體比較', to: '/compare', label: 'COMPARE' },
          { name: '健康評估', to: '/health', label: 'HEALTH' },
          { name: '特寵醫院', to: '/hospital', label: 'HOSPITALS' }
        ]"
        :key="entry.to"
        :to="entry.to"
        class="ui-card"
      >
        <span class="desk-label">{{ entry.label }}</span>
        <strong>{{ entry.name }}</strong>
        <span aria-hidden="true">↗</span>
      </NuxtLink>
    </nav>
  </div>
</template>
<style scoped>
.profile-page-wrapper {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: clamp(14px, 1.25vw, 22px);
  padding-block: var(--site-page-top-space, 10px) 20px;
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
  --gap: clamp(12px, 1.15vw, 20px);
}
.desk-label,
.tile-body small {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.desk-title,
.user-info,
.header-actions,
.quick-login-row,
.favorites-backup,
.login-buttons,
.profile-card-heading,
.hosp-content-row,
.bid-detail-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.desk-title,
.profile-card-heading,
.hosp-content-row,
.bid-detail-row {
  justify-content: space-between;
}
.desk-title {
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.desk-shortcuts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
}
.profile-page-wrapper :deep(:is(button, a, label:has(input[type='file']))) {
  scroll-margin-block: calc(var(--site-nav-height, 64px) + 12px) 96px;
}
.desk-layout .account .account-card {
  background: linear-gradient(125deg, var(--tint), var(--soft));
}
.desk-layout {
  display: grid;
  grid-template-columns: clamp(320px, 26vw, 460px) minmax(0, 1fr);
  gap: var(--gap);
}
.account,
.records,
.user-text,
.bid-info,
.hosp-info {
  min-width: 0;
}
.account,
.records {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.account-card,
.favorites-backup,
.record-note,
.bid-card,
.hosp-card,
.desk-links a {
  border-radius: 20px;
  background: var(--soft);
  padding: var(--pad);
}
.user-avatar,
.user-avatar-placeholder {
  width: 46px;
  height: 46px;
  object-fit: cover;
  flex: none;
  border-radius: 50%;
  background: var(--tint);
  color: var(--pri);
  display: grid;
  place-items: center;
  font-size: 22px;
}
#main-content .account .user-name,
.favorites-backup h2,
.hosp-name {
  margin: 0;
  font-size: 20px;
  line-height: 1.5;
}
#main-content .account .user-type,
.quick-login-row p,
.favorites-backup p,
.record-note > span {
  font-size: 15px;
  line-height: 1.7;
  color: var(--txt-muted);
  margin: 0;
}
.header-actions,
.quick-login-row,
.favorites-backup,
.login-buttons {
  flex-wrap: wrap;
  gap: 7px;
}
.header-actions {
  margin-top: 8px;
}
.quick-login-row button,
.favorites-backup .btn-app {
  flex: 1;
  white-space: nowrap;
  padding-inline: 8px;
  min-height: 44px;
}
.quick-login-row .line-wordmark {
  white-space: nowrap;
  width: auto;
  color: inherit;
}
.favorites-backup :is(h2, p) {
  flex-basis: 100%;
}
.favorites-backup label {
  position: relative;
  overflow: hidden;
  cursor: pointer;
}
.favorites-backup input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.favorites-backup label:focus-within,
.profile-card-link:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: -3px;
}
.backup-status strong,
.backup-direction,
.profile-card-arrow,
.amount,
.fav-btn.active {
  color: var(--pri);
}
.backup-status strong {
  margin-right: 8px;
}
.desk-tabs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.desk-tabs .seg-tab {
  min-height: 48px;
  min-width: 0;
  gap: 6px;
  padding-inline: 4px;
}
.desk-tabs:after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 25%;
  height: 2px;
  transform: translateX(calc(var(--profile-tab) * 100%));
  background: var(--pri);
  pointer-events: none;
}
.tab-content-area,
.tab-content-area > div {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.record-note {
  display: flex;
  align-items: start;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  position: relative;
  overflow: hidden;
  flex: 1;
  min-height: 132px;
}
.record-note:has(.panel-photo) {
  padding-right: 50%;
  min-height: 235px;
}
.record-note .panel-photo {
  position: absolute;
  right: 0;
  top: 0;
  width: 47%;
  height: 100%;
  object-fit: cover;
  object-position: 100% center;
}
.record-note > p,
.record-note > h3 {
  margin: 0;
  font: 700 clamp(20px, 1.8vw, 32px)/1.45 var(--font-heading-zh);
}
.record-note .btn-app {
  margin-top: 4px;
}
.desk-links {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--gap);
  margin-top: var(--gap);
}
.desk-links a {
  display: grid;
  grid-template-columns: 1fr auto;
  color: inherit;
  text-decoration: none;
  border: 0;
  box-shadow: none;
  align-items: center;
}
.desk-links strong {
  grid-column: 1;
  font-size: 19px;
}
.desk-links a > span:last-child {
  grid-row: 1/3;
  grid-column: 2;
  color: var(--pri);
  font-size: 24px;
}
.photo-grid,
.hosp-list,
.bid-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 245px), 1fr));
  gap: 16px;
}
#main-content .photo-grid .profile-animal-card {
  display: block;
  position: relative;
  min-width: 0;
  background: var(--soft);
  border: 0;
  border-radius: 18px;
  padding: 0;
  box-shadow: none;
  overflow: hidden;
}
.profile-card-link {
  position: absolute;
  inset: 0;
  z-index: 2;
}
.profile-card-photo {
  aspect-ratio: 1.35;
  overflow: hidden;
}
.profile-card-photo :deep(img),
.profile-card-photo :deep(.article-image-fallback),
.missing-photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: grid;
  place-items: center;
}
.tile-body {
  padding: 12px;
}
.tile-title {
  font-size: 18px;
  line-height: 1.45;
}
.tile-price {
  font-size: 16px;
  font-weight: 700;
}
.profile-card-heading {
  align-items: start;
}
.sold-stamp {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 3px 10px;
  border-radius: 18px;
  background: var(--card-bg-solid);
  font-weight: 700;
}
.profile-page-wrapper .fav-btn {
  position: static;
  background: var(--card-bg-solid);
  min-height: 44px;
  min-width: 44px;
}
.hosp-list,
.bid-list {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
}
.hosp-content-row {
  flex-wrap: wrap;
}
.hosp-detail-row {
  display: flex;
  align-items: center;
  gap: 10px;
  color: inherit;
  margin-top: 10px;
}
.hosp-link {
  min-height: 44px;
  margin-top: 0;
}
.hosp-icon {
  flex: none;
  width: 20px;
  height: 20px;
  color: var(--pri);
}
.hosp-actions {
  display: grid;
  gap: 10px;
}
.bid-card {
  display: flex;
  align-items: center;
  gap: 16px;
  color: inherit;
  text-decoration: none;
}
.bid-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.bid-card .status-badge {
  flex: none;
}
.bids-loading {
  padding: 16px;
  text-align: center;
  color: var(--txt-muted);
}
.record-note .bid-intro {
  font: 400 15px/1.55 var(--font-body-zh);
  color: var(--txt-muted);
}
.records :deep(.outcomes) {
  margin-block: 0 8px;
}
.records :deep(.outcomes :is(h2, h3)) {
  margin: 0 0 6px;
  font-size: 20px;
  line-height: 1.4;
}
.records :deep(.outcomes article) {
  margin-block: 8px;
  padding: 12px;
  border-radius: 14px;
  border-color: var(--bd);
}
.records :deep(.outcomes p) {
  margin-block: 4px;
}
.bid-img {
  width: 28%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 14px;
}
.bid-info {
  flex: 1;
}
.bid-detail-row {
  flex-wrap: wrap;
}
.profile-page-wrapper .tile-price .status-badge {
  background: var(--tint);
  color: var(--pri);
  box-shadow: none;
  border-radius: 6px;
  padding: 3px 8px;
}
.status-badge {
  font-size: 14px;
  font-weight: 650;
  color: var(--pri);
}
@media (prefers-reduced-motion: no-preference) {
  .desk-tabs:after {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .profile-card-photo :deep(img),
  .desk-links a > span:last-child {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .profile-animal-card:hover :deep(img) {
    transform: scale(1.05);
  }
  .desk-links a:hover > span:last-child {
    transform: translate(3px, -3px);
  }
}
@media (max-width: 1000px) {
  .desk-layout {
    grid-template-columns: 1fr;
  }
  .account {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .record-note:has(.panel-photo) {
    min-height: 212px;
  }
}
@media (max-width: 700px) {
  .profile-page-wrapper {
    --pad: 12px;
    padding-block: 6px 16px;
  }
  .desk-title {
    gap: 0;
    margin-bottom: 6px;
  }
  .desk-title > div {
    display: flex;
    flex-direction: row-reverse;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    gap: 4px;
  }
  .desk-shortcuts {
    width: 100%;
    justify-content: space-between;
    gap: 2px;
  }
  .desk-title .btn-app {
    font-size: 13px;
    padding-inline: 4px;
  }
  .desk-title h1 {
    margin-bottom: 0;
  }
  .account {
    display: contents;
  }
  .account-card:not(.guest-card) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px;
  }
  .account-card:not(.guest-card) .header-actions {
    margin: 0;
    max-width: 112px;
    justify-content: end;
  }
  .desk-layout {
    gap: 10px;
  }
  .favorites-backup {
    grid-row: 3;
  }
  .desk-label {
    font-size: 10px;
  }
  .desk-title .desk-label {
    letter-spacing: 0.04em;
  }
  .user-avatar-placeholder,
  .user-avatar {
    width: 46px;
    height: 46px;
  }
  .header-actions {
    margin-top: 6px;
  }
  .quick-login-row p,
  .favorites-backup p {
    font-size: 14px;
  }
  .desk-tabs .seg-tab {
    font-size: 14px;
    gap: 3px;
    padding: 0;
    white-space: normal;
    flex-wrap: wrap;
  }
  .record-note:has(.panel-photo) {
    padding: 12px;
    min-height: 0;
    gap: 8px;
  }
  .record-note .panel-photo {
    width: 32%;
    height: 100%;
  }
  .record-note:has(.panel-photo):not(.bid-login) {
    padding-right: calc(32% + 10px);
  }
  .bid-login .panel-photo {
    position: static;
    width: 100%;
    height: 80px;
    border-radius: 10px;
  }
  .desk-tabs .seg-tab span {
    font-variant-numeric: tabular-nums;
  }
  .record-note > p,
  .record-note > h3 {
    font-size: 18px;
  }
  .bid-card {
    gap: 10px;
  }
  .bid-img {
    width: 23%;
  }
  .desk-links {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .desk-links a {
    padding: 10px 14px;
    display: flex;
    gap: 10px;
  }
  .desk-links strong {
    order: -1;
    font-size: 16px;
  }
  .desk-links a > span:last-child {
    margin-left: auto;
    font-size: 18px;
  }
  .photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .tile-body {
    padding: 10px;
  }
  .tile-title {
    font-size: 16px;
  }
  .profile-card-photo {
    aspect-ratio: 1.22;
  }
}
@media (max-width: 768px) {
  .profile-page-wrapper :deep(:is(button, a, label:has(input[type='file']))) {
    scroll-margin-block: 12px calc(var(--mobile-nav-height, 64px) + 96px);
  }
}
@media (max-height: 540px) {
  /* 矮視窗採用站內既有的頁尾詢問位置，保留連結與內容。 */
  :global(#main-content:has(.profile-page-wrapper) ~ .floating-inquire-btn) {
    position: static;
    width: fit-content;
    margin: 8px auto 16px;
    scroll-margin-bottom: 88px;
  }
  .profile-page-wrapper :deep(:is(button, a, label:has(input[type='file']))) {
    scroll-margin-bottom: calc(var(--mobile-nav-height, 64px) + 8px);
  }
  .profile-card-photo {
    max-height: 94px;
  }
}
</style>
