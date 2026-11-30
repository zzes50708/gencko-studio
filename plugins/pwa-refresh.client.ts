export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.dev || !('serviceWorker' in navigator)) return
  let lastCheck = 0
  let checking = false
  const clearLegacyApiCache = async () => {
    if ('caches' in window) await caches.delete('supabase-api-cache').catch(() => {})
  }
  const check = async () => {
    if (checking || document.hidden || !navigator.onLine || Date.now() - lastCheck < 30000) return
    checking = true
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) return
      lastCheck = Date.now()
      await registration.update()
    } catch {
      // 暫時離線不影響現有操作，下次返回或恢復連線時再查。
    } finally {
      checking = false
    }
  }
  nuxtApp.hook('app:mounted', () => {
    void navigator.serviceWorker.ready
      .then(async () => {
        await clearLegacyApiCache()
        await check()
      })
      .catch(() => {})
    navigator.serviceWorker.addEventListener('controllerchange', clearLegacyApiCache)
    window.addEventListener('pageshow', check)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
  })
  nuxtApp.vueApp.onUnmount(() => {
    navigator.serviceWorker.removeEventListener('controllerchange', clearLegacyApiCache)
    window.removeEventListener('pageshow', check)
    window.removeEventListener('online', check)
    document.removeEventListener('visibilitychange', check)
  })
})
