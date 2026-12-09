import type { RouterConfig } from '@nuxt/schema'
import { useNuxtApp } from '#app'
import { useArticleListContext } from '~/composables/useArticleListContext'
import { pageRenderKey } from '~/utils/page-render-key'

// 全站 scrollBehavior（Lenis-aware）
// 背景：全站以 Lenis 接管捲動，原生 savedPosition 還原不可靠；且 <NuxtPage :page-key>
// 會整頁重掛載。因此換頁後要等 page:finish + rAF，Lenis 量得到新高度，再用
// lenis.scrollTo(immediate) 精準定位。
// 規則：
//  - 同頁只變 query（篩選/分頁）且無 hash → 不動捲動（保留使用者當前位置）
//  - 有 hash → 捲到對應元素
//  - 上一頁/前進（有 savedPosition）→ 還原原本捲動位置
//  - 其餘（一般換頁）→ 歸零
export default <RouterConfig>{
  scrollBehavior(to, from, savedPosition) {
    // 同一路徑、只變 query（例如 shop 篩選、分頁）：維持現狀，別跳動
    if (to.path === from.path && !to.hash) return false

    const nuxtApp = useNuxtApp()
    const articleListContext = useArticleListContext()

    let anchorId = to.hash.slice(1)
    try {
      anchorId = decodeURIComponent(anchorId)
    } catch {
      // Use the original ID when the fragment is not valid URL encoding.
    }
    const anchorClass =
      to.path === '/start-here' && ['guide-species', 'starter-checklist', 'starter-paths'].includes(anchorId)
        ? 'starter-step'
        : to.path === '/care' && ['env', 'temp', 'food', 'daily', 'habitat'].includes(anchorId)
          ? 'care-anchor'
          : to.path === '/about' && anchorId === 'studio-evidence'
            ? 'studio-evidence'
            : undefined
    const focusAnchor = Boolean(anchorClass)

    return new Promise((resolve) => {
      let done = false
      let observer: MutationObserver | null = null
      const waitForContent = () => {
        if (observer) return
        observer = new MutationObserver(() => requestAnimationFrame(run))
        observer.observe(document.getElementById('main-content') || document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-scroll-ready', 'inert']
        })
      }
      const run = () => {
        if (done) return
        // 導航被下一次換頁取代時，不讓舊回呼捲動新頁面。
        const current = nuxtApp.$router.currentRoute.value
        if (current.path !== to.path || (focusAnchor && current.fullPath !== to.fullPath)) {
          done = true
          observer?.disconnect()
          resolve(false)
          return
        }
        // page:finish 可能先於 Suspense 將新頁面插入 DOM；返回型錄必須等實際列表就緒。
        if (
          (to.path === '/shop' ||
            to.path === '/shop/all' ||
            to.path === '/articles' ||
            to.path === '/hospital' ||
            to.path === '/genes') &&
          !document.querySelector(`[data-scroll-page="${to.path}"][data-scroll-ready="true"]`)
        ) {
          waitForContent()
          return
        }
        const anchor = anchorId ? document.getElementById(anchorId) : null
        if (focusAnchor && (!anchor || anchor.closest('[inert]'))) {
          waitForContent()
          return
        }
        done = true
        observer?.disconnect()

        const lenis = import.meta.client ? (window as any).__lenis : null
        let top = 0

        if (to.hash) {
          if (anchor) {
            top = anchor.getBoundingClientRect().top + window.scrollY
            if (anchorClass && anchor.classList.contains(anchorClass)) {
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

        if (lenis) {
          lenis.resize()
          lenis.scrollTo(top, { immediate: true })
        } else if (import.meta.client) {
          window.scrollTo({ top, behavior: 'auto' })
        }

        // 已手動處理，回傳 false 讓 vue-router 不再自行捲動（避免與 Lenis 打架）
        resolve(false)
      }

      // 等頁面內容 render 完成，Lenis 才量得到新高度
      if (focusAnchor || pageRenderKey(to) === pageRenderKey(from)) {
        requestAnimationFrame(() => requestAnimationFrame(run))
        return
      }
      nuxtApp.hooks.hookOnce('page:finish', () => {
        requestAnimationFrame(() => requestAnimationFrame(run))
      })
      // 非同步頁面必須等完成，不能用固定時間提前對載入中的短頁面定位。
    })
  }
}
