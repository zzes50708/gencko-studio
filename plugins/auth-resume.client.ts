import { showNotice } from '~/utils/brand-dialog'
import { useMainStore } from '~/stores/useMainStore'
import { readOAuthFailure } from '~/utils/line-login'

export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  const failure = readOAuthFailure(window.location.href)
  const store = useMainStore()
  let reading = false
  let disposed = false
  let timer: ReturnType<typeof setInterval>
  let waitingTicks = 0
  const resume = async () => {
    if (disposed || reading || document.hidden || !navigator.onLine) return
    reading = true
    try {
      const completed = await store.resumeLineLogin()
      if (completed && router.currentRoute.value.path === '/line-login-return')
        await router.replace(completed.returnTo)
      await store.checkAuthStatus()
    } finally {
      reading = false
    }
  }
  nuxtApp.hook('app:mounted', async () => {
    void resume()
    timer = setInterval(() => {
      if (
        store.hasPendingLineLogin() &&
        (!store.lineLoginNeedsTransfer || ++waitingTicks % 5 === 0)
      )
        void resume()
    }, 3000)
    window.addEventListener('pageshow', resume)
    window.addEventListener('focus', resume)
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    if (failure) {
      const url = new URL(failure.url)
      await router.replace(url.pathname + url.search + url.hash)
      showNotice(failure.message)
    }
  })
  nuxtApp.vueApp.onUnmount(() => {
    disposed = true
    clearInterval(timer)
    window.removeEventListener('pageshow', resume)
    window.removeEventListener('focus', resume)
    window.removeEventListener('online', resume)
    document.removeEventListener('visibilitychange', resume)
  })
})
