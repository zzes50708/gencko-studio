import { exhibits } from './exhibits'

export const OPENING_END = 0.23
export const GALLERY_END = 0.59
export const GECKO_START = 0.74
export const RELEASE_START = 0.065
export const EMBRYO_START = 0.115
export const EMBRYO_REVEALED = 0.178
export const SCAN_LEAD = 0.05
export const SCAN_TAIL = 0.035

export function scanProgressAt(progress: number, sceneStart: number) {
  const offset = progress - sceneStart
  const duration = offset < 0 ? SCAN_LEAD : SCAN_TAIL
  const scan = 0.5 + offset / (duration * 2)
  return scan > 0 && scan < 1 ? scan : 0
}

export const FINALE_REST = 0.997
export const DPR_LIMIT: [number, number] = [1, 1.25]

export const EYE_ADJUSTMENT = Symbol('preview-eye-adjustment')
export const CARD_ORBIT_ADJUSTMENT = Symbol('preview-card-orbit-adjustment')
export const CARD_STYLE_ADJUSTMENT = Symbol('preview-card-style-adjustment')
export const cardControls = {
  size: { label: '卡片尺寸', value: 136, min: 60, max: 240, step: 1 },
  frontZoom: { label: '正面加大', value: 100, min: 0, max: 100, step: 1 },
  radius: { label: '左右半徑', value: 5.45, min: 2, max: 9, step: 0.05 },
  depth: { label: '前後半徑', value: 3.4, min: 1, max: 6, step: 0.05 },
  rise: { label: '垂直間距', value: 2.6, min: 0.8, max: 5, step: 0.05 },
  entryRise: { label: '入場高度曲線', value: 0.4, min: 0, max: 0.9, step: 0.01 },
  verticalOffset: { label: '軌道上下偏移', value: -0.65, min: -2, max: 2, step: 0.05 },
  turnSpeed: { label: '環繞速度 %', value: 76, min: 30, max: 160, step: 1 },
  frontRate: { label: '正面轉向角度', value: 71, min: 30, max: 250, step: 1 },
  pitch: { label: '俯仰角度', value: 1, min: -35, max: 35, step: 1 },
  yaw: { label: '朝向偏角', value: 0, min: -45, max: 45, step: 1 },
  roll: { label: '左右側傾', value: 0, min: 0, max: 35, step: 1 },
  opacity: { label: '卡面不透明度 %', value: 100, min: 20, max: 100, step: 1 },
  glow: { label: '卡面發光 %', value: 23, min: 0, max: 100, step: 1 }
}
export function createCardStyle() {
  return Object.fromEntries(
    Object.entries(cardControls).map(([key, control]) => [key, control.value])
  ) as Record<keyof typeof cardControls, number>
}
export const BACKBONE_SCALE_ADJUSTMENT = Symbol('preview-backbone-scale-adjustment')
export const DEFAULT_CARD_ORBIT_DEGREES = 125
export const DEFAULT_BACKBONE_SCALE = 175
export type EyeAdjustment = { left: number[]; right: number[] }

const FIRST_CARD_ANGLE = -0.46
const LAST_CARD = exhibits.length - 1

export function cardPosition(progress: number) {
  const orbit = (progress - OPENING_END) / (GALLERY_END - OPENING_END)
  return FIRST_CARD_ANGLE + (LAST_CARD - FIRST_CARD_ANGLE) * orbit
}

export function cardStop(index: number) {
  return (
    OPENING_END +
    ((index - FIRST_CARD_ANGLE) / (LAST_CARD - FIRST_CARD_ANGLE)) * (GALLERY_END - OPENING_END)
  )
}

export interface ExhibitTarget {
  index: number
  x: number
  y: number
  width: number
  height: number
}
