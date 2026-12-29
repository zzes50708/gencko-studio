<script setup>
import { onBeforeRouteLeave } from 'vue-router'
import { brandDialog } from '~/utils/brand-dialog'
import { signalInvalidField } from '~/utils/field-feedback'
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useMainStore } from '~/stores/useMainStore'
import { shopCollections, shopCollectionCovers } from '~/data/shop-collections'
import { SHOP_COLLECTION_DRAFT_KEY, parseShopCollectionDraft } from '~/utils/shop-collection-draft'
import { getCleanUrl } from '~/utils/image'
import {
  belongsToShopCategory,
  canJoinShopCategory,
  featuredCategory,
  featuredCoverGroupId,
  getFeaturedCoverGroup,
  isSharedShopCategory,
  shopCategoryDefinitions
} from '~/utils/shop-categories'
import { getShopGeneCategories } from '~/utils/shop-catalog'
import { GENES_DB } from '~/utils/genes-db'
import { createRequestDeadline } from '~/utils/request-deadline'
useHead({
  title: '分類與封面管理｜Gencko',
  meta: [{ name: 'robots', content: 'noindex,nofollow' }]
})
const store = useMainStore()
const supabase = useSupabaseClient()
const published = await useShopCollections({ refreshOnMount: false })
const canEdit = ref(false)
const accessChecking = ref(true)
const saving = ref(false)
const loaded = ref(false)
const revision = ref(0)
const savedAt = ref('')
const conflict = ref(false)
const localDraftAvailable = ref(false)
const savedSnapshot = ref('')
const activeRequests = new Set()
const groups = ref(JSON.parse(JSON.stringify(shopCollections)))
const covers = ref({ ...shopCollectionCovers })
const species = ref('豹紋守宮')
const editingId = ref('all')
const editorTop = ref(null)
const gallery = ref(null)
function jumpTo(target) {
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'start', behavior: 'instant' })
}
const nameField = ref(null)
const editNameField = ref(null)
const nameError = ref('')
const newName = ref('')
const keyword = ref('')
const source = ref('all')
const editingMode = ref('cover')
const membershipFilter = ref('all')
const status = ref('')
const dirty = computed(
  () => JSON.stringify({ groups: groups.value, covers: covers.value }) !== savedSnapshot.value
)
const unsaved = computed(() => canEdit.value && savedSnapshot.value !== '' && dirty.value)
function warnBeforeUnload(event) {
  if (!unsaved.value && !saving.value) return
  event.preventDefault()
  event.returnValue = true
}
onBeforeRouteLeave(async () => {
  if (saving.value) {
    status.value = '正在儲存，請等候儲存結果再離開。'
    return false
  }
  if (!unsaved.value) return true
  return brandDialog.ask('分類或封面尚未儲存，離開後會失去這些修改。', '捨棄並離開')
})
async function confirmReplacement(action) {
  const sequence = accessSequence
  if (saving.value || !canEdit.value) return false
  if (unsaved.value && !(await brandDialog.ask('目前的修改尚未儲存，載入後會被取代。', action)))
    return false
  return sequence === accessSequence && canEdit.value && !saving.value
}
async function reloadPublished() {
  if (await confirmReplacement('捨棄並載入')) await loadPublished()
}
async function request(work) {
  const deadline = createRequestDeadline(15000)
  activeRequests.add(deadline)
  try {
    return await deadline.run(work)
  } finally {
    activeRequests.delete(deadline)
  }
}
onBeforeUnmount(() => {
  accessSequence++
  window.removeEventListener('beforeunload', warnBeforeUnload)
  document.removeEventListener('focusin', revealStudioFocus)
  for (const deadline of activeRequests) deadline.abort()
})
const geneOptions = computed(() => [
  ...new Set(
    Object.values(
      getShopGeneCategories(
        sharedCategory.value ? ['豹紋守宮', '肥尾守宮'] : species.value,
        GENES_DB
      )
    ).flat()
  )
])
const isMember = (item) => Boolean(selected.value && belongsToShopCategory(item, selected.value))
const groupCount = (group) => store.inv.filter((item) => belongsToShopCategory(item, group)).length
const selected = computed(() => groups.value.find((group) => group.id === editingId.value))
const editingFeatured = computed(() => editingId.value === featuredCategory.id)
const sharedCategory = computed(() => isSharedShopCategory(selected.value))
const speciesGroups = computed(() => shopCategoryDefinitions(species.value, groups.value))
const candidates = computed(() =>
  store.inv.filter(
    (item) =>
      (sharedCategory.value
        ? ['豹紋守宮', '肥尾守宮'].includes(item.Species)
        : item.Species === species.value) &&
      ['ForSale', 'Reserved', 'Auction', 'Sold', 'SelfKeep'].includes(item.Status) &&
      (editingMode.value === 'cover' || canJoinShopCategory(item)) &&
      (editingMode.value === 'membership' ||
        source.value === 'all' ||
        (source.value === 'breeders' ? item.Status === 'SelfKeep' : item.Status !== 'SelfKeep')) &&
      `${item.ID} ${item.Morph}`.toLowerCase().includes(keyword.value.toLowerCase())
  )
)
// 封面不代表分類歸屬；手動加入、基因規則及排除清單均沿用同一套判斷。
const categorizedIds = computed(
  () =>
    new Set(
      store.inv
        .filter((item) => groups.value.some((group) => belongsToShopCategory(item, group)))
        .map((item) => item.ID)
    )
)
const membershipCounts = computed(() => ({
  all: candidates.value.length,
  unclassified: candidates.value.filter(
    (item) => canJoinShopCategory(item) && !categorizedIds.value.has(item.ID)
  ).length,
  current: candidates.value.filter(isMember).length
}))
const items = computed(() =>
  candidates.value.filter((item) =>
    editingMode.value === 'cover'
      ? true
      : membershipFilter.value === 'unclassified'
        ? canJoinShopCategory(item) && !categorizedIds.value.has(item.ID)
        : membershipFilter.value === 'current'
          ? isMember(item)
          : true
  )
)
watch(selected, (group) => {
  if (!group) {
    editingMode.value = 'cover'
    if (membershipFilter.value === 'current') membershipFilter.value = 'all'
  }
})
const chosenCover = computed(() => {
  if (editingId.value === 'all') return covers.value[species.value]
  if (editingFeatured.value)
    return getFeaturedCoverGroup(groups.value, species.value)?.coverAnimalId
  return selected.value?.coverAnimalId
})
const coverItem = computed(() => store.inv.find((item) => item.ID === chosenCover.value))
function selectSpecies(name) {
  nameError.value = ''
  species.value = name
  editingId.value = 'all'
}
function addGroup() {
  const label = newName.value.trim()
  if (!label) {
    nameError.value = '請先輸入分類名稱。'
    signalInvalidField(nameField.value)
    return
  }
  if (speciesGroups.value.some((group) => group.label === label)) {
    nameError.value = '這個物種已有相同分類名稱。'
    signalInvalidField(nameField.value)
    return
  }
  if (groups.value.length >= 100) {
    nameError.value = '分類數量已達上限，請先整理現有分類。'
    return
  }
  const group = {
    id: `group-${crypto.randomUUID()}`,
    label,
    species: species.value,
    animalIds: [],
    matchMode: 'manual',
    geneKeys: [],
    excludedAnimalIds: [],
    coverAnimalId: ''
  }
  groups.value.push(group)
  editingId.value = group.id
  newName.value = ''
  nameError.value = ''
  status.value = '分類已建立，接著勾選個體與封面。'
}
function toggleMember(id) {
  if (!selected.value) return
  const group = selected.value
  const item = store.inv.find((item) => item.ID === id)
  if (!item || !canJoinShopCategory(item)) return
  if (belongsToShopCategory(item, group)) {
    group.animalIds = group.animalIds.filter((value) => value !== id)
    group.excludedAnimalIds = [...new Set([...(group.excludedAnimalIds || []), id])]
  } else {
    group.excludedAnimalIds = (group.excludedAnimalIds || []).filter((value) => value !== id)
    group.animalIds = [...new Set([...group.animalIds, id])]
  }
}
function chooseCover(item) {
  if (editingId.value === 'all') covers.value[species.value] = item.ID
  else if (editingFeatured.value) {
    const group = getFeaturedCoverGroup(groups.value, species.value)
    if (group) group.coverAnimalId = item.ID
    else
      groups.value.push({
        ...featuredCategory,
        id: featuredCoverGroupId(species.value),
        species: species.value,
        matchMode: 'manual',
        animalIds: [],
        excludedAnimalIds: [],
        geneKeys: [],
        coverAnimalId: item.ID
      })
  } else if (selected.value) selected.value.coverAnimalId = item.ID
}
function reorder(id, direction) {
  const list = speciesGroups.value
  const target = list[list.findIndex((group) => group.id === id) + direction]
  if (!target) return
  const a = groups.value.findIndex((group) => group.id === id),
    b = groups.value.indexOf(target)
  ;[groups.value[a], groups.value[b]] = [groups.value[b], groups.value[a]]
}
async function removeGroup() {
  const group = selected.value
  if (
    !group ||
    !(await brandDialog.ask('確定移除「' + group.label + '」？個體資料會保留。', '移除分類'))
  )
    return
  if (saving.value || !canEdit.value || selected.value !== group) return
  groups.value = groups.value.filter((group) => group.id !== editingId.value)
  editingId.value = 'all'
  status.value = '已移除此分類，個體資料維持原樣。'
}
async function save() {
  if (!canEdit.value || !loaded.value || saving.value || conflict.value) return
  const invalid = groups.value.find((group) => !group.label.trim())
  if (invalid) {
    species.value = invalid.species
    editingId.value = invalid.id
    status.value = '分類名稱不能留白，請填寫後再儲存。'
    await nextTick()
    signalInvalidField(editNameField.value)
    return
  }
  let draft
  try {
    draft = parseShopCollectionDraft({
      format: 'gencko-shop-collections',
      version: 1,
      groups: groups.value,
      covers: covers.value
    })
  } catch {
    status.value = '分類格式不正確，尚未送出。請確認分類名稱、個體與分類數量。'
    return
  }
  const sequence = accessSequence
  saving.value = true
  status.value = ''
  try {
    const { data, error } = await request((signal) =>
      supabase
        .rpc('save_shop_collections', {
          p_document: draft,
          p_expected_revision: revision.value
        })
        .abortSignal(signal)
    )
    if (sequence !== accessSequence) return
    if (error) throw error
    if (!data || data.revision !== revision.value + 1)
      throw Error('儲存結果尚未確認，請保留目前設定並重新載入網站版本。')
    revision.value = data.revision
    savedAt.value = data.updated_at
    groups.value = JSON.parse(JSON.stringify(draft.groups))
    covers.value = { ...draft.covers }
    savedSnapshot.value = JSON.stringify({ groups: groups.value, covers: covers.value })
    published.data.value = { document: draft, revision: data.revision, updatedAt: data.updated_at }
    status.value = '已儲存，網站分類與封面已更新。'
  } catch (error) {
    if (sequence !== accessSequence) return
    if (error.code === '40001') {
      conflict.value = true
      status.value =
        '網站已有其他分頁儲存的新版本，目前修改尚未送出。請先重新載入網站版本，再確認修改。'
    } else if (error.code === '42501' || error.code === 'PGRST301') {
      canEdit.value = false
      status.value = '登入或管理權限已失效，請重新登入管理員帳號。'
    } else if (error.code === '22023')
      status.value = '分類資料或封面照片無效，請檢查分類名稱與封面後重試。'
    else
      status.value =
        '尚未確認儲存結果，請稍後重試；目前修改仍保留，若網站已收到儲存，重試會提示重新載入版本。'
  } finally {
    if (sequence === accessSequence) saving.value = false
  }
}
async function loadPublished() {
  const sequence = ++accessSequence
  loaded.value = false
  await published.refresh()
  if (sequence !== accessSequence) return
  if (published.error.value) {
    status.value = '無法讀取網站現有分類，已暫停儲存以免覆蓋設定。請重新載入網站版本。'
    return
  }
  const document = published.document.value
  groups.value = JSON.parse(JSON.stringify(document.groups))
  covers.value = { ...document.covers }
  if (!groups.value.some((group) => group.id === editingId.value)) editingId.value = 'all'
  revision.value = published.data.value?.revision ?? 0
  savedAt.value = published.data.value?.updatedAt || ''
  conflict.value = false
  loaded.value = true
  savedSnapshot.value = JSON.stringify({ groups: groups.value, covers: covers.value })
  status.value = ''
}
let accessSequence = 0
async function checkAccess() {
  const sequence = ++accessSequence
  saving.value = false
  status.value = ''
  savedSnapshot.value = ''
  canEdit.value = false
  loaded.value = false
  accessChecking.value = true
  if (!store.currentUser) {
    accessChecking.value = false
    return
  }
  let data, error
  try {
    ;({ data, error } = await request((signal) =>
      supabase.rpc('shop_collection_access').abortSignal(signal)
    ))
  } catch {
    error = true
  }
  if (sequence !== accessSequence) return
  accessChecking.value = false
  canEdit.value = !error && data === true
  if (error) status.value = '無法確認管理權限，請稍後重試。'
  if (canEdit.value) {
    await loadPublished()
    void store.ensureInventoryLoaded()
  }
}
async function restoreLocalDraft() {
  if (!loaded.value || !(await confirmReplacement('載入本機草稿'))) return
  try {
    const raw = localStorage.getItem(SHOP_COLLECTION_DRAFT_KEY)
    if (raw) {
      const draft = parseShopCollectionDraft(raw)
      editingId.value = 'all'
      groups.value = draft.groups
      covers.value = draft.covers
      status.value = '已載入先前的本機草稿，尚未儲存到網站。'
    }
  } catch {
    status.value = '舊草稿無法讀取，網站設定維持原樣。'
  }
}
// 從分類頁移入頁尾時也保留底欄空間，不干預工作區原有的定位跳轉。
function revealStudioFocus({ target }) {
  if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
  if (target.matches("[tabindex='-1']")) return
  if (target.closest('.collection-studio') || target.matches('.site-footer a')) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}

