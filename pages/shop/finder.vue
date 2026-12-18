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
watch(rule, () => {
  limit.value = 6
})
function follow() {
  if (!store.inventoryLoaded || store.dataError || invalid.value) return
  save({ rule: { ...rule }, seen: found.value.map((item) => item.ID) })
}
useHead({ title: '幫我挑選守宮與到貨提醒', meta: [{ name: 'robots', content: 'noindex,follow' }] })
</script>
<template>
  <div class="site-document-page finder">
    <NuxtLink class="btn-app btn-app--text" to="/shop/all">← 全部個體</NuxtLink>
    <h1>幫我挑選守宮</h1>
    <p>
      只列出目前在售的個體，優先顯示工作室精選。還不確定適合哪一種？
      <NuxtLink class="btn-app btn-app--text" to="/start-here#guide-species">
        比較兩種守宮 ↗
      </NuxtLink>
    </p>
    <div class="criteria">
      <label>
        物種
        <select v-model="rule.species">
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
          inputmode="numeric"
          min="1"
          placeholder="不限"
        />
      </label>
    </div>
    <label class="beginner">
      <input v-model="rule.beginner" type="checkbox" />
      第一次飼養，只看工作室標記的新手推薦
    </label>
    <p v-if="invalid" role="alert">預算請填大於零的整數。</p>
    <p v-else-if="rule.budget">設定預算後，未公開價格的個體不列入結果。</p>
    <aside>
      <h2>到貨提醒</h2>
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
    </aside>
    <p v-if="store.dataError" role="alert">
      無法更新庫存。
      <button class="btn-app btn-app--secondary" @click="store.ensureInventoryLoaded()">
        重試
      </button>
    </p>
    <p v-else-if="!store.inventoryLoaded" role="status">正在確認庫存…</p>
    <template v-else-if="!invalid">
      <h2 aria-live="polite">符合條件的個體 · {{ found.length }}</h2>
      <p v-if="!found.length">目前沒有符合的在售個體，可放寬條件或設定到貨提醒。</p>
      <div class="picks">
        <NuxtLink
          v-for="item in found.slice(0, limit)"
          :key="item.ID"
          no-prefetch
          :to="'/product/' + item.ID"
          class="ui-card"
        >
          <ArticleImage :src="getCleanUrl(item.ImageURL, 540)" :alt="item.Morph" loading="lazy" />
          <small>{{ item.Species }} · {{ item.ID }}</small>
          <strong>{{ item.Morph }}</strong>
          <span>
            {{
              !hidden && !isFeaturedAnimal(item) && item.ListingPrice > 0
                ? 'NT$ ' + Number(item.ListingPrice).toLocaleString('zh-TW')
                : '私訊詢價'
            }}
          </span>
        </NuxtLink>
      </div>
      <button v-if="found.length > limit" class="btn-app btn-app--secondary" @click="limit += 12">
        顯示更多
      </button>
    </template>
  </div>
</template>
<style scoped>
.finder {
  max-width: 1200px;
  margin: auto;
  padding: clamp(16px, 4vw, 56px) 5% 120px;
  color: var(--txt);
}
.finder h1,
.finder h2 {
  font-family: var(--font-heading-zh);
  margin: 1em 0 0.5em;
}
.criteria,
.picks {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
}
.criteria label,
.picks a {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.criteria :is(select, input),
aside {
  color: inherit;
  background: var(--card-bg-solid);
  border: 1px solid var(--bd);
  border-radius: 14px;
  padding: 12px;
  min-width: 0;
  font-size: 16px;
}
.beginner {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
}
aside {
  padding: 16px 20px;
}
aside h2 {
  margin-top: 0;
  font-size: 1.25rem;
}
.picks {
  grid-template-columns: repeat(auto-fill, minmax(min(44%, 210px), 1fr));
}
.picks a {
  color: inherit;
  text-decoration: none;
  align-content: start;
  overflow-wrap: anywhere;
}
.picks :deep(img) {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 14px;
}
</style>
