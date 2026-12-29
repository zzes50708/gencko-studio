import { onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter, type RouteLocationRaw } from 'vue-router'

const catalogPath = '/shop/all'

export function useCatalogReturn() {
  const router = useRouter()
  const catalogReturn = ref(catalogPath)

  const compareTarget = shallowRef<RouteLocationRaw>('/compare')
  const isCatalog = (path: unknown): path is `/shop/all${string}` =>
    typeof path === 'string' && /^\/shop\/all(?:[?#]|$)/.test(path)

  // 來源只隨這一筆詳情 → 比較的歷史紀錄傳遞，不寫入分享網址或全域儲存。
  const catalogEntry = () => {
    const { back, position, catalogViaProduct, catalogProduct, catalogPosition } =
      router.options.history.state
    if (isCatalog(back)) return { path: back, steps: 1 }
    if (
      router.currentRoute.value.path === '/compare' &&
      typeof back === 'string' &&
      back === catalogProduct &&
      back.startsWith('/product/') &&
      typeof position === 'number' &&
      position >= 2 &&
      catalogPosition === position - 2 &&
      isCatalog(catalogViaProduct)
    ) {
      return { path: catalogViaProduct, steps: 2 }
    }
    return null
  }
  const updateCatalogReturn = () => {
    catalogReturn.value = catalogEntry()?.path ?? catalogPath
    const { back, position } = router.options.history.state
    const route = router.currentRoute.value
    compareTarget.value =
      route.path.startsWith('/product/') && isCatalog(back) && typeof position === 'number'
        ? {
            path: '/compare',
            state: {
              catalogViaProduct: back,
              catalogProduct: route.fullPath,
              catalogPosition: position - 1
            }
          }
        : '/compare'
  }
  onMounted(updateCatalogReturn)
  watch(() => router.currentRoute.value.fullPath, updateCatalogReturn)

  const returnToCatalog = (event?: MouseEvent) => {
    if (
      event &&
      (event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey)
    )
      return

    const entry = catalogEntry()
    if (entry) {
      // Pop the original entry so Vue Router restores its saved scroll position.
      event?.preventDefault()
      router.go(-entry.steps)
    } else if (!event) {
      return router.push(catalogPath)
    }
  }

  return { catalogReturn, returnToCatalog, compareTarget }
}
