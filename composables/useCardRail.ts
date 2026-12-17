import { ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useVerticalSpring } from './useVerticalSpring'

export function useCardRail() {
  const rail = ref<HTMLElement>()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const spring = useVerticalSpring(x => {
    if (rail.value) rail.value.scrollLeft = x
  })
  let gesture: { id: number; x: number; y: number; left: number; time: number; last: number; speed: number } | undefined
  let dragged = false

  function pointerdown(e: PointerEvent) {
    const el = rail.value
    if (!e.isPrimary || e.button !== 0 || !el) return
    spring.stop()
    dragged = false
    if (el.scrollWidth <= el.clientWidth) return
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, time: e.timeStamp, last: e.clientX, speed: 0 }
  }

  function pointermove(e: PointerEvent) {
    const g = gesture
    const el = rail.value
    if (!el || !g || e.pointerId !== g.id) return
    const dx = g.x - e.clientX
    if (!dragged) {
      if (Math.hypot(dx, e.clientY - g.y) < 5) return
      if (Math.abs(dx) < Math.abs(e.clientY - g.y)) {
        gesture = undefined
        return
      }
      el.setPointerCapture(g.id)
      dragged = true
    }
    const speed = (g.last - e.clientX) / Math.max(1, e.timeStamp - g.time)
    g.speed = Math.max(-3, Math.min(3, speed * .7 + g.speed * .3))
    g.last = e.clientX
    g.time = e.timeStamp
    el.scrollLeft = g.left + dx
  }

  function release(e: PointerEvent) {
    const el = rail.value
    const g = gesture
    if (!el || !g || e.pointerId !== g.id) return
    gesture = undefined
    if (!dragged || !el.firstElementChild) return
    const velocity = reduced.value || e.type !== 'pointerup' || e.timeStamp - g.time > 80 ? 0 : g.speed
    const first = el.firstElementChild as HTMLElement
    const second = first.nextElementSibling as HTMLElement | null
    const step = second ? second.offsetLeft - first.offsetLeft : el.clientWidth
    const end = el.scrollWidth - el.clientWidth
    const projected = el.scrollLeft + velocity * 145
    const snap = Math.max(0, Math.min(end, Math.round(projected / step) * step))
    const target = Math.abs(end - projected) < Math.abs(snap - projected) ? end : snap
    spring.track(el.scrollLeft)
    if (reduced.value) spring.track(target)
    else spring.settle(target, velocity)
  }

  function suppressDragClick(e: MouseEvent) {
    if (dragged && e.detail) {
      e.preventDefault()
      e.stopPropagation()
      dragged = false
    }
  }

  return { rail, suppressDragClick, gestures: {
    pointerdown, pointermove, pointerup: release, pointercancel: release, lostpointercapture: release,
    wheel: spring.stop, dragstart: (e: DragEvent) => e.preventDefault(),
  } }
}
