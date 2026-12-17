<script setup>
import { useCopyFeedback } from '~/composables/useCopyFeedback'
const beginCopy = useCopyFeedback()
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useMainStore } from '~/stores/useMainStore'
import { OFFICIAL_LINE_INBOX_URL } from '~/utils/auction-contact'
import { auctionState } from '~/utils/auction-presentation'
import { readAuctionBidderContacts } from '~/utils/auction-admin'
import { createRequestDeadline } from '~/utils/request-deadline'

const store = useMainStore()
const supabase = useSupabaseClient()
const now = ref(store.auctionNow())
let clockTimer
const updateClock = () => {
  now.value = store.auctionNow()
}
onMounted(() => {
  updateClock()
  clockTimer = setInterval(() => {
    if (document.visibilityState === 'visible') updateClock()
  }, 1000)
  document.addEventListener('visibilitychange', updateClock)
})
useHead({ title: '競標管理', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
const selectedAuction = ref(null)
const creating = ref(false)
const publicationNotice = ref('')
const auctionId = computed(() => selectedAuction.value?.id || '')
const auctions = ref([])
const listLoading = ref(false)
const listError = ref('')
const listQuery = ref('')
const listFilter = ref('all')
const visibleAuctions = computed(() => {
  const query = listQuery.value.trim().toLocaleLowerCase()
  return auctions.value.filter((auction) => {
    const state = auctionState(auction, now.value).status
    return (
      (!query || `${auction.id} ${auction.morph || ''}`.toLocaleLowerCase().includes(query)) &&
      (listFilter.value === 'all' ||
        (listFilter.value === 'active'
          ? state === 'active'
          : listFilter.value === 'scheduled'
            ? state === 'scheduled'
            : ['ended', 'closed'].includes(state)))
    )
  })
})
const bidderGroups = computed(() => {
  const groups = new Map()
  for (const bid of rows.value) {
    const key = bid.user_id || bid.id
    const group = groups.get(key)
    if (!group) groups.set(key, { ...bid, bids: [bid] })
    else {
      group.bids.push(bid)
      if (bid.amount > group.amount) Object.assign(group, bid)
    }
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount)
})
const manager = computed(
  () => store.currentUser?.type === 'google' && store.currentUser?.auctionAdmin === true
)
const detailHeading = ref(null)
const listHeading = ref(null)
const workflowPanel = ref(null)
let listRevision = 0
let bidderRead, listRead
let copyRevision = 0
let liveChannel, liveTimer, liveDebounce
let liveGeneration = 0
let disposed = false
function stopLive() {
  liveGeneration++
  clearInterval(liveTimer)
  clearTimeout(liveDebounce)
  liveDebounce = null
  if (liveChannel) void supabase.removeChannel(liveChannel)
  liveChannel = null
  document.removeEventListener('visibilitychange', queueLiveRefresh)
  window.removeEventListener('online', queueLiveRefresh)
}
function queueLiveRefresh() {
  if (disposed || !manager.value || document.hidden || !navigator.onLine) return
  if (liveDebounce) return
  const generation = liveGeneration
  liveDebounce = setTimeout(async () => {
    liveDebounce = null
    if (
      disposed ||
      generation !== liveGeneration ||
      !manager.value ||
      document.hidden ||
      !navigator.onLine
    )
      return
    if (listLoading.value || loading.value) {
      queueLiveRefresh()
      return
    }
    await loadAuctions()
    if (disposed || generation !== liveGeneration || !manager.value || !selectedAuction.value)
      return
    await Promise.allSettled([search(true), workflowPanel.value?.refreshIfIdle()])
  }, 400)
}
function startLive() {
  if (!import.meta.client) return
  stopLive()
  if (!manager.value) return
  liveChannel = supabase
    .channel('auction-management-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'auctions' }, queueLiveRefresh)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'auction_bids' },
      queueLiveRefresh
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') queueLiveRefresh()
    })
  liveTimer = setInterval(queueLiveRefresh, 15000)
  document.addEventListener('visibilitychange', queueLiveRefresh)
  window.addEventListener('online', queueLiveRefresh)
}
async function loadAuctions() {
  if (disposed || !manager.value) return
  listRead?.abort()
  const scope = (listRead = createRequestDeadline())
  const request = ++listRevision
  listLoading.value = true
  listError.value = ''
  try {
    const result = await scope.run(async (signal) => {
      const rows = []
      for (let offset = 0; ; offset += 500) {
        if (signal.aborted) throw Error('查詢已取消')
        const { data, error } = await supabase
          .from('auctions')
          .select('id,morph,status,start_price,min_increment,buy_now_price,start_time,end_time')
          .order('end_time', { ascending: false, nullsFirst: false })
          .order('id')
          .range(offset, offset + 499)
          .abortSignal(signal)
        if (error) throw error
        if (!Array.isArray(data)) throw Error('場次列表回應不完整')
        rows.push(...data)
        if (data.length < 500) return rows
      }
    })
    if (request !== listRevision) return
    auctions.value = result
    if (selectedAuction.value) {
      const latest = result.find((a) => a.id === selectedAuction.value.id)
      if (latest) selectedAuction.value = latest
    }
  } catch {
    if (request === listRevision) listError.value = '場次列表暫時無法載入，請重試。'
  } finally {
    if (request === listRevision) listLoading.value = false
  }
}
async function selectAuction(auction) {
  copyRevision++
  selectedAuction.value = auction
  void search()
  await nextTick()
  detailHeading.value?.focus()
}
async function backToList() {
  copyRevision++
  bidderRead?.abort()
  revision++
  selectedAuction.value = null
  rows.value = []
  loading.value = false
  message.value = ''
  searched.value = false
  await nextTick()
  listHeading.value?.focus()
}
async function openListing() {
  await backToList()
  creating.value = true
  publicationNotice.value = ''
}
function cancelListing() {
  creating.value = false
  void backToList()
}
async function listingCreated(id) {
  creating.value = false
  publicationNotice.value = `場次已上架：${id}`
  await loadAuctions()
  const created = auctions.value.find((a) => a.id === id)
  if (created) await selectAuction(created)
}
const statusText = (auction) => auctionState(auction, now.value).text
const formatTime = (value) =>
  value && Number.isFinite(new Date(value).getTime())
    ? new Date(value).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false })
    : '未設定'
