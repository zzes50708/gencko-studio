<script setup>
useHead({ title: '我的飼養紀錄', meta: [{ name: 'robots', content: 'noindex,nofollow' }] })
const storageKey = 'gencko_care_journal_v1'
const entries = ref([])
const status = ref('')
const ready = ref(false)
const filter = ref('')
const today = () => new Date().toLocaleDateString('sv-SE')
const blank = () => ({ animal: '', date: today(), weight: '', kind: '餵食', note: '' })
const form = ref(blank())
const pending = ref('')
const names = computed(() => [...new Set(entries.value.map((entry) => entry.animal))])
const visible = computed(() =>
  entries.value.filter((entry) => !filter.value || entry.animal === filter.value)
)
onMounted(() => {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || '[]')
    if (!Array.isArray(data) || data.some((item) => !item?.id || !item.animal || !item.date))
      throw new Error()
    entries.value = data
    ready.value = true
  } catch {
    status.value = '無法讀取本機紀錄，已暫停寫入以保護原資料。'
  }
})
function persist(next) {
  try {
    if ((localStorage.getItem(storageKey) || '[]') !== JSON.stringify(entries.value)) {
      status.value = '其他分頁已更新紀錄，請重新整理再試。'
      return false
    }
    localStorage.setItem(storageKey, JSON.stringify(next))
    entries.value = next
    if (!names.value.includes(filter.value)) filter.value = ''
    pending.value = ''
    return true
  } catch {
    status.value = '無法儲存，請檢查瀏覽器空間或儲存權限。'
    return false
  }
}
function submit() {
  const row = { ...form.value }
  if (!row.animal || !row.date || (!row.note && row.weight === '')) {
    status.value = '請填寫個體、日期，並至少記錄體重或一項觀察。'
    return
  }
  row.id ||= crypto.randomUUID()
  if (
    persist(
      [row, ...entries.value.filter((x) => x.id !== row.id)].sort((a, b) =>
        b.date.localeCompare(a.date)
      )
    )
  ) {
    form.value = { ...blank(), animal: row.animal }
    filter.value = row.animal
    status.value = '已儲存在這台裝置。'
  }
}
const animalField = ref(null)
function editEntry(row) {
  form.value = { ...row }
  pending.value = ''
  status.value = '請在上方表單編輯。'
  animalField.value?.focus()
}
function remove(id) {
  if (persist(entries.value.filter((x) => x.id !== id))) {
    if (form.value.id === id) form.value = blank()
    status.value = '已刪除這筆紀錄。'
  }
}
function backup() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(entries.value, null, 2)], { type: 'application/json' })
  )
  link.download = 'Gencko-飼養紀錄-' + today() + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
</script>
<template>
  <div class="site-document-page journal">
    <NuxtLink to="/profile" class="btn-app btn-app--text">← 我的專區</NuxtLink>
    <h1>飼養紀錄</h1>
    <p>只保存在這個瀏覽器，同一裝置的使用者都能查看。清除網站資料前請先匯出。</p>
    <form @submit.prevent="submit">
      <label>
        個體名稱或編號
        <input
          ref="animalField"
          v-model.trim="form.animal"
          list="animal-names"
          maxlength="60"
          required
        />
      </label>
      <datalist id="animal-names">
        <option v-for="name in names" :key="name" :value="name" />
      </datalist>
      <label>
        日期
        <input v-model="form.date" type="date" :max="today()" required />
      </label>
      <label>
        項目
        <select v-model="form.kind">
          <option v-for="kind in ['餵食', '體重', '脫皮', '健康觀察', '就醫']" :key="kind">
            {{ kind }}
          </option>
        </select>
      </label>
      <label>
        體重（公克）
        <input v-model.number="form.weight" type="number" step="0.01" min="0.01" />
      </label>
      <label class="wide">
        觀察與備註
        <textarea
          v-model.trim="form.note"
          maxlength="1200"
          rows="3"
          placeholder="餵食種類、食量、脫皮或健康變化"
        />
      </label>
      <button class="btn-app btn-app--primary" :disabled="!ready">
        {{ form.id ? '更新紀錄' : '新增紀錄' }}
      </button>
      <button
        v-if="form.id"
        type="button"
        class="btn-app btn-app--secondary"
        @click="form = blank()"
      >
        取消編輯
      </button>
    </form>
    <p role="status">{{ status }}</p>
    <div class="tools">
      <select v-model="filter" aria-label="依個體篩選">
        <option value="">全部個體</option>
        <option v-for="name in names" :key="name">{{ name }}</option>
      </select>
      <button class="btn-app btn-app--secondary" :disabled="!entries.length" @click="backup">
        匯出全部紀錄
      </button>
    </div>
    <p v-if="ready && !entries.length">還沒有紀錄。先填寫上方表單，記下今天的觀察。</p>
    <article v-for="row in visible" :key="row.id">
      <small>{{ row.date }}　{{ row.kind }}</small>
      <h2>{{ row.animal }}　{{ row.weight ? row.weight + ' g' : '' }}</h2>
      <p>{{ row.note }}</p>
      <button class="btn-app btn-app--text" @click="editEntry(row)">編輯</button>
      <button v-if="pending !== row.id" class="btn-app btn-app--text" @click="pending = row.id">
        刪除
      </button>
      <template v-else>
        <button class="btn-app btn-app--secondary" @click="remove(row.id)">確認刪除這筆紀錄</button>
        <button class="btn-app btn-app--text" @click="pending = ''">取消</button>
      </template>
    </article>
  </div>
</template>
<style scoped>
.journal {
  max-width: 880px;
  margin: auto;
  padding: 24px 5% 130px;
  color: var(--txt);
  overflow-wrap: anywhere;
}
form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 16px;
  margin: 24px 0;
}
label {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.wide {
  grid-column: 1/-1;
}
input,
select,
textarea {
  font: inherit;
  font-size: 16px;
  color: inherit;
  background: var(--card-bg-solid);
  min-height: 44px;
  border-radius: 12px;
  border: 1px solid var(--bd);
  padding: 10px;
  min-width: 0;
  max-width: 100%;
}
.tools {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  justify-content: space-between;
}
article {
  padding: 18px 0;
  border-bottom: 1px solid var(--bd);
}
article p {
  white-space: pre-wrap;
}
</style>
