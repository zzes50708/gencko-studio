import { describe, expect, it } from 'vitest'
import { healthVerdictFor, readinessConclusion } from '../utils/assessment-safety'
import { TRIAGE_QUESTIONS } from '../utils/health'
import { QUIZ_DATA, QUIZ_READINESS_ACTIONS } from '../utils/quiz'
import { geneMatchesQuery, geneReferenceLink } from '../utils/gene-reference'
import { reviewedArticleContent } from '../utils/reviewed-article-content'
import { reviewedGeneContent } from '../utils/reviewed-gene-content'
import articleRevisions from '../data/article-content-revisions.json'
import geneRevisions from '../data/gene-content-revisions.json'

describe('customer assessment safeguards', () => {
  it('one red flag cannot be diluted by 29 normal observations', () => {
    expect(
      healthVerdictFor([{ severity: 'critical' }, ...Array(29).fill({ severity: 'normal' })]).key
    ).toBe('emergency')
    expect(healthVerdictFor([{ severity: 'warn' }]).key).toBe('urgent')
    expect(healthVerdictFor([{ severity: 'watch' }]).key).toBe('watch')
    expect(healthVerdictFor([{ severity: 'normal' }]).key).toBe('healthy')
  })
  it('age alone is not an emergency, but prolonged fasting remains a red flag', () => {
    const age = TRIAGE_QUESTIONS.find((question) => question.id === 'gender')!
    expect(age.options.every((option) => option.severity !== 'critical')).toBe(true)
    const fasting = TRIAGE_QUESTIONS.find((question) => question.id === 'fastDays')!
    expect(healthVerdictFor([fasting.options.find((option) => option.id === 'd30')!]).key).toBe(
      'emergency'
    )
  })
  it('a readiness score of 92 cannot override a missing critical prerequisite', () => {
    const ready = [{ min: 90, max: 100, grade: 'S', title: '準備完成', desc: '可評估' }]
    expect(readinessConclusion(92, 1, ready).grade).toBe('待準備')
    expect(readinessConclusion(92, 0, ready).grade).toBe('S')
  })

  it('offers a relevant destination for every readiness question with a risk', () => {
    for (const question of QUIZ_DATA.questions) {
      if (question.options.some((option) => option.risk === 'critical' || option.risk === 'warn')) {
        expect(QUIZ_READINESS_ACTIONS[question.id]?.href).toMatch(/^\//)
      }
    }
    expect(QUIZ_READINESS_ACTIONS.e1?.href).toBe('/care#temp')
    expect(QUIZ_READINESS_ACTIONS.k3?.href).toBe('/about#studio-evidence')
    expect(QUIZ_READINESS_ACTIONS.b3?.href).toBe('/hospital')
  })
})
describe('gene references', () => {
  it('finds Chinese and English names without sending unrelated tags to a wrong species', () => {
    expect(geneMatchesQuery('川普白化', 'Tremper')).toBe(true)
    expect(geneMatchesQuery('WY', 'white & yellow')).toBe(true)
    expect(geneReferenceLink('Ghost', '肥尾守宮')).toBe('/genes/%E5%B9%BD%E9%9D%88')
    expect(geneReferenceLink('Ghost', '豹紋守宮')).toBeUndefined()
    expect(geneReferenceLink('未知品系', '豹紋守宮')).toBeUndefined()
  })
})
describe('reviewed public content', () => {
  it('applies each original article correction idempotently, preserving later edits and other articles', () => {
    for (const revision of articleRevisions) {
      const result = reviewedArticleContent(revision.id, revision.from)
      expect(result).toBe(revision.to)
      expect(reviewedArticleContent(revision.id, result)).toBe(result)
      expect(reviewedArticleContent('unrelated', revision.from)).toBe(revision.from)
    }
    expect(reviewedArticleContent('ART-009', '<p>新編輯的照護內容</p>')).toBe(
      '<p>新編輯的照護內容</p>'
    )
  })
  it('corrects gene fields only when the original field is unchanged', () => {
    for (const revision of geneRevisions) {
      const gene = { Name: revision.name, [revision.field]: revision.from }
      expect(reviewedGeneContent(gene)[revision.field as keyof typeof gene]).toBe(revision.to)
      expect(
        reviewedGeneContent({ Name: revision.name, [revision.field]: '新編輯內容' })[
          revision.field as keyof typeof gene
        ]
      ).toBe('新編輯內容')
    }
  })
})