onBeforeUnmount(() => {
  disposed = true
  copyRevision++
  listRead?.abort()
  stopLive()
  bidderRead?.abort()
  clearInterval(clockTimer)
  document.removeEventListener('visibilitychange', updateClock)
  revision++
  listRevision++
})
const rows = ref([])
const loading = ref(false)
const searched = ref(false)
const message = ref('')
let revision = 0
watch(
  () => `${store.currentUser?.id || ''}:${manager.value}`,
  () => {
    copyRevision++
    listRead?.abort()
    bidderRead?.abort()
    revision++
    rows.value = []
    loading.value = false
    searched.value = false
    message.value = ''
    selectedAuction.value = null
    creating.value = false
    publicationNotice.value = ''
    auctions.value = []
    listRevision++
    listLoading.value = false
    listError.value = ''
    listQuery.value = ''
    listFilter.value = 'all'
    if (manager.value) void loadAuctions()
    startLive()
  },
  { immediate: true }
)
async function search(quiet = false) {
  if (disposed || !manager.value) return
  // DOM 點擊事件會傳入 Event，只有明確的 true 才是背景更新。
  quiet = quiet === true
  bidderRead?.abort()
  const request = ++revision
  const id = auctionId.value.trim()
  if (!quiet) {
    rows.value = []
    searched.value = false
  }
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    loading.value = false
    message.value = '請輸入完整場次編號。'
    return
  }
  const scope = (bidderRead = createRequestDeadline())
  loading.value = true
  message.value = ''
  try {
    // 權限由資料庫查核實際管理員設定，不能只相信前端旗標。
    const data = await scope.run((signal) => readAuctionBidderContacts(supabase, id, signal))
    if (request !== revision) return
    rows.value = data || []
    searched.value = true
  } catch (error) {
    if (request === revision) {
      rows.value = []
      searched.value = false
      message.value =
        error?.code === '42501'
          ? '此帳號沒有競標管理權限，請使用指定的 Google 管理員帳號登入。'
          : '暫時無法取得出價者資料，請稍後重試。'
    }
  } finally {
    if (request === revision) loading.value = false
  }
}
async function copy(value) {
  const request = ++copyRevision
  const feedback = beginCopy()
  try {
    await navigator.clipboard.writeText(value)
    if (!feedback.current()) return
    if (request === copyRevision) {
      feedback.success()
      message.value = '已複製。'
    }
  } catch {
    if (!feedback.current()) return
    if (request === copyRevision) message.value = '無法自動複製，請選取文字複製。'
  }
}
// 統計沿用列表的場次狀態與時鐘，開標或截止時同步更新。
const stageTotals = computed(() => {
  const totals = { active: 0, scheduled: 0, closed: 0 }
  for (const auction of auctions.value) {
    const { status } = auctionState(auction, now.value)
    if (status === 'active' || status === 'scheduled') totals[status]++
    else if (status === 'ended' || status === 'closed') totals.closed++
  }
  return totals
})
const stages = [
  { key: 'active', label: '競標中' },
  { key: 'scheduled', label: '尚未開標' },
  { key: 'closed', label: '已截止／未開放' }
]
</script>

