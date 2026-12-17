import type { RouterConfig } from '@nuxt/schema'
import { pageRenderKey } from '~/utils/page-render-key'

const scrollReadyLists = new Set(['/shop', '/shop/all', '/articles', '/hospital', '/genes'])
const focusAnchorClasses: Partial<Record<string, string>> = {
  '/start-here': 'starter-step',
  '/care': 'care-anchor'
}

// Restore scroll after the next page finishes rendering.
// 規則：
//  - 同頁只變 query（篩選/分頁）且無 hash → 不動捲動（保留使用者當前位置）
//  - 有 hash → 捲到對應元素
//  - 上一頁/前進（有 savedPosition）→ 還原原本捲動位置
//  - 其餘（一般換頁）→ 歸零
export default <RouterConfig>{
  async scrollBehavior(to, from, savedPosition) {
    // 同一路徑、只變 query（例如 shop 篩選、分頁）：維持現狀，別跳動
    if (to.path === from.path && !to.hash) return false

    // Nuxt's app entry imports the router options during startup.
    const [{ useNuxtApp }, { useArticleListContext }] = await Promise.all([
      import('#app'),
      import('~/composables/useArticleListContext')
    ])
    const nuxtApp = useNuxtApp()
    const articleListContext = await nuxtApp.runWithContext(useArticleListContext)
    if (nuxtApp.$router.currentRoute.value.fullPath !== to.fullPath) return false

    let anchorId = to.hash.slice(1)
    try {
      anchorId = decodeURIComponent(anchorId)
    } catch {
      // URL fragments can contain malformed escape sequences.
    }
    const focusClass = focusAnchorClasses[to.path]
    const waitForFocusAnchor = Boolean(anchorId && focusClass)

    return new Promise((resolve) => {
      let pageFinished = false
      let done = false
      let frame = 0
      let observer: MutationObserver | null = null
      let unhook: (() => void) | undefined
      let removeNavigationListener: (() => void) | undefined
      const finish = () => {
        if (done) return
        done = true
        cancelAnimationFrame(frame)
        observer?.disconnect()
        unhook?.()
        removeNavigationListener?.()
        resolve(false)
      }
      const run = () => {
        frame = 0
        if (done) return
        // 導航被下一次換頁取代時，不讓舊回呼捲動新頁面。
        if (nuxtApp.$router.currentRoute.value.fullPath !== to.fullPath) {
          finish()
          return
        }
        // page:finish 可能先於 Suspense 將新頁面插入 DOM；返回型錄必須等實際列表就緒。
        const anchor = anchorId ? document.getElementById(anchorId) : null
        if (
          (waitForFocusAnchor && !anchor && !pageFinished) ||
          (scrollReadyLists.has(to.path) &&
            !document.querySelector(`[data-scroll-page="${to.path}"][data-scroll-ready="true"]`))
        ) {
          if (!observer) {
            observer = new MutationObserver(schedule)
            observer.observe(document.getElementById('main-content') || document.body, {
              childList: true,
              subtree: true,
              attributes: true,
              attributeFilter: ['data-scroll-ready']
            })
          }
          return
        }
        let top = 0

        if (anchorId) {
          if (anchor) {
            top = anchor.getBoundingClientRect().top + window.scrollY
            if (focusClass && anchor.classList.contains(focusClass)) {
              const margin = Number.parseFloat(getComputedStyle(anchor).scrollMarginTop) || 0
              top = Math.max(0, top - margin)
              anchor.focus({ preventScroll: true })
            }
          }
        } else if (savedPosition) {
          top = savedPosition.top
        } else if (to.path === '/articles' && from.path.startsWith('/articles/')) {
          top = articleListContext.value.scrollY
        }

        window.scrollTo({ top, behavior: 'instant' })

        // Keep one owner for history restoration.
        finish()
      }
      const schedule = () => {
        if (!done && !frame) frame = requestAnimationFrame(run)
      }
      removeNavigationListener = nuxtApp.$router.afterEach((current, _previous, failure) => {
        if (!failure && current.fullPath !== to.fullPath) finish()
      })

      // 等頁面內容 render 完成，才能按新高度定位
      const afterRender = () => {
        if (done || frame) return
        frame = requestAnimationFrame(() => {
          frame = 0
          schedule()
        })
      }
      const samePage = pageRenderKey(to) === pageRenderKey(from)
      pageFinished = samePage
      if (!samePage) {
        unhook = nuxtApp.hooks.hookOnce('page:finish', () => {
          pageFinished = true
          afterRender()
        })
      }
      if (samePage || waitForFocusAnchor) afterRender()
      // 非同步頁面必須等完成，不能用固定時間提前對載入中的短頁面定位。
    })
  }
}
