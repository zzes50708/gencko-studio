<script setup>
import { useMainStore } from '~/stores/useMainStore'
import { discoverAnimals, ruleLabel } from '~/utils/shop-discovery'
import { getCleanUrl } from '~/utils/image'
import { isFeaturedAnimal } from '~/utils/featured-animal'
const store = useMainStore()
const route = useRoute()
const hidden = useCatalogPriceVisibility()
const { saved, error, save, arrivals, matches } = useShopWatch()
const rule = reactive({
  species: '',
  sex: '',
  keyword: '',
  budget: '',
  beginner: route.query.beginner === '1'
})
const limit = ref(6)
const found = computed(() => discoverAnimals(store.inv, rule, hidden.value))
const invalid = computed(
  () => rule.budget !== '' && (!Number.isSafeInteger(Number(rule.budget)) || rule.budget <= 0)
)
watch(hidden, (value) => {
  if (value) rule.budget = ''
})
watch(
  rule,
  () => {
    limit.value = 6
  },
  { flush: 'sync' }
)

const firstField = ref(null)
const reminder = ref(null)
function resetFinder() {
  Object.assign(rule, { species: '', sex: '', keyword: '', budget: '', beginner: false })
  limit.value = 6
  editFinder()
}
function editFinder() {
  firstField.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0, behavior: 'instant' })
}
function goToReminder() {
  reminder.value?.focus({ preventScroll: true })
  reminder.value?.scrollIntoView({ block: 'center', behavior: 'instant' })
}

