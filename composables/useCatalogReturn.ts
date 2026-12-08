import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

const catalogPath = '/shop/all'

export function useCatalogReturn() {
  const router = useRouter()
  const catalogReturn = ref(catalogPath)

  // A direct visit has no catalog history entry. A refresh keeps the entry's back location.
  const getPreviousCatalog = () => {
    const back = router.options.history.state.back
    return typeof back === 'string' && /^\/shop\/all(?:[?#]|$)/.test(back) ? back : null
  }
  const updateCatalogReturn = () => {
    catalogReturn.value = getPreviousCatalog() ?? catalogPath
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

    if (getPreviousCatalog()) {
      // Pop the original entry so Vue Router restores its saved scroll position.
      event?.preventDefault()
      router.back()
    } else if (!event) {
      return router.push(catalogPath)
    }
  }

  return { catalogReturn, returnToCatalog }
}
