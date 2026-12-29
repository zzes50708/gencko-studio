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
  status.value = '請在表單編輯這筆紀錄。'
  animalField.value?.focus()
}
function remove(id) {
  if (persist(entries.value.filter((x) => x.id !== id))) {
    if (form.value.id === id) form.value = blank()
    status.value = '已刪除這筆紀錄。'
    nextTick(() => filterField.value?.focus())
  } else {
    nextTick(() => feedback.value?.focus())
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
// 使用本頁的焦點邊距，避免固定導覽遮住鍵盤操作。
function revealControl(event) {
  const target = event.target
  if (target instanceof HTMLElement && target.matches(':focus-visible')) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}
const filterField = ref(null)
const cancelButtons = ref([])
const feedback = ref(null)
async function askRemoval(id) {
  pending.value = id
  await nextTick()
  cancelButtons.value[0]?.focus()
}
function cancelRemoval(event) {
  const editButton = event.currentTarget.parentElement?.firstElementChild
  pending.value = ''
  editButton?.focus()
}
function cancelEdit() {
  form.value = blank()
  status.value = ''
  animalField.value?.focus()
}
</script>
<template>
  <div class="site-document-page journal" @focusin="revealControl">
    <header class="journal-head">
      <NuxtLink to="/profile" class="btn-app btn-app--text">← 我的專區</NuxtLink>
      <h1>飼養紀錄</h1>
    </header>
    <p class="privacy">只保存在這個瀏覽器，同一裝置的使用者都能查看。清除網站資料前請先匯出。</p>
    <div class="journal-layout">
      <section class="entry-panel" aria-labelledby="entry-title">
        <h2 id="entry-title">{{ form.id ? '編輯紀錄' : '新增紀錄' }}</h2>
        <form @submit.prevent="submit" aria-labelledby="entry-title">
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
              rows="2"
              placeholder="餵食種類、食量、脫皮或健康變化"
            />
          </label>
          <div class="form-actions wide">
            <button class="btn-app btn-app--primary" :disabled="!ready">
              {{ form.id ? '更新紀錄' : '新增紀錄' }}
            </button>
            <button
              v-if="form.id"
              type="button"
              class="btn-app btn-app--secondary"
              @click="cancelEdit"
            >
              取消編輯
            </button>
          </div>
        </form>
        <p ref="feedback" tabindex="-1" role="status">{{ status }}</p>
      </section>
      <section class="history-panel" aria-labelledby="history-title">
        <h2 id="history-title">
          歷史紀錄
          <span v-if="ready">{{ visible.length }} 筆</span>
        </h2>
        <div class="tools">
          <select ref="filterField" v-model="filter" aria-label="依個體篩選">
            <option value="">全部個體</option>
            <option v-for="name in names" :key="name">{{ name }}</option>
          </select>
          <button class="btn-app btn-app--secondary" :disabled="!entries.length" @click="backup">
            匯出全部紀錄
          </button>
        </div>
        <p v-if="ready && !entries.length" class="empty">
          還沒有紀錄。先填寫表單，記下今天的觀察。
        </p>
        <article v-for="row in visible" :key="row.id">
          <div class="entry-meta">
            <time :datetime="row.date">{{ row.date }}</time>
            <span>{{ row.kind }}</span>
            <strong v-if="row.weight">{{ row.weight }} g</strong>
          </div>
          <h3>{{ row.animal }}</h3>
          <p v-if="row.note">{{ row.note }}</p>
          <div class="row-actions">
            <button class="btn-app btn-app--text" @click="editEntry(row)">編輯</button>
            <button
              v-if="pending !== row.id"
              class="btn-app btn-app--text"
              @click="askRemoval(row.id)"
            >
              刪除
            </button>
            <template v-else>
              <button class="btn-app btn-app--secondary" @click="remove(row.id)">
                確認刪除這筆紀錄
              </button>
              <button ref="cancelButtons" class="btn-app btn-app--text" @click="cancelRemoval">
                取消
              </button>
            </template>
          </div>
        </article>
      </section>
    </div>
  </div>
</template>
<style scoped>
.journal {
  --paper: color-mix(in srgb, var(--txt) 4%, var(--bg-dark));
  --accent-paper: color-mix(in srgb, var(--pri) 8%, var(--bg-dark));
  padding-block: var(--site-page-top-space, 10px) 24px;
  color: var(--txt);
  overflow-wrap: anywhere;
}
.journal-head,
.entry-meta,
.row-actions,
.form-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.journal-head {
  justify-content: space-between;
  flex-direction: row-reverse;
}
.privacy {
  margin: 4px 0 14px;
  color: var(--txt-muted);
  line-height: 1.55;
}
.journal-layout {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);
  gap: clamp(18px, 2vw, 36px);
  align-items: start;
}
.entry-panel {
  padding: clamp(16px, 1.5vw, 24px);
  border-radius: 20px;
  background: linear-gradient(145deg, var(--accent-paper), var(--paper));
}
.journal h2,
.journal h3 {
  margin: 0;
  font-family: var(--font-heading-zh);
  line-height: 1.35;
}
.journal h2 {
  font-size: clamp(20px, 1.4vw, 26px);
  margin-bottom: 12px;
}
.history-panel h2 span {
  margin-left: 6px;
  color: var(--pri);
  font: 650 15px/1.5 var(--font-body-zh);
}
form,
.tools {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
label {
  display: grid;
  gap: 4px;
  font-size: 15px;
  font-weight: 600;
  min-width: 0;
}
.wide {
  grid-column: 1/-1;
}
input,
select,
textarea {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  font: 400 16px/1.4 var(--font-body-zh);
  color: inherit;
  background: var(--card-bg-solid);
  border-radius: 12px;
  border: 1px solid var(--bd);
  padding: 8px 10px;
}
textarea {
  resize: vertical;
}
.form-actions > * {
  flex: 1;
}
.journal :is(input, select, textarea, button, a, [role='status']) {
  scroll-margin-block: calc(var(--site-nav-height, 64px) + 12px) 16px;
}
[role='status'] {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
[role='status']:not(:empty) {
  margin-top: 10px;
}
.tools {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.empty {
  margin: 12px 0 0;
  padding: 18px;
  background: var(--paper);
  border-radius: 14px;
}
article {
  min-width: 0;
  padding: 14px 0 6px;
  border-bottom: 1px solid var(--bd);
}
.entry-meta {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  color: var(--txt-muted);
}
.entry-meta span {
  border-radius: 8px;
  background: var(--accent-paper);
  color: var(--pri);
  padding: 2px 8px;
  font-weight: 650;
}
.entry-meta strong {
  margin-left: auto;
  color: var(--txt);
  font-size: 18px;
}
.journal h3 {
  font-size: 20px;
  margin-top: 4px;
}
article p {
  white-space: pre-wrap;
  margin: 4px 0;
  line-height: 1.6;
}
.row-actions {
  justify-content: flex-end;
}
@media (max-width: 979px) {
  .journal-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
}
@media (max-width: 767px) {
  .journal {
    padding-block: 4px 18px;
  }
  .journal :is(input, select, textarea, button, a, [role='status']) {
    scroll-margin-block: 12px calc(var(--mobile-nav-height, 64px) + 12px);
  }
  .privacy {
    font-size: 14px;
    margin: 2px 0 10px;
  }
  .entry-panel {
    padding: 12px;
    border-radius: 16px;
  }
  .journal h2 {
    margin-bottom: 8px;
  }
  form {
    gap: 9px 8px;
  }
  label {
    font-size: 14px;
    gap: 3px;
  }
  .form-actions {
    gap: 6px;
  }
}
@media (max-width: 389px) {
  form label:nth-of-type(-n + 2) {
    grid-column: 1/-1;
  }
  .entry-meta {
    gap: 6px;
  }
}
</style>