// 只保留這筆歷史的篩選條件與檢視位置，不保存庫存及售價。
onBeforeRouteLeave((_to, from) => {
  const entry = window.history.state
  if (entry?.current !== from.fullPath) return
  window.history.replaceState(
    {
      ...entry,
      finderSelection: {
        path: from.fullPath,
        rule: { ...rule },
        limit: limit.value,
        top: window.scrollY
      }
    },
    ''
  )
})
onMounted(async () => {
  const previous = window.history.state?.finderSelection
  if (previous?.path !== route.fullPath || !previous.rule) return
  const { species, sex, keyword, budget, beginner } = previous.rule
  Object.assign(rule, { species, sex, keyword, budget, beginner })
  if (hidden.value) rule.budget = ''
  if (Number.isSafeInteger(previous.limit) && previous.limit >= 6) limit.value = previous.limit
  await nextTick()
  if (Number.isFinite(previous.top) && window.history.state?.current === previous.path) {
    window.scrollTo({ top: previous.top, behavior: 'instant' })
  }
})
function follow() {
  if (!store.inventoryLoaded || store.dataError || invalid.value) return
  save({ rule: { ...rule }, seen: found.value.map((item) => item.ID) })
}
useHead({ title: '幫我挑選守宮與到貨提醒', meta: [{ name: 'robots', content: 'noindex,follow' }] })
</script>
<template>
  <div class="site-document-page finder">
    <header>
      <h1>幫我挑選守宮</h1>
      <NuxtLink class="btn-app btn-app--text btn-app--sm" to="/shop/all">全部個體 ↗</NuxtLink>
    </header>
    <div class="intro">
      <p>即時篩選在售個體，工作室精選優先。</p>
      <NuxtLink class="btn-app btn-app--text btn-app--sm" to="/start-here#guide-species">
        比較兩種守宮 ↗
      </NuxtLink>
    </div>
    <section class="finder-criteria" aria-label="挑選條件">
      <div class="criteria" :class="{ exhibition: hidden }">
        <label>
          物種
          <select ref="firstField" v-model="rule.species">
            <option value="">兩種守宮</option>
            <option>豹紋守宮</option>
            <option>肥尾守宮</option>
          </select>
        </label>
        <label>
          已確認性別
          <select v-model="rule.sex">
            <option value="">不限，含未確認</option>
            <option>公</option>
            <option>母</option>
          </select>
        </label>
        <label>
          品系或基因
          <input v-model.trim="rule.keyword" type="search" maxlength="40" placeholder="例如黑夜" />
        </label>
        <label v-if="!hidden">
          預算上限（NT$）
          <input
            v-model.number="rule.budget"
            type="number"
            :aria-invalid="invalid"
            :aria-describedby="invalid ? 'budget-warning' : undefined"
            inputmode="numeric"
            min="1"
            placeholder="不限"
          />
        </label>
      </div>
      <div class="filter-actions">
        <label class="beginner">
          <input v-model="rule.beginner" type="checkbox" />
          第一次飼養，只看工作室標記的新手推薦
        </label>
        <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="resetFinder">
          重新挑選
        </button>
      </div>
      <p id="budget-warning" v-if="invalid" role="alert">預算請填大於零的整數。</p>
      <p v-else-if="rule.budget">設定預算後，未公開價格的個體不列入結果。</p>
    </section>
    <p v-if="store.dataError" role="alert">
      無法更新庫存。
      <button class="btn-app btn-app--secondary" @click="store.ensureInventoryLoaded()">
        重試
      </button>
    </p>
    <p v-else-if="!store.inventoryLoaded" role="status">正在確認庫存…</p>
    <template v-else-if="!invalid">
      <div class="results-heading">
        <h2 aria-live="polite">
          符合條件的個體
          <span>{{ found.length }}</span>
        </h2>
        <button type="button" class="btn-app btn-app--secondary btn-app--sm" @click="goToReminder">
          到貨提醒 ↓
        </button>
      </div>
      <p v-if="!found.length">目前沒有符合的在售個體，可放寬條件或設定到貨提醒。</p>
      <div v-if="found.length" class="picks">
        <NuxtLink
          v-for="item in found.slice(0, limit)"
          :key="item.ID"
          no-prefetch
          :to="'/product/' + item.ID"
          class="ui-card"
        >
          <div class="photo">
            <ArticleImage
              empty-text="照片尚未提供"
              :src="getCleanUrl(item.ImageURL, 540)"
              :alt="item.Morph"
              loading="lazy"
            />
            <span v-if="item.IsHot" class="pick-label">工作室精選</span>
          </div>
          <small>{{ item.Species }} · {{ item.ID }}</small>
          <strong>{{ item.Morph || '品系未登錄' }}</strong>
          <span class="pick-price">
            {{
              !hidden && !isFeaturedAnimal(item) && item.ListingPrice > 0
                ? 'NT$ ' + Number(item.ListingPrice).toLocaleString('zh-TW')
                : '私訊詢價'
            }}
            <span aria-hidden="true">↗</span>
          </span>
        </NuxtLink>
      </div>
      <button
        v-if="found.length > limit"
        class="btn-app btn-app--secondary more"
        @click="limit += 12"
      >
        顯示更多
      </button>
    </template>
    <div v-if="found.length > 6 && !invalid && !store.dataError" class="edit-link">
      <button class="btn-app btn-app--text" type="button" @click="editFinder">
        ↑ 修改挑選條件
      </button>
    </div>
    <aside ref="reminder" tabindex="-1" aria-labelledby="watch-heading">
      <div class="watch-copy">
        <h2 id="watch-heading">到貨提醒</h2>
        <p>這台裝置可追蹤一組條件。下次造訪首頁或商城時，若有新增的符合個體，就會在站內提醒。</p>
        <template v-if="saved">
          <p>追蹤中　{{ ruleLabel(saved.rule) }}</p>
          <p v-if="hidden && saved.rule.budget">暫無公開價格，已暫停預算比對。</p>
          <NuxtLink
            v-for="item in arrivals"
            :key="item.ID"
            class="btn-app btn-app--text"
            :to="'/product/' + item.ID"
          >
            新到貨 · {{ item.Morph }} {{ item.ID }} ↗
          </NuxtLink>
        </template>
      </div>
      <div class="watch-actions">
        <template v-if="saved">
          <button
            v-if="arrivals.length"
            class="btn-app btn-app--secondary"
            @click="save({ rule: saved.rule, seen: matches.map((x) => x.ID) })"
          >
            全部標為已讀
          </button>
          <button class="btn-app btn-app--text" @click="save(null)">取消追蹤</button>
        </template>
        <button
          class="btn-app btn-app--secondary"
          :disabled="invalid || !store.inventoryLoaded || !!store.dataError"
          @click="follow"
        >
          {{ saved ? '以目前條件取代提醒' : '追蹤目前條件' }}
        </button>
        <p v-if="error" role="alert">{{ error }}</p>
      </div>
    </aside>
  </div>
