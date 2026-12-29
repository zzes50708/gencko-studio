import { effectScope } from 'vue'
import { describe, expect, it } from 'vitest'
import type { Map as VectorMap } from 'maplibre-gl'
import { useHospitalOrbit } from '../composables/useHospitalOrbit'

function setup() {
  // 模擬 MapLibre 跨過 ±180° 時的正規化，以及 stop 也會送出 moveend。
  let bearing = 150
  let target = bearing
  let listener: (() => void) | undefined
  const scope = effectScope()
  const orbit = scope.run(useHospitalOrbit)!
  const camera = {
    on: (_: string, fn: () => void) => {
      listener = fn
    },
    off: () => {
      listener = undefined
    },
    getBearing: () => bearing,
    stop: () => listener?.(),
    easeTo: (options: { bearing: number }) => {
      target = options.bearing
    }
  } as unknown as VectorMap
  function finish(angle = target) {
    bearing = ((angle + 540) % 360) - 180
    listener?.()
  }
  orbit.start(camera)
  return { orbit, scope, finish, position: () => bearing, attached: () => !!listener }
}

describe('院所環繞鏡頭', () => {
  it('跨過正負 180 度後繼續同向轉動，回到起點即停止', () => {
    const { orbit, scope, finish, position, attached } = setup()
    finish()
    expect(position()).toBe(-90)
    expect(orbit.progress(position())).toBeCloseTo(1 / 3)
    finish()
    expect(position()).toBe(30)
    expect(orbit.active.value).toBe(true)
    finish()
    expect(position()).toBe(150)
    expect(orbit.active.value).toBe(false)
    expect(attached()).toBe(false)
    scope.stop()
  })
  it('地圖原生操作中斷時，不接續下一段', () => {
    const { orbit, scope, finish, attached } = setup()
    finish(165)
    expect(orbit.active.value).toBe(false)
    expect(attached()).toBe(false)
    scope.stop()
  })
  it('手動停止與離頁都會移除監聽', () => {
    for (const manual of [true, false]) {
      const { orbit, scope, attached } = setup()
      if (manual) orbit.stop()
      scope.stop()
      expect(orbit.active.value).toBe(false)
      expect(attached()).toBe(false)
    }
  })
})