<template>
  <div class="site-document-page management">
    <header class="admin-top">
      <div>
        <p class="eyebrow">GENCKO　/　AUCTIONS</p>
        <h1>競標管理</h1>
        <p>場次、領標與核帳，一處管理。</p>
      </div>
      <div v-if="store.currentUser" class="account-row">
        <span>目前帳號：{{ store.currentUser.email || store.currentUser.name }}</span>
        <button class="btn-app btn-app--secondary btn-app--sm" type="button" @click="store.logout">
          登出
        </button>
        <button
          class="btn-app btn-app--secondary btn-app--sm"
          v-if="!manager"
          type="button"
          @click="store.loginWithGoogle"
        >
          切換 Google 管理員登入
        </button>
      </div>
    </header>
    <section v-if="!store.currentUser" class="access-box gate">
      <div>
        <h2>管理員登入</h2>
        <p>請使用指定的 Google 管理員帳號登入。</p>
        <button type="button" class="btn-app btn-app--primary" @click="store.loginWithGoogle">
          Google 管理員登入
        </button>
      </div>
      <img src="/images/guide/hero-gecko.webp" alt="" />
    </section>
    <section v-else>
      <p v-if="!manager" role="status" class="access-box">
        目前登入的是一般會員帳號。請切換指定的 Google 管理員帳號，才能管理競標；LINE
        登入是供客人出價使用。
      </p>
      <template v-else>
        <p v-if="publicationNotice" role="status">{{ publicationNotice }}</p>
        <AuctionListingForm
          v-if="creating"
          :owner-id="store.currentUser.id"
          :key="store.currentUser.id"
          @cancel="cancelListing"
          @created="listingCreated"
        />
        <section v-else-if="!selectedAuction" aria-label="場次列表">
          <div
            class="stage-grid"
            v-if="auctions.length"
            role="group"
            aria-label="依場次狀態快速篩選"
          >
            <button
              v-for="stage in stages"
              type="button"
              :key="stage.key"
              class="ui-card ui-press stage"
              :aria-pressed="listFilter === stage.key"
              @click="listFilter = listFilter === stage.key ? 'all' : stage.key"
            >
              <span>{{ stage.label }}</span>
              <strong>{{ stageTotals[stage.key] }}</strong>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path
                  :d="
                    stage.key === 'active'
                      ? 'M4 12h4l2-5 4 10 2-5h4'
                      : stage.key === 'scheduled'
                        ? 'M12 6v6l4 2'
                        : 'M7 12l3 3 7-7'
                  "
                />
              </svg>
            </button>
          </div>
          <div class="section-heading">
            <h2 ref="listHeading" tabindex="-1">
              場次列表
              <small>{{ auctions.length }} 場</small>
            </h2>
            <button
              class="btn-app btn-app--secondary"
              type="button"
              :disabled="listLoading"
              @click="loadAuctions"
            >
              重新載入場次
            </button>
            <button class="btn-app btn-app--primary" type="button" @click="openListing">
              新增競標場次
            </button>
          </div>
          <div class="list-tools">
            <label>
              搜尋場次
              <input v-model="listQuery" type="search" placeholder="場次編號或品系" />
            </label>
            <label>
              場次狀態
              <select v-model="listFilter" aria-label="場次狀態">
                <option value="all">全部場次</option>
                <option value="active">競標中</option>
                <option value="scheduled">尚未開標</option>
                <option value="closed">已截止／未開放</option>
              </select>
            </label>
          </div>
          <details data-disclosure class="schedule-note">
            <summary>開標時間與自動排程說明</summary>
            <p>
              按「新增競標場次」可選立即開標或預約開標，時間一律採台灣時間。預約場次先公開顯示倒數，開標前不能出價。截止後自動結算，結標起
              24 小時內須完成付款核帳，公開列表保留 48 小時。
            </p>
          </details>
          <p v-if="listLoading" role="status">載入場次中…</p>
          <div v-else-if="listError" role="alert">
            <p>{{ listError }}</p>
          </div>
          <p v-else-if="!auctions.length">目前沒有競標場次。</p>
          <p v-else-if="!visibleAuctions.length" role="status">
            沒有符合條件的場次，請調整搜尋或狀態。
          </p>
          <ul v-else class="auction-list">
            <li v-for="auction in visibleAuctions" :key="auction.id">
              <button
                type="button"
                class="auction-row ui-card ui-press"
                :data-stage="auctionState(auction, now).status"
                @click="selectAuction(auction)"
              >
                <span>
                  <strong>{{ auction.morph || auction.id }}</strong>
                  <small>{{ auction.id }}</small>
                </span>
                <span class="opening">
                  <small>起標價</small>
                  <strong>NT$ {{ (auction.start_price ?? 0).toLocaleString('zh-TW') }}</strong>
                </span>
                <span class="timing">
                  <b class="status-chip">{{ statusText(auction) }}</b>
                  <small>截止 {{ formatTime(auction.end_time) }}</small>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </li>
          </ul>
        </section>
        <section v-else aria-label="場次資訊">
          <div class="section-heading">
            <button
              class="btn-app btn-app--secondary btn-app--sm"
              type="button"
              @click="backToList"
            >
              返回場次列表
            </button>
            <NuxtLink
              class="btn-app btn-app--ghost btn-app--sm"
              :to="`/auction/${encodeURIComponent(auctionId)}`"
              no-prefetch
            >
              查看公開場次頁 ↗
            </NuxtLink>
          </div>
          <h2 ref="detailHeading" class="detail-title" tabindex="-1">
            {{ selectedAuction.morph || auctionId }}
            <span class="status-chip">{{ statusText(selectedAuction) }}</span>
          </h2>
          <div class="detail-grid">
            <dl class="auction-summary">
              <dt>場次編號</dt>
              <dd>{{ auctionId }}</dd>
              <dt>狀態</dt>
              <dd>{{ statusText(selectedAuction) }}</dd>
              <dt>截止時間</dt>
              <dd>{{ formatTime(selectedAuction.end_time) }}</dd>
              <dt>開標時間</dt>
              <dd>
                {{
                  selectedAuction.start_time ? formatTime(selectedAuction.start_time) : '立即開標'
                }}
              </dd>
              <dt>起標價</dt>
              <dd>NT$ {{ selectedAuction.start_price ?? 0 }}</dd>
              <dt>最低增額</dt>
              <dd>NT$ {{ selectedAuction.min_increment ?? 100 }}</dd>
              <template v-if="selectedAuction.buy_now_price > 0">
                <dt>直購價</dt>
                <dd>NT$ {{ selectedAuction.buy_now_price }}</dd>
              </template>
            </dl>
            <p v-if="listError" role="status">{{ listError }}</p>
            <AuctionAdminWorkflow
              ref="workflowPanel"
              :auction-id="auctionId"
              :key="`${store.currentUser.id}:${auctionId}`"
            />
          </div>
          <div class="section-heading">
            <h3>
              出價者
              <small>{{ bidderGroups.length }} 位 · {{ rows.length }} 筆出價</small>
            </h3>
            <button
              class="btn-app btn-app--secondary btn-app--sm"
              type="button"
              :disabled="loading"
              @click="search"
            >
              重新載入出價者
            </button>
          </div>
          <p v-if="rows.some((bid) => bid.line_user_id)" class="note contact-note">
            聯絡客人：開啟官方 LINE 收件匣，以 LINE 名稱搜尋，再核對客人傳來的領標場次。LINE 使用者
            ID 不是加好友 ID。
          </p>
          <p v-if="loading" role="status">載入出價者中…</p>
        </section>
        <p v-if="message" role="status">{{ message }}</p>
        <p v-if="searched && !rows.length">此場次尚無出價紀錄。</p>
        <div v-if="rows.length" class="bidder-list" aria-label="出價者紀錄">
          <article v-for="bid in bidderGroups" :key="bid.user_id || bid.id" class="bidder-card">
            <div class="bid-heading">
              <h3>{{ bid.user_name }}</h3>
              <strong>NT$ {{ bid.amount.toLocaleString() }}</strong>
            </div>
            <p>
              {{
                new Date(bid.bid_time).toLocaleString('zh-TW', {
                  timeZone: 'Asia/Taipei',
                  hour12: false
                })
              }}
            </p>
            <dl>
              <dt>登入方式</dt>
              <dd>{{ bid.contact_provider === 'line' ? 'LINE' : 'Google／其他會員' }}</dd>
              <template v-if="bid.line_user_id">
                <dt>LINE 名稱</dt>
                <dd>{{ bid.line_name || '未提供' }}</dd>
              </template>
              <template v-else>
                <dt>聯絡識別</dt>
                <dd>{{ bid.phone }}</dd>
              </template>
            </dl>
            <div class="contact-actions">
              <button
                class="btn-app btn-app--secondary btn-app--sm"
                type="button"
                @click="copy(bid.user_id)"
              >
                複製會員編號
              </button>
              <a
                class="btn-app btn-app--secondary btn-app--sm"
                v-if="bid.line_user_id"
                :href="OFFICIAL_LINE_INBOX_URL"
                target="_blank"
                rel="noopener noreferrer"
              >
                開啟官方 LINE 收件匣
              </a>
              <button
                class="btn-app btn-app--secondary btn-app--sm"
                v-if="bid.line_name"
                type="button"
                @click="copy(bid.line_name)"
              >
                複製 LINE 名稱
              </button>
            </div>
            <details data-disclosure class="bid-history">
              <summary>出價紀錄與會員識別 · {{ bid.bids.length }} 筆</summary>
              <p class="note">會員編號：{{ bid.user_id }}</p>
              <p v-if="bid.line_user_id" class="note">LINE 使用者 ID：{{ bid.line_user_id }}</p>
              <ul>
                <li v-for="entry in bid.bids" :key="entry.id">
                  NT$ {{ entry.amount.toLocaleString('zh-TW') }}
                  <time>{{ formatTime(entry.bid_time) }}</time>
                </li>
              </ul>
            </details>
          </article>
        </div>
      </template>
    </section>
    <NuxtLink class="back-link btn-app btn-app--ghost" to="/auction" no-prefetch>
      返回線上競標
    </NuxtLink>
  </div>