</template>
<style scoped>
.finder {
  color: var(--txt);
  padding-top: var(--site-page-top-space);
  --wash: color-mix(in srgb, var(--pri) 5%, var(--bg-dark));
}
header,
.intro,
.filter-actions,
.results-heading,
aside,
.watch-actions,
.pick-price {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
header {
  min-height: var(--site-page-heading-height);
}
.finder p,
.finder h2 {
  margin: 0;
}
.intro {
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 0 12px;
  margin-bottom: 8px;
}
.intro p,
.watch-copy p {
  line-height: 1.55;
}
.finder .btn-app {
  min-height: 44px;
  flex-shrink: 0;
}
.finder-criteria,
aside {
  border: 1px solid var(--bd);
  border-radius: 18px;
  padding: 16px 18px;
  background: var(--wash);
}
.finder-criteria {
  padding-bottom: 8px;
}
.criteria,
.picks {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.criteria.exhibition {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.criteria label {
  display: grid;
  min-width: 0;
  gap: 6px;
  font-weight: 650;
}
.criteria :is(select, input) {
  font-size: 16px;
  font-weight: 400;
  min-height: 46px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  color: inherit;
  background-color: var(--card-bg-solid);
  border: 1px solid var(--bd);
  border-radius: 12px;
  padding: 8px 12px;
}
.filter-actions {
  margin-top: 8px;
}
.beginner {
  display: flex;
  gap: 9px;
  align-items: center;
  min-height: 44px;
  line-height: 1.45;
  cursor: pointer;
}
.beginner input {
  width: 20px;
  height: 20px;
  accent-color: var(--pri);
  flex: none;
  margin: 0;
}
.finder [role='alert'] {
  color: var(--pri);
  font-weight: 650;
}
.results-heading {
  margin: 12px 0;
}
.finder h2 {
  font: 700 clamp(1.25rem, 1.6vw, 1.65rem)/1.3 var(--font-heading-zh);
}
.results-heading h2 span,
.pick-price {
  color: var(--pri);
  font-variant-numeric: tabular-nums;
}
.picks {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 20px 16px;
}
.picks a {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 5px;
  text-decoration: none;
  color: inherit;
  overflow-wrap: anywhere;
}
.photo {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 16px;
  background: var(--wash);
}
.photo :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.photo :deep(.article-image-fallback) {
  min-height: 0;
  width: 100%;
  overflow-wrap: anywhere;
}
.pick-label {
  position: absolute;
  top: 9px;
  left: 9px;
  background: var(--card-bg-solid);
  color: var(--pri);
  border-radius: 12px;
  font-weight: 700;
  font-size: 14px;
  padding: 4px 9px;
}
.picks small {
  margin-top: 4px;
  color: var(--txt-muted);
  font-size: 14px;
  line-height: 1.45;
}
.picks strong {
  font-size: 18px;
  line-height: 1.4;
}
.pick-price {
  margin-top: auto;
  font-weight: 750;
  font-size: 18px;
}
.edit-link {
  text-align: center;
  margin-top: 8px;
}
.more {
  display: flex;
  margin: 18px auto 0;
}
aside {
  margin-top: 22px;
  overflow-wrap: anywhere;
  background: var(--card-bg-solid);
}
.watch-copy {
  min-width: 0;
  display: grid;
  gap: 6px;
  justify-items: start;
}
.watch-copy :deep(a) {
  max-width: 100%;
  white-space: normal;
  text-align: left;
}
.watch-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
}
@media (max-width: 1199px) {
  .picks {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .criteria,
  .criteria.exhibition {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .criteria.exhibition label:last-child {
    grid-column: 1/-1;
  }
  aside {
    align-items: stretch;
    flex-direction: column;
  }
  .watch-actions {
    justify-content: flex-start;
  }
}
@media (max-width: 600px) {
  .intro {
    margin-bottom: 4px;
  }
  .finder-criteria {
    padding: 10px 8px 6px;
  }
  .criteria {
    gap: 10px 8px;
  }
  .criteria label {
    gap: 4px;
  }
  .criteria :is(select, input) {
    padding-inline: 6px;
  }
  .filter-actions,
  .results-heading,
  header {
    gap: 6px;
  }
  .filter-actions {
    margin-top: 6px;
  }
  .beginner {
    gap: 6px;
  }
  .results-heading {
    margin: 8px 0;
  }
  .picks {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 10px;
  }
  aside {
    padding: 14px;
  }
}
@media (max-width: 359px) {
  .finder-criteria {
    padding-inline: 0;
    background: none;
    border: 0;
    border-block: 1px solid var(--bd);
    border-radius: 0;
  }
  .criteria select {
    padding-inline: 2px;
  }
  .finder .btn-app--sm {
    padding-inline: 7px;
  }
}
</style>
