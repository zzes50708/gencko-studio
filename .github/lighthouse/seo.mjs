import { ReportScoring } from 'lighthouse/core/scoring.js'
import { previewOrigin } from './preview.mjs'
import robotsParser from 'robots-parser'

const required = ['document-title', 'meta-description', 'http-status-code', 'link-text',
  'crawlable-anchors', 'robots-txt', 'image-alt', 'hreflang', 'canonical']
const agents = ['Googlebot', 'bingbot', 'DuckDuckBot', 'archive.org_bot', '*']

// 預覽與正式產物都要逐輪驗收，不能由另外兩輪的高分抵銷真實缺失。
export function verifySeo(lhr, artifacts, preview = null) {
  const { audits, categories: { seo } } = lhr
  const crawl = audits['is-crawlable']
  const issues = new Set()
  const refs = seo.auditRefs.filter(ref => ref.id !== 'is-crawlable')
  for (const id of required) {
    const audit = audits[id]
    if (id === 'image-alt' && audit?.scoreDisplayMode === 'notApplicable') continue
    if (audit?.score !== 1 || !refs.some(ref => ref.id === id && ref.weight > 0)) issues.add(id)
  }

  // Lighthouse 的通用阻擋清單不一定顯示只針對特定爬蟲的限制。
  const robots = artifacts.RobotsTxt
  if (robots?.status !== 200 || !robots.content) issues.add('robots-txt')
  else {
    const rules = robotsParser(new URL('/robots.txt', lhr.mainDocumentUrl).href, robots.content)
    if (agents.some(agent => rules.isAllowed(lhr.mainDocumentUrl, agent) === false)) issues.add('robots-txt')
  }
  if (artifacts.MetaElements.some(meta =>
    /^(robots|googlebot|bingbot|duckduckbot|archive\.org_bot)$/i.test(meta.name) &&
    /(?:^|[,\s])(noindex|none|unavailable_after)(?:$|[:,\s])/i.test(meta.content)
  )) issues.add('is-crawlable')

  let score = seo.score
  if (preview) {
    // 只接受該次主文件唯一、精確的阻擋來源。缺少保護、混合指令與其他來源一律失敗。
    const items = crawl?.details?.items
    if (!/^noindex$/i.test(preview.robotsHeader?.trim()) ||
        !previewOrigin.test(new URL(lhr.mainDocumentUrl).origin) ||
        crawl?.score !== 0 || items?.length !== 1 || typeof items[0].source !== 'string' ||
        !/^x-robots-tag:\s*noindex$/i.test(items[0].source)) {
      issues.add('is-crawlable')
    } else {
      // 僅重算驗收分數，保留原始報告與所有其他檢查的原權重。
      score = ReportScoring.arithmeticMean(refs.map(({ id, weight }) => ({ weight, score: audits[id].score })))
    }
  } else if (crawl?.score !== 1) issues.add('is-crawlable')
  if (!Number.isFinite(score) || score < 0.95) issues.add('seo')
  return { score, issues: [...issues] }
}
