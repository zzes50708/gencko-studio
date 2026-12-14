import { onBeforeUnmount } from 'vue'

// Closed-form critically damped motion. Position and velocity remain continuous
// when the user grabs a moving surface and releases it again.
export function useVerticalSpring(render: (position: number) => void) {
  let frame = 0
  let position = 0

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    return position
  }
  const track = (value: number) => {
    position = value
    render(value)
  }
  const settle = (target: number, velocity: number, done?: () => void) => {
    stop()
    const start = performance.now()
    const displacement = position - target
    const damping = 20
    const slope = velocity * 1000 + damping * displacement

    const tick = (now: number) => {
      const time = (now - start) / 1000
      const decay = Math.exp(-damping * time)
      const offset = (displacement + slope * time) * decay
      const speed = (slope - damping * (displacement + slope * time)) * decay
      if (time >= 0.65 || (Math.abs(offset) < 0.5 && Math.abs(speed) < 12)) {
        frame = 0
        track(target)
        done?.()
        return
      }
      track(target + offset)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  onBeforeUnmount(stop)
  return { stop, track, settle }
}
