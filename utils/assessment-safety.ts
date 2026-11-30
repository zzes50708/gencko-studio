import { VERDICTS } from './health'

type Observation = { severity?: string }
// 單一嚴重警訊不能被其他正常答案或題數稀釋。
export function healthVerdictFor(items: Observation[]) {
  if (items.some((item) => item.severity === 'critical')) return VERDICTS.emergency
  if (items.some((item) => item.severity === 'warn')) return VERDICTS.urgent
  if (items.some((item) => item.severity === 'watch')) return VERDICTS.watch
  return VERDICTS.healthy
}

export function readinessConclusion(
  score: number,
  criticalCount: number,
  results: { min: number; max: number; grade: string; title: string; desc: string }[]
) {
  if (criticalCount > 0)
    return {
      min: 0,
      max: 100,
      grade: '待準備',
      title: '請先補齊關鍵準備',
      desc: `目前有 ${criticalCount} 項關鍵條件尚未到位，請先處理下方嚴重問題，再決定是否迎接守宮。分數僅供學習參考。`
    }
  return (
    results.find((result) => score >= result.min && score <= result.max) ||
    results[results.length - 1]
  )
}
