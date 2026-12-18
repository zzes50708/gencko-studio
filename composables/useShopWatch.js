import { discoverAnimals } from '~/utils/shop-discovery'
import { useMainStore } from '~/stores/useMainStore'

export function useShopWatch() {
  const store = useMainStore()
  const saved = useState('shop-watch', () => null)
  const loaded = useState('shop-watch-ready', () => false)
  const error = useState('shop-watch-error', () => '')
  const key = 'gencko_watch_v1'
  onMounted(() => {
    if (loaded.value) return
    try {
      const data = JSON.parse(localStorage.getItem(key) || 'null')
      if (Array.isArray(data?.seen) && typeof data.rule?.keyword === 'string') saved.value = data
    } catch {
      error.value = '無法讀取這台裝置的到貨提醒。'
    }
    loaded.value = true
  })
  function save(value) {
    try {
      if (value) localStorage.setItem(key, JSON.stringify(value))
      else localStorage.removeItem(key)
      saved.value = value
      error.value = ''
    } catch {
      error.value = '瀏覽器無法儲存，提醒設定未變更。'
    }
  }
  const matches = computed(() =>
    saved.value && store.inventoryLoaded && !store.dataError
      ? discoverAnimals(store.inv, saved.value.rule, !store.siteSettings || store.isExhibitionMode)
      : []
  )
  const arrivals = computed(() => matches.value.filter((x) => !saved.value.seen.includes(x.ID)))
  return { saved, error, save, matches, arrivals }
}
