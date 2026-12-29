import { afterEach, expect, it, vi } from 'vitest'
import { Group, Texture, TextureLoader } from 'three'
import { createHabitatModel } from '../utils/habitat-model'
import { habitatLayout, HABITAT_POSTER_POINTS } from '../utils/habitat-parts'

// 只略過貼圖繪製和守宮檔案載入，保留真正的箱體、設備、造景和場景切換。
vi.mock('../utils/habitat-gecko', () => ({
  createWalker: () => ({ root: new Group(), reset() {}, dispose() {} })
}))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('來回切換配置，場景中的設備、說明及備援圖標記都要一致', () => {
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture())
  const noop = () => {}
  const context = {
    fillRect: noop,
    fillText: noop,
    beginPath: noop,
    moveTo: noop,
    quadraticCurveTo: noop,
    stroke: noop,
    arc: noop,
    fill: noop,
    createLinearGradient: () => ({ addColorStop: noop })
  }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  const model = createHabitatModel(noop, true)
  try {
    for (const size of ['compact', 'wide'] as const) {
      for (const floor of ['paper', 'soil'] as const) {
        for (const mode of ['eco', 'starter'] as const) {
          const config = { size, floor, mode }
          model.configure(config)
          const { parts } = habitatLayout(config)
          const expected = parts.map(({ id }) => id)
          const actual = new Set<string>()
          model.root.traverseVisible((node) => {
            if (node.userData.partId) actual.add(node.userData.partId)
          })
          expect(actual).toEqual(new Set(expected))
          expect(actual.has('back')).toBe(mode === 'eco')
          const poster = HABITAT_POSTER_POINTS[`${size}-${mode}-${floor}`]
          expect(Object.keys(poster)).toEqual(expected)
          const text = parts.map((p) => p.description).join('')
          if (mode === 'starter') {
            expect(text).not.toMatch(/背板|岩洞|沉木/)
            expect(model.root.getObjectByName('back')).toBeUndefined()
          } else {
            expect(text).toContain('灰岩背板')
            expect(text).not.toMatch(/軟木洞|淺水盤/)
          }
          expect(text).not.toContain(floor === 'paper' ? '椰纖土' : '紙巾')
        }
      }
    }
  } finally {
    model.dispose()
  }
})
