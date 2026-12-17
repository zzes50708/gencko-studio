import { onBeforeUnmount, ref, watch } from 'vue'

// Opt in only on audited service pages. CSS also excludes live canvases and maps.
const glassPage = /^\/(?:shop\/all|(?:product|genes)\/[^/]+|auction(?:\/[^/]+)?|faq|calculator|profile|compare|qs|certificates|breeders|articles(?:\/[^/]+)?|buying-guide|start-here|health)\/?$/

let openCount = 0
let savedOverflow = ''

/** 原生 dialog 負責焦點限制與還原；此處同步開關及背景捲動。 */
export function useNativeModal(isOpen: () => boolean) {
  const route = useRoute()
  const dialog = ref<HTMLDialogElement | null>(null)
  let activeDialog: HTMLDialogElement | null = null
  let trigger: HTMLElement | null = null

  const release = () => {
    if (!activeDialog) return
    const current = activeDialog
    activeDialog = null
    current.close()
    openCount -= 1
    if (openCount === 0) document.body.style.overflow = savedOverflow
  }

  watch([isOpen, dialog], ([open, target]) => {
    if (!import.meta.client) return
    if (!open) {
      release()
      if (trigger?.isConnected && document.activeElement === document.body) {
        trigger.focus({ preventScroll: true })
      }
      trigger = null
      return
    }
    if (target === activeDialog) return
    release()
    if (!target?.isConnected) return
    trigger ??= document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (target.classList.contains('ui-modal')) {
      target.toggleAttribute('data-glass', glassPage.test(route.path) && openCount === 0)
      target.style.removeProperty('--panel-origin')
      if (trigger && trigger !== document.body && target.classList.contains('ui-panel')) {
        const rect = trigger.getBoundingClientRect()
        if (rect.width && rect.height) {
          const x = rect.left + rect.width / 2
          const y = rect.top + rect.height / 2
          target.style.setProperty(
            '--panel-origin',
            `calc(50% + ${x - innerWidth / 2}px) calc(50% + ${y - innerHeight / 2}px)`
          )
        }
      }
    }
    if (!target.open) target.showModal()
    activeDialog = target
    if (openCount === 0) savedOverflow = document.body.style.overflow
    openCount += 1
    document.body.style.overflow = 'hidden'
  }, { immediate: true, flush: 'post' })

  onBeforeUnmount(release)
  return dialog
}
