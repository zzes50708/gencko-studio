import {
  calculateCabinet,
  normalizeCabinet,
  HARDWARE,
  type CabinetInput,
  type CabinetConfiguration
} from './config'
import { readCabinetShare } from './share'

export const draftKey = 'gencko-cabinet-draft-v1'
export function preset(boxVariant: 'a4' | 'a6' | 'a3' | 'acrylic-m' = 'a4') {
  return normalizeCabinet({
    boxVariant,
    rows: boxVariant === 'acrylic-m' ? 3 : 4,
    columns: boxVariant === 'a6' ? 4 : boxVariant === 'a3' ? 1 : 2
  } as CabinetInput)
}
export function initialPlan(hash: string) {
  const shared = readCabinetShare(hash)
  if (shared) return { input: shared, status: '已載入分享配置' }
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey) || 'null')
    if (saved && typeof saved.boxVariant === 'string') {
      const input = readCabinetShare(
        new URLSearchParams({ cabinet: JSON.stringify({ ...saved, version: 1 }) }).toString()
      )
      if (input) return { input, status: '已恢復本分頁的配置' }
    }
  } catch {
    /* 私密瀏覽仍可配置 */
  }
  return { input: preset(), status: '' }
}
export function toInput(c: CabinetConfiguration): CabinetInput {
  const {
    boxVariant,
    template,
    rows,
    columns,
    boxColor,
    counts,
    ledLayers,
    ledColor,
    ledEnabled,
    ledRowEnabled,
    heatingMat,
    storageHeight,
    storageStyle,
    lighting,
    lightLevel,
    clearances
  } = c
  return normalizeCabinet({
    boxVariant,
    template,
    rows,
    columns,
    boxColor,
    counts,
    ledLayers,
    ledColor,
    ledEnabled,
    ledRowEnabled,
    heatingMat,
    storageHeight,
    storageStyle,
    lighting,
    lightLevel,
    clearances,
    finish: c.finishId,
    wheels: !!c.wheelHeight
  })
}
export const defaultConfiguration = () => calculateCabinet(preset()).configuration
export const axes = { width: '寬', depth: '深', height: '高' } as const
export type Space = Record<keyof typeof axes, string | number>
export function dimensions(c: CabinetConfiguration) {
  const { width, depth, height } = c.dimensions
  return [width, depth, height].join(' × ') + ' cm'
}
export function checkSpace(c: CabinetConfiguration, space: Space) {
  return (Object.keys(axes) as (keyof Space)[]).map((key) => {
    const n = Number(space[key])
    const diff = Math.round((n - c.dimensions[key]) * 100) / 100
    const empty = space[key] === ''
    const invalid = !Number.isFinite(n) || n <= 0
    return {
      key,
      label: axes[key],
      warning: !empty && (invalid || diff < 0),
      message: empty
        ? '未丈量'
        : invalid
          ? '請輸入正數'
          : diff < 0
            ? '不足 ' + -diff + ' cm'
            : diff === 0
              ? '剛好，未留餘量'
              : '餘 ' + diff + ' cm'
    }
  })
}
export const rates = {
  thermometer: 200,
  switch: 100,
  metalSwitch: 250,
  extraThermostat: 600,
  wheels: 100
}
export const money = (n: number) => 'NT$' + n.toLocaleString('en-US')
export const accessoryPrices = [
  ...HARDWARE.map((x) => [x.label, money(rates[x.id]) + '／個']),
  ['萬向輪', money(rates.wheels) + '／個'],
  ['LED 間接照明', '依訂製報價'],
  ['抽屜與收納櫃', '依訂製報價'],
  ['三色可調 LED', '依訂製報價']
] as const
export function estimate(c: CabinetConfiguration) {
  const lines = HARDWARE.map((h) => ({ label: h.label, count: c.counts[h.id], rate: rates[h.id] }))
  if (c.wheelHeight) lines.push({ label: '萬向輪', count: 4, rate: rates.wheels })
  const items = lines.filter((l) => l.count > 0)
  const other = ['櫃體']
  if (c.ledLayers)
    other.push(
      'LED ' +
        c.ledLayers +
        ' 層（' +
        { warm: '暖白', neutral: '自然白', cool: '冷白' }[c.ledColor] +
        '）'
    )
  if (c.storageHeight)
    other.push(
      { drawer: '抽屜', doors: '雙開門', open: '開放收納' }[c.storageStyle] +
        ' 內高 ' +
        c.storageHeight +
        ' cm'
    )
  if (c.heatingMat === 'korea') other.push('韓國加熱墊差額')
  const total = items.reduce((v, i) => v + i.rate * i.count, 0)
  return {
    items,
    total,
    other: other.join('、'),
    summary: '已知配件參考小計 ' + money(total) + '（未含' + other.join('、') + '，另行報價）'
  }
}
