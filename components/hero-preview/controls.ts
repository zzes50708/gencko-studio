import type { MapHospital } from '~/utils/hospitalMap'
import { useEventListener } from '@vueuse/core'
import { last } from './exhibits'

export interface Runtime {
  active: boolean
  hospitals?: (MapHospital & { geocode_source?: string })[]
  fps: number
  quality: number
  mode: string
}
export interface Control {
  yaw: number
  pitch: number
  held: boolean
  damping: number
}

export function useTour(
  ready: Ref<boolean>,
  progress: Ref<number>,
  menu: Ref<HTMLDialogElement | undefined>,
  cue: () => void
) {
  const played = ref(0)
  const control = reactive({ yaw: 0, pitch: 0, held: false, damping: 9 })
  const travel = () => Math.max(1, document.documentElement.scrollHeight - innerHeight)
  const read = () => {
    progress.value = Math.max(0, Math.min(1, scrollY / travel()))
  }
  let settle: number | undefined
  let direction = 0
  let limit = 0
  let lastWheel = -Infinity
  let trackpad = false
  const cancel = () => window.clearTimeout(settle)
  function move(chapter: number) {
    window.scrollTo({ top: (travel() * chapter) / last, behavior: 'instant' })
    read()
  }
  function go(i: number) {
    cancel()
    direction = 0
    control.damping = 10
    move(Math.min(last, Math.max(0, i)))
  }
  useEventListener('keydown', (e: KeyboardEvent) => {
    if (
      menu.value?.open ||
      e.defaultPrevented ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.shiftKey ||
      (e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable]'))
    )
      return
    const current = Math.round(progress.value * last)
    const keys: Record<string, number> = {
      ArrowDown: current + 1,
      ArrowUp: current - 1,
      PageDown: current + 1,
      PageUp: current - 1,
      Home: 0,
      End: last
    }
    const target = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : keys[e.key]
    if (!Number.isInteger(target)) return
    e.preventDefault()
    if (!e.repeat) go(target)
  })
  useEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (
        !ready.value ||
        menu.value?.open ||
        e.ctrlKey ||
        !e.cancelable ||
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ||
        !e.deltaY
      )
        return
      e.preventDefault()
      cancel()
      const sign = Math.sign(e.deltaY)
      const now = performance.now()
      const here = played.value * last
      const delta = Math.abs(e.deltaY)
      const gap = now - lastWheel
      // 瀏覽器沒有可靠的滾輪種類欄位。以小數、連續小位移和事件間隔辨認同一段手勢。
      if (gap > 170 || sign !== direction) trackpad = false
      if (!e.deltaMode && (delta < 48 || !Number.isInteger(delta) || (gap < 26 && delta < 95)))
        trackpad = true
      control.damping = trackpad ? 14 : 8
      if (direction !== sign || gap > 270 || (!trackpad && Math.abs(here - limit) < 0.018)) {
        direction = sign
        limit = sign > 0 ? Math.floor(here + 0.035) + 1 : Math.ceil(here - 0.035) - 1
        limit = Math.max(0, Math.min(last, limit))
      }
      const pixels = delta * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1)
      const amount =
        pixels >= innerHeight * 0.95
          ? 1
          : trackpad
            ? Math.min(0.14, pixels / Math.max(610, innerHeight * 0.85))
            : Math.min(0.4, pixels / 280)
      const destination = progress.value * last
      const base = (destination - here) * sign < 0 ? here : destination
      lastWheel = now
      const to = sign > 0 ? Math.min(limit, base + amount) : Math.max(limit, base - amount)
      move(to)
      const stop = (limit - to) * sign < (trackpad ? 0.67 : 0.72) ? limit : Math.round(to)
      settle = window.setTimeout(
        () => {
          if (Math.abs(progress.value * last - to) < 0.01) move(stop)
        },
        trackpad ? 175 : 255
      )
    },
    { passive: false }
  )

  let drag: { id: number; x: number; y: number; yaw: number; pitch: number } | undefined
  let release: number | undefined
  let touch = false
  let vertical = false
  let origin = 0
  let swipe = 0
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || menu.value?.open) return
    cancel()
    touch = e.pointerType === 'touch'
    vertical = false
    swipe = 0
    origin = progress.value * last
    if (touch) control.damping = 12
    if (!ready.value || (e.target as Element).closest('a,button,dialog')) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: control.yaw, pitch: control.pitch }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function dragMove(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!control.held && !vertical && Math.hypot(dx, dy) < 6) return
    if (touch && !control.held && (vertical || Math.abs(dy) > Math.abs(dx))) {
      vertical = true
      swipe = Math.max(-1, Math.min(1, -dy / Math.max(270, innerHeight * 0.57)))
      move(Math.round(origin) + swipe)
      return
    }
    if (!control.held) {
      window.clearTimeout(release)
      control.held = true
      cue()
    }
    control.yaw = Math.max(-1.45, Math.min(1.45, drag.yaw - (dx * 4) / innerWidth))
    control.pitch = Math.max(-0.38, Math.min(0.38, drag.pitch + (dy * 1.6) / innerHeight))
  }
  function up(e?: PointerEvent) {
    if (!drag || (e && drag.id !== e.pointerId)) return
    drag = undefined
    if (vertical) {
      const offset = e?.type === 'pointerup' && Math.abs(swipe) >= 0.26 ? Math.sign(swipe) : 0
      go(Math.round(origin) + offset)
      control.damping = 12
      vertical = false
      return
    }
    control.held = false
    window.clearTimeout(release)
    release = window.setTimeout(() => {
      control.yaw = control.pitch = 0
    }, 1600)
  }
  useEventListener('blur', () => up())
  useEventListener('scroll', read, { passive: true })
  useEventListener('resize', read)
  watch(ready, (value) => {
    if (value) return
    cancel()
    window.clearTimeout(release)
    drag = undefined
    control.held = false
    control.yaw = control.pitch = 0
  })
  onMounted(read)
  onBeforeUnmount(() => {
    cancel()
    window.clearTimeout(release)
  })
  return { played, control, go, down, dragMove, up }
}
