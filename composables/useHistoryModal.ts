import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

/** 同網址的彈窗歷史：返回先關閉，手動關閉消耗自己的歷史項目。 */
export function useHistoryModal(key: string, canOpen: () => boolean = () => true) {
  const route = useRoute()
  const path = route.path
  const isOpen = ref(false)
  const dialog = useNativeModal(() => isOpen.value)
  let ownsEntry = false
  let pendingPop: Promise<void> | null = null
  let reopenAfterPop = false
  let disposed = false
  const open = (fromHistory = false) => {
    if (!import.meta.client || disposed || route.path !== path || isOpen.value || !canOpen()) return
    if (!fromHistory && pendingPop) {
      reopenAfterPop = true
      return
    }
    if (!fromHistory)
      window.history.pushState({ ...window.history.state, genckoShopModal: key }, '')
    ownsEntry = true
    isOpen.value = true
  }
  const close = async ({ consumeHistory = true } = {}) => {
    reopenAfterPop = false
    isOpen.value = false
    if (consumeHistory && ownsEntry && window.history.state?.genckoShopModal === key) {
      ownsEntry = false
      pendingPop = new Promise<void>((resolve) =>
        window.addEventListener('popstate', () => resolve(), { once: true })
      )
      window.history.back()
      await pendingPop
      pendingPop = null
      if (reopenAfterPop) {
        reopenAfterPop = false
        open()
      }
      return
    }
    ownsEntry = false
  }
  const onPopState = (event: PopStateEvent) => {
    if (event.state?.genckoShopModal === key && route.path === path) open(true)
    else if (isOpen.value) close({ consumeHistory: false })
  }
  watch(
    () => route.path,
    () => {
      if (isOpen.value || reopenAfterPop) close({ consumeHistory: false })
    }
  )
  onMounted(() => window.addEventListener('popstate', onPopState))
  onBeforeUnmount(() => {
    disposed = true
    reopenAfterPop = false
    window.removeEventListener('popstate', onPopState)
  })
  return { isOpen, dialog, open, close }
}