onMounted(() => {
  document.addEventListener('focusin', revealStudioFocus)
  window.addEventListener('beforeunload', warnBeforeUnload)
  try {
    localDraftAvailable.value = Boolean(localStorage.getItem(SHOP_COLLECTION_DRAFT_KEY))
  } catch {}
  void checkAccess()
})
watch(
  () => store.currentUser?.id,
  () => {
    void checkAccess()
  }
)
</script>
<template>
  <div class="site-document-page collection-studio">
    <header ref="editorTop" tabindex="-1" class="admin-top studio-heading">
      <div>
        <p class="eyebrow">GENCKO　/　COLLECTION STUDIO</p>
        <h1>分類與封面</h1>
        <p>挑選 1:1 封面，個體分類可另外設定。</p>
      </div>
      <details class="help-note">
        <summary>分類與發布說明</summary>
        <p class="studio-note">
          管理員可在這裡直接設定分類與封面，儲存後同步到網站。照片可從販售個體、已售個體或自留種群挑選。
        </p>
      </details>
      <button
        v-if="canEdit"
        type="button"
        class="studio-save btn-app btn-app--primary"
        :disabled="saving || !loaded || conflict"
        @click="save"
      >
        {{ saving ? '正在儲存…' : '儲存並更新網站 ↗' }}
      </button>
    </header>
    <p v-if="status" role="status" class="studio-status">{{ status }}</p>
    <div v-if="accessChecking" role="status" class="studio-access">正在確認管理權限…</div>
    <div v-else-if="!canEdit" class="studio-access gate">
      <div>
        <h2>{{ store.currentUser ? '此帳號沒有分類管理權限' : '請登入管理員帳號' }}</h2>
        <p>使用原有的 Google 管理員帳號登入後，就能在這頁更新網站。</p>
        <button class="btn-app btn-app--primary" type="button" @click="store.loginWithGoogle">
          Google 管理員登入
        </button>
        <button
          class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
          v-if="store.currentUser"
          type="button"
          @click="store.logout"
        >
          登出目前帳號
        </button>
        <button
          class="btn-app btn-app--secondary"
          v-if="store.currentUser"
          type="button"
          @click="checkAccess"
        >
          重新確認權限
        </button>
        <NuxtLink no-prefetch to="/shop" class="btn-app btn-app--ghost">返回選購分類</NuxtLink>
      </div>
      <img src="/images/home-gecko.webp" alt="" />
    </div>
    <template v-if="canEdit">
      <div class="studio-version">
        <div class="revision">
          <strong v-if="loaded">版本 {{ revision }}</strong>
          <span>
            {{
              savedAt
                ? `最近儲存：${new Date(savedAt).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}`
                : '尚未儲存網站分類'
            }}
          </span>
          <span v-if="loaded && dirty">有尚未儲存的修改</span>
          <button
            class="jump-grid btn-app btn-app--secondary btn-app--sm"
            :disabled="!loaded || saving"
            type="button"
            @click="jumpTo(gallery)"
          >
            挑照片 ↓
          </button>
        </div>
        <button
          class="btn-app btn-app--secondary"
          type="button"
          :disabled="saving"
          @click="reloadPublished"
        >
          {{ loaded && dirty ? '捨棄修改並載入網站版本' : '重新載入網站版本' }}
        </button>
        <button
          class="btn-app btn-app--secondary"
          v-if="localDraftAvailable && loaded"
          type="button"
          :disabled="saving"
          @click="restoreLocalDraft"
        >
          載入先前本機草稿
        </button>
        <NuxtLink no-prefetch to="/shop" class="btn-app btn-app--ghost btn-app--sm">
          查看網站分類 ↗
        </NuxtLink>
      </div>
      <fieldset class="studio-editor" :disabled="saving || !loaded">
        <legend class="sr-only">編輯網站分類與封面</legend>
        <div class="studio-layout">
          <aside class="studio-sidebar">
            <div class="studio-species" role="group" aria-label="設定分類的物種">
              <button
                class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                v-for="name in ['豹紋守宮', '肥尾守宮']"
                :key="name"
                type="button"
                :aria-pressed="species === name"
                @click="selectSpecies(name)"
              >
                {{ name }}
              </button>
            </div>

            <label class="studio-mobile-select">
              編輯分類
              <select v-model="editingId">
                <option value="all">All Available</option>
                <option :value="featuredCategory.id">{{ featuredCategory.label }}</option>
                <option v-for="group in speciesGroups" :key="group.id" :value="group.id">
                  {{ group.label }}
                </option>
              </select>
            </label>
            <form class="studio-create" @submit.prevent="addGroup">
              <label for="collection-name">新增分類</label>
              <div>
                <input
                  id="collection-name"
                  ref="nameField"
                  :aria-invalid="!!nameError"
                  :aria-describedby="nameError ? 'collection-name-error' : undefined"
                  @input="nameError = ''"
                  v-model="newName"
                  maxlength="60"
                  placeholder="品系名稱"
                />
                <button class="btn-app btn-app--secondary btn-app--sm" type="submit">新增</button>
              </div>
              <p v-if="nameError" id="collection-name-error" role="alert">{{ nameError }}</p>
            </form>
            <nav aria-label="編輯分類">
              <button
                class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                type="button"
                :aria-current="editingId === 'all' ? 'page' : undefined"
                @click="editingId = 'all'"
              >
                全部個體封面
              </button>
              <button
                class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                type="button"
                :aria-current="editingFeatured ? 'page' : undefined"
                @click="editingId = featuredCategory.id"
              >
                {{ featuredCategory.label }}
              </button>
              <div
                v-for="(group, index) in speciesGroups"
                :key="group.id"
                class="studio-category-row"
              >
                <button
                  class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                  type="button"
                  :aria-current="editingId === group.id ? 'page' : undefined"
                  @click="editingId = group.id"
                >
                  {{ group.label }}
                  <small>{{ groupCount(group) }}</small>
                </button>
                <button
                  class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                  type="button"
                  :disabled="index === 0"
                  :aria-label="`上移 ${group.label}`"
                  @click="reorder(group.id, -1)"
                >
                  ↑
                </button>
                <button
                  class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                  type="button"
                  :disabled="index === speciesGroups.length - 1"
                  :aria-label="`下移 ${group.label}`"
                  @click="reorder(group.id, 1)"
                >
                  ↓
                </button>
              </div>
            </nav>
            <div v-if="selected" class="studio-selected">
              <div class="studio-order-mobile">
                <button
                  class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                  type="button"
                  @click="reorder(selected.id, -1)"
                >
                  往前排列
                </button>
                <button
                  class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                  type="button"
                  @click="reorder(selected.id, 1)"
                >
                  往後排列
                </button>
              </div>
              <label>
                分類名稱
                <input ref="editNameField" v-model="selected.label" maxlength="60" />
              </label>
              <label>
                分類方式
                <select v-model="selected.matchMode">
                  <option value="manual">手動勾選個體</option>
                  <option value="genes">符合任一基因標籤</option>
                </select>
              </label>
              <div v-if="selected.matchMode === 'genes'" class="studio-gene-choices">
                <label v-for="gene in geneOptions" :key="gene">
                  <input
                    v-model="selected.geneKeys"
                    class="ui-check"
                    type="checkbox"
                    :value="gene"
                  />
                  {{ gene }}
                </label>
              </div>
              <button
                type="button"
                class="studio-remove btn-app btn-app--ghost btn-app--sm"
                @click="removeGroup"
              >
                移除此分類
              </button>
            </div>
          </aside>
          <section
            ref="gallery"
            tabindex="-1"
            class="studio-inventory"
            aria-label="挑選分類個體與封面"
          >
            <header>
              <div class="selection">
                <div class="studio-cover">
                  <p>目前封面</p>
                  <div v-if="chosenCover" class="studio-cover-image">
                    <ArticleImage
                      :src="coverItem?.ImageURL ? getCleanUrl(coverItem.ImageURL, 400) : undefined"
                      :alt="coverItem?.Morph || '尚未選擇封面'"
                      empty-text="暫無照片"
                    />
                  </div>
                  <small>{{ chosenCover || '尚未選擇' }}</small>
                </div>
                <div>
                  <h2>
                    {{
                      editingFeatured ? featuredCategory.label : selected?.label || '全部個體封面'
                    }}
                  </h2>
                  <p v-if="sharedCategory">
                    豹紋守宮與肥尾守宮共用分類，兩種物種可在這裡一起設定。
                  </p>
                  <p>
                    {{
                      editingFeatured
                        ? '選一張個體照片作為封面。名單依後台的特選設定更新。'
                        : selected
                          ? '可直接挑選任何照片當封面。勾選「加入此分類」只影響個體清單，與封面分開設定。'
                          : '點選喜歡的照片，作為這個物種「全部個體」的封面。'
                    }}
                  </p>
                </div>
              </div>
              <div class="studio-tools">
                <input
                  v-model="keyword"
                  type="search"
                  aria-label="搜尋可分類個體"
                  placeholder="搜尋品系或個體 ID"
                />
                <div class="studio-editing-modes" role="group" aria-label="編輯模式">
                  <button
                    class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                    type="button"
                    :aria-pressed="editingMode === 'cover'"
                    @click="editingMode = 'cover'"
                  >
                    設定封面
                  </button>
                  <button
                    class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                    type="button"
                    :disabled="!selected"
                    :aria-pressed="editingMode === 'membership'"
                    @click="editingMode = 'membership'"
                  >
                    加入此分類
                  </button>
                </div>
                <label v-if="editingMode === 'cover'" class="studio-source">
                  照片來源
                  <select v-model="source">
                    <option value="all">全部個體（含種群）</option>
                    <option value="breeders">自留種群</option>
                    <option value="sales">販售與已售個體</option>
                  </select>
                </label>
                <div
                  v-if="editingMode === 'membership'"
                  class="studio-membership-filters"
                  role="group"
                  aria-label="分類歸屬篩選"
                >
                  <button
                    class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                    type="button"
                    :aria-pressed="membershipFilter === 'all'"
                    @click="membershipFilter = 'all'"
                  >
                    全部 {{ membershipCounts.all }}
                  </button>
                  <button
                    class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                    type="button"
                    :aria-pressed="membershipFilter === 'unclassified'"
                    @click="membershipFilter = 'unclassified'"
                  >
                    尚未分類 {{ membershipCounts.unclassified }}
                  </button>
                  <button
                    class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                    type="button"
                    :disabled="!selected"
                    :aria-pressed="membershipFilter === 'current'"
                    @click="membershipFilter = 'current'"
                  >
                    目前分類 {{ membershipCounts.current }}
                  </button>
                </div>
              </div>
              <p class="studio-filter-note" aria-live="polite">
                {{
                  editingMode === 'cover'
                    ? '封面可從全部個體挑選，包含種群與已售出個體；不會加入販售分類。'
                    : membershipFilter === 'unclassified'
                      ? '未歸入此物種任何分類的個體；僅設為封面不算已分類。'
                      : membershipFilter === 'current'
                        ? `目前屬於 ${selected?.label || ''} 的個體。`
                        : '僅顯示待售個體，可設定販售頁分類歸屬。'
                }}
                <strong>顯示 {{ items.length }} 隻。</strong>
              </p>
            </header>
            <p v-if="store.loading && !items.length" role="status">正在載入個體照片…</p>
            <p v-else-if="!items.length">目前沒有符合條件的個體。</p>
            <div class="studio-photo-grid">
              <article
                v-for="item in items"
                :key="item.ID"
                class="studio-photo-card"
                :class="{
                  'is-cover': editingMode === 'cover' && chosenCover === item.ID,
                  'is-included':
                    editingMode === 'membership' &&
                    selected &&
                    canJoinShopCategory(item) &&
                    isMember(item)
                }"
              >
                <div class="studio-photo">
                  <ArticleImage
                    :src="item.ImageURL ? getCleanUrl(item.ImageURL, 400) : undefined"
                    :alt="`${item.Morph}（${item.ID}）`"
                  />
                </div>
                <strong>{{ item.Morph }}</strong>
                <small>{{ item.ID }}</small>
                <small v-if="sharedCategory">{{ item.Species }}</small>
                <small v-if="item.Status === 'SelfKeep'" class="studio-breeder-mark">
                  自留種群・僅限封面
                </small>
                <small v-else-if="item.Status === 'Sold'" class="studio-breeder-mark">
                  已售出・僅限封面
                </small>
                <label
                  v-if="editingMode === 'membership' && selected && canJoinShopCategory(item)"
                  class="studio-membership"
                  :class="{ 'is-member': isMember(item) }"
                >
                  <input
                    class="ui-check"
                    type="checkbox"
                    :checked="isMember(item)"
                    @change="toggleMember(item.ID)"
                  />
                  加入此分類
                </label>
                <button
                  class="btn-app btn-app--ghost btn-app--sm btn-app--toggle"
                  v-if="editingMode === 'cover'"
                  type="button"
                  :disabled="!item.ImageURL"
                  :aria-label="`將 ${item.ID} 設為封面`"
                  :aria-pressed="chosenCover === item.ID"
                  @click="chooseCover(item)"
                >
                  {{ chosenCover === item.ID ? '✓ 已選封面' : '設為封面' }}
                </button>
              </article>
            </div>
            <div class="review">
              <span>{{ dirty ? '修改尚未發布' : '版本 ' + revision }}</span>
              <button type="button" class="btn-app btn-app--secondary" @click="jumpTo(editorTop)">
                返回分類與儲存區 ↑
              </button>
            </div>
          </section>
        </div>
      </fieldset>
    </template>
  </div>
