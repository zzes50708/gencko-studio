import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultConfig } from 'lighthouse'
import { verifySeo } from './seo.mjs'

const preview = { robotsHeader: 'noindex' }

function sample() {
  const auditRefs = structuredClone(defaultConfig.categories.seo.auditRefs)
  const audits = Object.fromEntries(auditRefs.map(({ id }) => [id, { score: 1 }]))
  audits['is-crawlable'] = { score: 0, details: { items: [{ source: 'X-Robots-Tag: noindex' }] } }
  const lhr = {
    mainDocumentUrl: 'https://gencko-studio-abcdef123-ginos-projects-6a87ed68.vercel.app/shop',
    audits, categories: { seo: { auditRefs, score: 0.69 } }
  }
  const artifacts = { MetaElements: [], RobotsTxt: { status: 200, content: 'User-agent: *\nAllow: /' } }
  return { lhr, artifacts }
}

test('只對指定 Preview 的唯一 noindex 標頭重新計分，保留原始分數', () => {
  const { lhr, artifacts } = sample()
  assert.deepEqual(verifySeo(lhr, artifacts, preview), { score: 1, issues: [] })
  assert.equal(lhr.categories.seo.score, 0.69)
  assert.ok(verifySeo(lhr, artifacts).issues.includes('is-crawlable'))
  lhr.mainDocumentUrl = 'https://www.genckobreeding.com/shop'
  assert.ok(verifySeo(lhr, artifacts, preview).issues.includes('is-crawlable'))
})

test('沒有預覽保護、混合指令、重複標頭與非標頭阻擋均拒絕', () => {
  const { lhr, artifacts } = sample()
  for (const robotsHeader of [undefined, 'index', 'noindex, googlebot: none']) {
    assert.ok(verifySeo(lhr, artifacts, { robotsHeader }).issues.includes('is-crawlable'))
  }
  const expected = { source: 'X-Robots-Tag: noindex' }
  for (const items of [[], [expected, expected], [{ source: 'X-Robots-Tag: noindex, nofollow' }],
    [{ source: { snippet: 'noindex' } }], [expected, { source: { type: 'source-location' } }]]) {
    lhr.audits['is-crawlable'].details.items = items
    assert.ok(verifySeo(lhr, artifacts, preview).issues.includes('is-crawlable'))
  }
  lhr.audits['is-crawlable'] = { score: 1 }
  assert.ok(verifySeo(lhr, artifacts, preview).issues.includes('is-crawlable'))
})

test('預覽標頭不能掩蓋其他爬蟲或頁面本身的索引限制', () => {
  const { lhr, artifacts } = sample()
  artifacts.MetaElements.push({ name: 'googlebot', content: 'noindex' })
  assert.ok(verifySeo(lhr, artifacts, preview).issues.includes('is-crawlable'))
  artifacts.MetaElements = []
  artifacts.RobotsTxt.content = 'User-agent: Googlebot\nDisallow: /shop'
  assert.ok(verifySeo(lhr, artifacts, preview).issues.includes('robots-txt'))
})

test('逐項拒絕其他 SEO 失敗，只有確實不適用的 image-alt 可不計分', () => {
  for (const { id, weight } of defaultConfig.categories.seo.auditRefs) {
    if (!weight || id === 'is-crawlable') continue
    const { lhr, artifacts } = sample()
    lhr.audits[id].score = 0
    const result = verifySeo(lhr, artifacts, preview)
    assert.ok(result.issues.includes(id) && result.score < 0.95, id)
  }
  const { lhr, artifacts } = sample()
  lhr.categories.seo.score = 0.66
  lhr.audits['image-alt'] = { score: null, scoreDisplayMode: 'notApplicable' }
  lhr.categories.seo.auditRefs.find(r => r.id === 'image-alt').weight = 0
  assert.deepEqual(verifySeo(lhr, artifacts, preview), { score: 1, issues: [] })
  lhr.audits.canonical = { score: null, scoreDisplayMode: 'notApplicable' }
  assert.ok(verifySeo(lhr, artifacts, preview).issues.includes('canonical'))
})

test('正式建置使用未調整的 95 分門檻', () => {
  const { lhr, artifacts } = sample()
  lhr.audits['is-crawlable'] = { score: 1 }
  lhr.categories.seo.score = 0.94
  assert.deepEqual(verifySeo(lhr, artifacts).issues, ['seo'])
  lhr.categories.seo.score = 0.95
  assert.deepEqual(verifySeo(lhr, artifacts).issues, [])
})
