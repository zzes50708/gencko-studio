import { it, expect, describe } from 'vitest'
import { calculateCabinet } from '../utils/cabinet/config'
import {
  checkSpace,
  defaultConfiguration,
  dimensions,
  estimate,
  preset,
  toInput
} from '../utils/cabinet/planning'
import { cabinetTextExport } from '../utils/cabinet/export'
describe('客製爬櫃試算', () => {
  it('新配置使用左側暗光，已存的方向、亮度與 LED 選項各自保留', () => {
    expect(defaultConfiguration()).toMatchObject({ lighting: 'left', lightLevel: 35, ledLayers: 0 })
    for (const lightLevel of [0, 70, 100]) {
      const input = { ...preset(), lighting: 'right' as const, lightLevel, ledLayers: 2 }
      expect(toInput(calculateCabinet(input).configuration)).toMatchObject({
        lighting: 'right',
        lightLevel,
        ledLayers: 2
      })
    }
  })
  it('摘要、比對與清單使用一致寬深高', () => {
    const c = defaultConfiguration()
    expect(dimensions(c)).toBe('53.5 × 37 × 63.2 cm')
    expect(checkSpace(c, { width: 50, depth: 40, height: 70 }).map((x) => x.message)).toEqual([
      '不足 3.5 cm',
      '餘 3 cm',
      '餘 6.8 cm'
    ])
    expect(checkSpace(c, { width: 0, depth: '', height: 63.2 }).map((x) => x.message)).toEqual([
      '請輸入正數',
      '未丈量',
      '剛好，未留餘量'
    ])
    expect(cabinetTextExport(c).text).toContain('寬 53.5 × 深 37 × 高 63.2 cm')
  })
  it('依照實裝數量計算，不重複算 LED 連動開關，保留另計項目', () => {
    const input = preset()
    input.counts = { thermometer: 2, switch: 2, metalSwitch: 3, extraThermostat: 1 }
    input.ledLayers = 2
    input.storageHeight = 25
    const c = calculateCabinet(input).configuration
    expect(estimate(c).total).toBe(1700)
    expect(estimate(c).other).toContain('LED 2 層')
    expect(estimate(c).other).toContain('抽屜')
    expect(estimate(calculateCabinet({ ...input, wheels: true }).configuration).total).toBe(2100)
  })
  it('配置來回還原保留材質、溫控、燈色與尺寸', () => {
    const c = calculateCabinet({
      ...preset('a6'),
      finish: 'concrete',
      wheels: true,
      heatingMat: 'korea',
      ledLayers: 2,
      ledColor: 'cool'
    }).configuration
    expect(calculateCabinet(toInput(c)).configuration).toEqual(c)
    expect(cabinetTextExport(c).text).toContain('冷白')
  })
})
