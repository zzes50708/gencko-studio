import { onScopeDispose } from 'vue'
import { useMainStore } from '~/stores/useMainStore'

let latest = 0
export function useCopyFeedback() {
  const store = useMainStore()
  let revision = 0
  onScopeDispose(() => { revision++ })
  return () => {
    const owner = ++revision
    const ticket = ++latest
    store.clearToast()
    const current = () => owner === revision && ticket === latest
    return {
      current,
      success(announce = false) {
        if (current()) store.triggerToast(announce)
      }
    }
  }
}
