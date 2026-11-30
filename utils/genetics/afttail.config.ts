import { CALC_TYPES, ZYG } from '../genes'

export const AFT_GECKO_GENE_CATEGORIES = [
  { id: 'recessive', label: '隱性' },
  { id: 'codominant', label: '共顯性' },
  { id: 'dominant', label: '顯性' },
  { id: 'polygenic', label: '多遺傳' },
  { id: 'bloodline', label: '血系' }
]

export const AFT_GECKO_GENES = [
  { id: 'aft_normal', name: '原色', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_albino', name: '橘白化', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_oreo', name: '奧利奧', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_zulu', name: '祖魯', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_ghost', name: '幽靈', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_patternless', name: '無紋', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_caramel', name: '焦糖', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_whiteout', name: '立可白', type: CALC_TYPES.CODOM, category: 'codominant' },
  { id: 'aft_zero', name: '零', type: CALC_TYPES.REC, category: 'recessive' },
  { id: 'aft_straight', name: '直線', type: CALC_TYPES.DOM, category: 'dominant' }
]

export const AFT_GECKO_COMBO_RULES = []

export const AFT_GECKO_CHECKS = {
  validateCaramelFemale: (femaleGenes: any[]) => {
    const hasCaramel = femaleGenes.some(
      (gene) => gene.geneId === 'aft_caramel' && gene.zygosity === ZYG.VIS
    )
    if (!hasCaramel) return { hasWarning: false }

    return {
      hasWarning: true,
      warning:
        '焦糖 (Caramel) 表現型雌性的繁殖力有風險紀錄；請核對繁殖線與實際產卵、受精紀錄，不以外觀保證繁殖力。\n'
    }
  },
  validateGhostFemale: (femaleGenes: any[]) => {
    const hasGhost = femaleGenes.some(
      (gene) => gene.geneId === 'aft_ghost' && gene.zygosity === ZYG.VIS
    )
    if (!hasGhost) return { hasWarning: false }

    return {
      hasWarning: true,
      warning:
        '幽靈 (Ghost) 表現型雌性的繁殖力有風險紀錄；請核對繁殖線與實際產卵、受精紀錄，不以外觀保證繁殖力。\n'
    }
  }
}

// Whiteout risk depends on both parents and is evaluated in calculateGenetics.
export const AFT_GECKO_WARNINGS: { check: string; message: string }[] = []

export const AFTailGeckoConfig = {
  id: 'aft',
  name: '肥尾守宮',
  geneCategories: AFT_GECKO_GENE_CATEGORIES,
  genes: AFT_GECKO_GENES,
  presetMorphs: [],
  comboRules: AFT_GECKO_COMBO_RULES,
  checks: AFT_GECKO_CHECKS,
  warnings: AFT_GECKO_WARNINGS
}

export default AFTailGeckoConfig