</template>

<style scoped>
.management {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: clamp(18px, 2vw, 38px);
  padding-block: clamp(18px, 2.1vw, 42px) 36px;
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.admin-top,
.account-row,
.studio-version,
.section-heading,
.bid-heading,
.contact-actions,
.detail-title {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.admin-top,
.section-heading,
.bid-heading {
  justify-content: space-between;
}
.admin-top {
  margin-bottom: 18px;
}
.admin-top p,
.admin-top h1,
.section-heading :is(h2, h3),
.bid-heading h3 {
  margin: 0;
}
.admin-top .eyebrow {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.admin-top p:last-child,
.note,
.studio-note,
.access-box p,
.studio-access p,
small {
  color: var(--txt-muted);
  font-size: 15px;
}
.access-box,
.studio-access {
  background: var(--soft);
  border-radius: 24px;
  overflow: hidden;
  padding: var(--pad);
}
.gate {
  display: grid;
  grid-template-columns: 1fr 46%;
  align-items: stretch;
  padding: 0;
}
.gate > div {
  align-self: center;
  padding: clamp(24px, 4vw, 64px);
}
.gate img {
  width: 100%;
  height: 100%;
  max-height: 420px;
  min-height: 280px;
  object-fit: cover;
  object-position: right;
}
.gate h2 {
  font: 700 clamp(22px, 2vw, 34px)/1.35 var(--font-heading-zh);
  margin: 0;
}
.gate .btn-app {
  margin: 6px 8px 0 0;
}
.admin-top .btn-app,
.gate .btn-app {
  max-width: 100%;
  white-space: normal;
}
input:not([type='checkbox']),
select {
  font: inherit;
  width: 100%;
  min-width: 0;
  min-height: 46px;
  border-radius: 12px;
  border: 1px solid var(--bd);
  padding: 9px 12px;
  background: var(--bg-dark);
  color: var(--txt);
}
:where(input, select, summary):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 3px;
}
@media (max-width: 700px) {
  .gate {
    grid-template-columns: minmax(0, 1fr);
  }
  .gate img {
    grid-row: 1;
    min-height: 0;
    height: clamp(140px, 44vw, 250px);
  }
  .admin-top p:last-child {
    font-size: 14px;
  }
}

.account-row {
  font-size: 14px;
  color: var(--txt-muted);
}
.stage-grid,
.bidder-list,
.detail-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}
.stage-grid .stage {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 6px;
  text-align: left;
  position: relative;
  padding: 18px var(--pad);
  border-radius: 18px;
  background: var(--soft);
  border: 1px solid transparent;
  box-shadow: none;
  color: var(--txt);
  font: inherit;
  cursor: pointer;
}
.stage strong {
  font: 700 clamp(28px, 2.6vw, 44px)/1.15 var(--font-body-zh);
  grid-column: 1;
}
.stage svg {
  grid-area: 1/2/3/3;
  color: var(--pri);
}
.stage-grid .stage[aria-pressed='true'] {
  border-color: var(--pri);
  background: var(--tint);
}
.section-heading {
  margin: 18px 0 12px;
}
.section-heading h2 {
  margin-right: auto;
}
.section-heading small {
  margin-left: 6px;
  font-weight: 500;
}
.list-tools {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(180px, 24%);
  gap: 14px;
}
.list-tools label {
  display: grid;
  gap: 6px;
  font-weight: 600;
  font-size: 15px;
  min-width: 0;
}
.list-tools input,
.list-tools select {
  font-weight: 400;
  font-size: 16px;
  background: var(--soft);
  border-color: transparent;
}
summary {
  cursor: pointer;
  min-height: 44px;
  padding: 10px 0;
  font-weight: 600;
}
.schedule-note {
  margin-block: 6px;
  color: var(--txt-muted);
  font-size: 14px;
}
.auction-list,
.bid-history ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.auction-list {
  display: grid;
  gap: 10px;
}
.auction-list .auction-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(135px, 0.4fr) minmax(300px, 0.9fr) auto;
  gap: 16px;
  text-align: left;
  width: 100%;
  align-items: center;
  min-width: 0;
  padding: 16px var(--pad);
  border: 0;
  border-radius: 16px;
  color: var(--txt);
  background: var(--soft);
  box-shadow: none;
  font: inherit;
  cursor: pointer;
}
.auction-row span {
  display: grid;
  gap: 4px;
}
.auction-row strong {
  font-size: 18px;
}
.auction-row small {
  font-size: 14px;
}
.auction-row .timing {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  align-items: center;
}
.auction-row span:last-child,
.bid-heading strong {
  color: var(--pri);
  font-size: 22px;
}
.status-chip {
  display: inline-flex;
  justify-self: start;
  font: 650 14px/1.6 var(--font-body-zh);
  padding: 4px 12px;
  border-radius: 20px;
  background: var(--bg-dark);
  color: var(--txt-muted);
}
.auction-row[data-stage='active'] .status-chip,
.detail-title .status-chip {
  color: var(--pri);
  background: var(--tint);
}
.detail-title {
  margin: 18px 0;
}
.detail-grid {
  grid-template-columns: 1fr 1fr;
}
.auction-summary,
.bidder-card,
.management :deep(.workflow-admin),
.management :deep(.listing) {
  padding: var(--pad);
  background: var(--soft);
  border: 0;
  box-shadow: none;
  margin: 0;
  border-radius: 20px;
  min-width: 0;
}
.management :deep(.animal-search label) {
  flex: 1 1 180px;
}
.management :deep(.animal-search) {
  align-items: end;
}
.management :deep(.candidate-list button) {
  border-radius: 14px;
  color: var(--txt);
  background: var(--soft);
  border-color: var(--bd);
}
.management :deep(.candidate-list button[aria-pressed='true']) {
  color: var(--pri);
  border-color: var(--pri);
}
.management :deep(.listing .publish) {
  justify-self: end;
  min-width: min(100%, 220px);
}
.auction-row > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.management :deep(.listing form) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}
.management :deep(.listing form > :not(fieldset)),
.management :deep(.listing fieldset:first-of-type) {
  grid-column: 1/-1;
}
.management :deep(.listing fieldset) {
  background: var(--bg-dark);
  padding: 16px;
  border-radius: 16px;
  border: 0;
}
.management :deep(.listing legend) {
  color: var(--pri);
  padding: 8px;
  background: var(--bg-dark);
  border-radius: 10px;
}
.management :deep(.listing :is(input:not([type='checkbox'], [type='radio']), select, textarea)),
.management :deep(.workflow-admin input) {
  color: var(--txt);
  background: var(--bg-dark);
  border-radius: 10px;
  max-width: 100%;
}
.management :deep(.workflow-admin h3) {
  margin: 0 0 10px;
}
.auction-summary,
.bidder-card dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px 18px;
  align-content: start;
}
dt,
.bidder-card > p {
  color: var(--txt-muted);
}
dd {
  margin: 0;
  text-align: right;
  font-weight: 600;
}
.bidder-list {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr));
  align-items: start;
}
.bid-heading strong {
  font-variant-numeric: tabular-nums;
}
.bidder-card > p {
  margin: 0;
  font-size: 14px;
}
.contact-actions {
  gap: 8px;
}
.bid-history {
  margin-top: 16px;
  border-top: 1px solid var(--bd);
}
.bid-history li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.contact-note {
  border-left: 3px solid var(--pri);
  padding-inline-start: 14px;
}
.back-link {
  margin-top: 20px;
}
@media (max-width: 900px) {
  .detail-grid,
  .management :deep(.listing form) {
    grid-template-columns: minmax(0, 1fr);
  }
  .auction-list .auction-row {
    grid-template-columns: 1fr auto;
  }
  .auction-row .timing {
    grid-column: 1/-1;
    flex-wrap: wrap;
  }
  .auction-row span:last-child {
    display: none;
  }
}
@media (max-width: 650px) {
  .stage-grid {
    gap: 6px;
  }
  .stage-grid .stage {
    padding: 12px 8px;
    align-content: space-between;
    grid-template-columns: 1fr;
    font-size: 13px;
  }
  .stage svg {
    display: none;
  }
  .section-heading h2 {
    flex-basis: 100%;
  }
  .section-heading,
  .account-row {
    gap: 6px;
  }
  .account-row span {
    flex: 1;
    min-width: 0;
  }
  .list-tools {
    grid-template-columns: 1fr 42%;
    gap: 8px;
  }
  .auction-row strong {
    font-size: 16px;
  }
  .auction-row .timing {
    gap: 6px;
  }
  .auction-row small {
    font-size: 13px;
  }
  .section-heading .btn-app {
    padding-inline: 10px;
    font-size: 14px;
  }
  .management :deep(.listing .form-grid) {
    grid-template-columns: minmax(0, 1fr);
  }
  .management :deep(.listing) {
    padding: 12px;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .auction-row span:last-child {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .auction-row:hover span:last-child {
    transform: translateX(4px);
  }
}
</style>