</template>
<style scoped>
.collection-studio {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: clamp(18px, 2vw, 38px);
  padding-block: var(--site-page-top-space) 36px;
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
  --gap: var(--site-grid-gap);
}

.collection-studio :focus-visible:not([tabindex='-1']),
:global(#main-content:has(.collection-studio) ~ .site-footer a:focus-visible) {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + env(safe-area-inset-top, 0px) + 12px);
  scroll-margin-bottom: calc(var(--page-dock-bottom, 0px) + 12px);
}
@media (max-width: 767px) {
  .collection-studio :focus-visible:not([tabindex='-1']),
  :global(#main-content:has(.collection-studio) ~ .site-footer a:focus-visible) {
    scroll-margin-top: 12px;
  }
}

.studio-heading,
.studio-version,
.revision,
.review {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--site-stack-gap);
}
.studio-heading {
  min-height: var(--site-page-heading-height);
  margin-bottom: var(--site-stack-gap);
}
.studio-heading > div {
  margin-right: auto;
}
.studio-heading h1 {
  font-size: var(--site-page-title-size);
  line-height: var(--site-page-title-line);
}
.studio-heading p,
.studio-heading h1 {
  margin: 0;
}
.studio-heading:focus-visible,
.studio-inventory:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 3px;
}
.studio-heading,
.studio-inventory {
  scroll-margin-top: 86px;
}
.review {
  justify-content: space-between;
  padding-block: var(--site-section-space);
  color: var(--pri);
  font-weight: 650;
}
.jump-grid {
  display: none;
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

.help-note {
  font-size: 14px;
  color: var(--txt-muted);
}
.help-note summary {
  cursor: pointer;
  width: fit-content;
  padding: 10px 0;
  min-height: 44px;
  font-weight: 650;
  color: var(--pri);
}
.studio-version {
  gap: 6px 10px;
  font-size: 14px;
  padding-block: 6px;
  border-block: 1px solid var(--bd);
  margin-bottom: var(--site-section-space);
}
.studio-version strong,
.studio-status,
.revision span + span,
.studio-cover p,
.studio-remove {
  color: var(--pri);
}
.revision {
  margin-right: auto;
}
.studio-status {
  padding: 12px;
  background: var(--tint);
  border-radius: 14px;
}
.studio-editor {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.studio-layout {
  display: grid;
  grid-template-columns: clamp(290px, 22vw, 370px) minmax(0, 1fr);
  gap: var(--gap);
  align-items: start;
}
.studio-sidebar {
  min-width: 0;
  display: grid;
  gap: var(--site-stack-gap);
  padding: var(--site-card-pad);
  background: var(--soft);
  border-radius: 20px;
}
.studio-sidebar nav,
.studio-selected,
.studio-create label,
.studio-mobile-select,
.studio-selected > label {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.studio-sidebar :is(input, select) {
  font-size: 16px;
}
.studio-sidebar .btn-app,
.studio-tools .btn-app,
.studio-photo-card .btn-app {
  min-height: 44px;
  max-width: 100%;
  white-space: normal;
  line-height: 1.4;
  padding-inline: 10px;
}
.studio-create label,
.studio-mobile-select,
.studio-selected > label {
  font-weight: 650;
  font-size: 15px;
}
.studio-create > div,
.studio-species,
.studio-editing-modes,
.studio-order-mobile {
  display: flex;
  gap: 8px;
}
.studio-create > div {
  margin-top: 6px;
}
.studio-create button {
  flex: none;
}
.studio-species button,
.studio-editing-modes button,
.studio-order-mobile button {
  flex: 1;
}
.studio-category-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 44px 44px;
  gap: 4px;
}
.studio-sidebar nav .btn-app {
  border: none;
  box-shadow: none;
  background: transparent;
  justify-content: start;
  text-align: left;
  border-radius: 12px;
}
.studio-sidebar nav .studio-category-row button:not(:first-child) {
  justify-content: center;
  background: var(--bg-dark);
}
.studio-sidebar nav [aria-current='page'] {
  color: var(--pri);
  background: var(--tint);
}
.studio-category-row small {
  margin-left: auto;
  font-size: 13px;
}
.studio-selected {
  padding-top: 16px;
  border-top: 1px solid var(--bd);
}
.studio-gene-choices {
  display: grid;
  gap: 6px;
  max-height: 260px;
  overflow: auto;
  overscroll-behavior: contain;
}
.studio-gene-choices label,
.studio-membership {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}
.studio-gene-choices label {
  min-height: 44px;
}
.studio-order-mobile,
.studio-mobile-select {
  display: none;
}
</style>
<style scoped>
.studio-inventory {
  min-width: 0;
}
.selection {
  display: flex;
  align-items: center;
  gap: var(--gap);
  background: var(--soft);
  border-radius: 20px;
  padding: var(--site-section-pad);
  border-inline-start: 4px solid var(--pri);
}
.selection h2 {
  margin: 0 0 6px;
  font: 700 clamp(21px, 1.9vw, 34px)/1.4 var(--font-heading-zh);
}
.selection p,
.studio-filter-note {
  margin: 0;
  color: var(--txt-muted);
  font-size: 15px;
}
.selection .studio-cover {
  display: grid;
  grid-template-columns: 76px auto;
  align-items: center;
  gap: 4px 16px;
  flex: none;
  padding-right: var(--gap);
  border-right: 1px solid var(--bd);
}
.selection .studio-cover:not(:has(.studio-cover-image)) {
  grid-template-columns: auto;
  gap: 2px;
}
.studio-cover-image {
  grid-area: 1/1/3/2;
}
.studio-cover-image,
.studio-photo {
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 14px;
  background: var(--bg-dark);
}
.studio-cover-image :deep(img),
.studio-photo :deep(img),
.studio-cover-image :deep(.article-image-fallback),
.studio-photo :deep(.article-image-fallback) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.studio-cover-image :deep(.article-image-fallback),
.studio-photo :deep(.article-image-fallback) {
  display: grid;
  place-content: center;
  font-size: 13px;
}
.studio-cover p {
  align-self: end;
  color: var(--pri);
  font-weight: 650;
}
.studio-cover small {
  align-self: start;
}
.studio-editing-modes {
  flex: none;
}
.studio-editing-modes .btn-app {
  white-space: nowrap;
}
.studio-inventory .studio-cover small {
  overflow-wrap: anywhere;
  max-width: 12ch;
}
.studio-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: var(--site-section-space) 0 var(--site-page-meta-gap);
}
.studio-tools input[type='search'] {
  flex: 1 1 215px;
}
.studio-source,
.studio-membership-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.studio-source select {
  width: auto;
  flex: 1;
}
.studio-filter-note {
  margin-bottom: var(--site-stack-gap);
  font-size: 14px;
}
.studio-filter-note strong {
  color: var(--pri);
  white-space: nowrap;
}
.studio-sidebar nav {
  max-height: min(50vh, 460px);
  overflow: auto;
  padding: 4px;
}
.studio-sidebar nav [aria-current='page'] {
  font-weight: 750;
  box-shadow: inset 3px 0 var(--pri);
}
.studio-photo-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
}
.studio-photo-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--soft);
  border-radius: 18px;
  padding: 7px;
  gap: 4px;
  position: relative;
}
.studio-photo-card:is(.is-included, .is-cover) {
  outline: 2px solid var(--pri);
  outline-offset: -2px;
  background: var(--tint);
}
.studio-photo-card strong,
.studio-photo-card small {
  padding-inline: 6px;
  line-height: 1.5;
}
.studio-photo-card strong {
  font-size: 16px;
  margin-top: 6px;
}
.studio-photo-card small {
  font-size: 13px;
}
.studio-photo-card .studio-breeder-mark {
  margin-bottom: 8px;
}
.studio-photo-card .btn-app,
.studio-membership {
  margin-top: auto;
  width: 100%;
}
.studio-membership {
  justify-content: center;
  min-height: 52px;
  padding: 6px;
  background: var(--bg-dark);
  border-radius: 12px;
  font-size: 15px;
}
.studio-membership input,
.studio-gene-choices input {
  width: 20px;
  height: 20px;
  flex: none;
  accent-color: var(--pri);
}
.studio-membership.is-member {
  color: var(--pri);
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .studio-photo :deep(img) {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .studio-photo-card:hover .studio-photo :deep(img) {
    transform: scale(1.055);
  }
}
</style>
<style scoped>
@media (max-width: 1220px) {
  .studio-photo-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 1050px) {
  .studio-photo-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .selection .studio-cover {
    grid-template-columns: 78px;
    gap: 2px;
  }
  .studio-cover-image {
    grid-area: auto;
  }
}
@media (max-width: 900px) {
  .studio-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .studio-version .jump-grid {
    display: flex;
    flex: none;
    margin-left: auto;
    min-height: 44px;
    padding-inline: 6px;
  }
  .studio-sidebar nav {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    max-height: 235px;
    overflow: auto;
  }
  .studio-photo-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 735px) {
  .studio-photo-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .studio-version {
    gap: 8px;
  }
  .studio-version .btn-app {
    font-size: 14px;
    padding-inline: 10px;
    white-space: normal;
    min-height: 44px;
  }
}
@media (max-width: 639px) {
  .studio-sidebar nav {
    display: none;
  }
  .studio-mobile-select,
  .studio-create {
    display: grid;
    align-items: center;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 8px;
  }
  .studio-create > div {
    margin: 0;
    min-width: 0;
  }
  .studio-create p {
    grid-column: 1/-1;
    margin: 0;
  }

  .studio-order-mobile {
    display: flex;
  }
  .studio-sidebar {
    padding: 8px;
    gap: 6px;
  }
  .studio-photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .studio-photo-card strong {
    font-size: 15px;
  }
  .studio-photo-card .btn-app {
    font-size: 14px;
  }
  .studio-heading {
    margin-bottom: 6px;
    justify-content: space-between;
    gap: 0 6px;
  }
  .studio-heading > div {
    flex-basis: 100%;
    margin-bottom: 4px;
  }
  .studio-heading .studio-save {
    padding-inline: 10px;
  }
  .studio-version {
    gap: 4px;
    justify-content: space-between;
  }
  .revision {
    width: 100%;
  }
  .studio-version .btn-app {
    flex: 1 1 auto;
    padding-inline: 6px;
  }
  .studio-layout {
    gap: 8px;
  }

  .studio-tools {
    gap: 6px;
    margin-top: 8px;
  }
  .studio-source select {
    min-width: 0;
  }
  .review {
    justify-content: center;
  }
  .studio-inventory,
  .studio-heading {
    scroll-margin-top: 8px;
  }

  .selection {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }
  .selection > div:last-child {
    display: grid;
    gap: 3px;
  }
  .selection .studio-cover p,
  .selection .studio-cover small {
    align-self: center;
  }
  .studio-inventory .studio-cover small {
    max-width: none;
  }
  .selection h2 {
    margin: 0;
  }
  .selection .studio-cover {
    grid-template-columns: 50px auto minmax(0, 1fr);
    border: 0;
    gap: 8px;
    padding: 0;
  }
  .selection .studio-cover:not(:has(.studio-cover-image)) {
    grid-template-columns: auto 1fr;
    gap: 8px;
  }
  .studio-cover-image {
    grid-area: 1/1;
    border-radius: 9px;
  }

  .studio-tools > * {
    width: 100%;
    min-width: 0;
  }
  .studio-membership-filters .btn-app {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    padding-inline: 4px;
  }

  .selection p,
  .studio-filter-note,
  .studio-cover small {
    font-size: 13px;
  }

  .selection h2 {
    font-size: 18px;
  }
}
</style>
