import { useMainStore } from '~/stores/useMainStore'

// 只查公開的展場欄位。無法核對時，搜尋標記和基本清單都略過價格。
export function useCatalogPriceVisibility() {
  const store = useMainStore()
  const client = useSupabaseClient()
  const { data } = useAsyncData(
    'catalog-exhibition',
    async (_, { signal }) => {
      const { data, error } = await client
        .from('site_settings')
        .select('exhibition_enabled,exhibition_start,exhibition_end')
        .limit(1)
        .abortSignal(signal)
        .maybeSingle()
      if (error) throw error
      return data || { exhibition_enabled: false }
    },
    { timeout: 3000 }
  )
  return computed(() => {
    if (store.siteSettings) return store.isExhibitionMode
    const settings = data.value
    if (!settings) return true
    const now = Date.now()
    return (
      settings.exhibition_enabled &&
      (!settings.exhibition_start || now >= Date.parse(settings.exhibition_start)) &&
      (!settings.exhibition_end || now <= Date.parse(settings.exhibition_end))
    )
  })
}
