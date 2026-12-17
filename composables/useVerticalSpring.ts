import { onBeforeUnmount } from 'vue'

// Convert the rendered offset back to drag space before applying boundary resistance.
export function verticalDragPosition(position: number, delta: number) {
  const offset = (position < 0 ? position / 0.2 : position) + delta
  return offset < 0 ? offset * 0.2 : offset
}

// Closed-form critically damped motion. Position and velocity remain continuous
// when the user grabs a moving surface and releases it again.
export function useVerticalSpring(render: (position: number) => void) {
  let frame = 0
  let position = 0
  let complete: (() => void) | null = null

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    complete = null
    return position
  }
  const track = (value: number) => {
    position = value
    render(value)
  }
  const settle = (target: number, velocity: number, done?: () => void) => {
    stop()
    const start = performance.now()
    complete = () => {
      stop()
      track(target)
      done?.()
    }
    const displacement = position - target
    const damping = 20
    const slope = velocity * 1000 + damping * displacement

    const tick = (now: number) => {
      const time = (now - start) / 1000
      const decay = Math.exp(-damping * time)
      const offset = (displacement + slope * time) * decay
      const speed = (slope - damping * (displacement + slope * time)) * decay
      if (time >= 0.65 || (Math.abs(offset) < 0.5 && Math.abs(speed) < 12)) {
        complete?.()
        return
      }
      track(target + offset)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  onBeforeUnmount(stop)
  return { stop, track, settle, finish: () => complete?.() }
}
