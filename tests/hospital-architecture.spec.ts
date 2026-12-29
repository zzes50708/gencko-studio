import { createExpression, featureFilter } from '@maplibre/maplibre-gl-style-spec'
import type { StyleSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'
import { buildingLayers, HOSPITAL_GESTURE } from '../utils/hospitalArchitecture'
import { hospitalVectorStyle } from '../utils/hospitalVectorMap'
import liberty from './fixtures/openfreemap-liberty.json'

const style = hospitalVectorStyle(liberty as StyleSpecification)
const layer = (id: string) => style.layers.find((l) => l.id === id)!
const tower = { render_height: 30, render_min_height: 3 }
function paint(id: string, property: string, moving = false, properties = tower, zoom = 17) {
  const expression = createExpression(
    Reflect.get(layer(id).paint!, property),
    'layers[' + id + '].paint.' + property,
    null,
    { [HOSPITAL_GESTURE]: moving }
  )
  if (expression.result !== 'success') throw new Error(expression.value[0].message)
  return expression.value.evaluate({ zoom }, { type: 3, properties })
}

describe('醫院街景建物與光影', () => {
  it('保留建築分件原始高度和底部，不新增擬真立面或圓角', () => {
    expect(paint('building-3d', 'fill-extrusion-height')).toBe(30)
    expect(paint('building-3d', 'fill-extrusion-base')).toBe(3)
    expect(
      paint('building-3d', 'fill-extrusion-base', false, { ...tower, render_min_height: 40 })
    ).toBe(30)
    expect(JSON.stringify(layer('building-3d'))).not.toMatch(/pattern|rounded-corner/)
    const f = featureFilter((layer('building-3d') as any).filter, 'layers[building-3d].filter')
    const visible = (properties: Record<string, number>) =>
      f.filter({ zoom: 17 }, { type: 3, properties })
    expect(visible(tower)).toBe(true)
    for (const props of [
      {},
      { render_height: 5 },
      { render_height: -1 },
      { ...tower, hide_3d: 1 },
      { render_height: 999 }
    ] as Record<string, number>[])
      expect(visible(props)).toBe(false)
  })
  it('長投影只套用於高樓，隱藏的建物不產生殘影', () => {
    for (const [id, min] of [
      ['gencko-mid-shadow', 10],
      ['gencko-tower-shadow', 24]
    ] as const) {
      const target = layer(id)
      if (!('filter' in target)) throw new Error('缺少建築篩選條件')
      const filter = featureFilter(target.filter, 'layers[' + id + '].filter')
      const shows = (properties: Record<string, number>) =>
        filter.filter({ zoom: 17 }, { type: 3, properties })
      expect(shows({ render_height: min - 1 })).toBe(false)
      expect(shows({ render_height: min })).toBe(true)
      expect(shows({ ...tower, hide_3d: 1 })).toBe(false)
    }
  })
  it('手勢中只繪製實心樓體與近影，停止後還原細節，平面模式可關閉全部立體圖層', () => {
    for (const moving of [true, false]) {
      expect(paint('building-3d', 'fill-extrusion-opacity', moving)).toBe(1)
      expect(paint('gencko-building-shadow', 'fill-opacity', moving)).toBeGreaterThan(0)
      expect(paint('gencko-tower-shadow', 'fill-opacity', moving) > 0).toBe(!moving)
    }
    expect(buildingLayers.slice().sort()).toEqual(
      style.layers
        .filter((l) => l.type === 'fill-extrusion' || l.id.endsWith('-shadow'))
        .map((l) => l.id)
        .sort()
    )
    for (const id of ['highway-name-major', 'poi_transit'])
      expect(JSON.stringify(layer(id))).not.toContain(HOSPITAL_GESTURE)
  })
})
