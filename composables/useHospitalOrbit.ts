import { onScopeDispose, ref } from 'vue'
import type { Map as VectorMap } from 'maplibre-gl'

// MapLibre 會沿最短路徑轉向，因此用三段等速旋轉完成一圈。
const arc = 120
const degreesPerSecond = 15
const wrap = (angle: number) => ((angle % 360) + 360) % 360

export function useHospitalOrbit() {
  const active = ref(false)
  let startBearing = 0
  let camera: VectorMap | undefined
  let target = 0
  let remaining = 0

  function detach() {
    if (!camera) return
    const current = camera
    camera = undefined
    active.value = false
    current.off('moveend', finishArc)
    return current
  }

  function stop() {
    detach()?.stop()
  }

  function progress(bearing: number) {
    return active.value ? wrap(bearing - startBearing) / 360 : 0
  }

  function advance() {
    target += arc
    camera?.easeTo({
      bearing: target,
      duration: (arc / degreesPerSecond) * 1000,
      easing: (t) => t
    })
  }

  function finishArc() {
    if (!camera) return
    // 拖曳、地圖原生控制與外部相機操作都可能提前送出 moveend。
    const delta = wrap(camera.getBearing() - target + 180) - 180
    remaining -= arc
    if (Math.abs(delta) > 0.01 || !remaining) detach()
    else advance()
  }

  function start(map: VectorMap) {
    stop()
    map.stop()
    camera = map
    startBearing = target = map.getBearing()
    remaining = 360
    active.value = true
    map.on('moveend', finishArc)
    advance()
  }

  onScopeDispose(stop)
  return { active, progress, start, stop }
}
