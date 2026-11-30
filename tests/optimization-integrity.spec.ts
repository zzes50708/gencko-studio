import { describe, expect, it } from 'vitest'
import { getCleanUrl, getImageSrcset } from '../utils/image'
import { calculateGenetics } from '../utils/calcUtils'
import { LeopardGeckoConfig } from '../utils/genetics/leopardgecko.config'
import { AFTailGeckoConfig } from '../utils/genetics/afttail.config'
import { ZYG, CALC_TYPES } from '../utils/genes'
import { articleRevisionReport } from '../utils/reviewed-article-content'
import { geneRevisionReport, reviewedGeneContent } from '../utils/reviewed-gene-content'
import articleRevisions from '../data/article-content-revisions.json'
import geneRevisions from '../data/gene-content-revisions.json'
import { analyticsEvent } from '../utils/site-analytics'
import { geneMatchesQuery, geneReferenceLink } from '../utils/gene-reference'

describe('image delivery integrity', () => {
  it('preserves encoded filenames and signed query parameters through the proxy', () => {
    const source = 'https://example.com/a%23b%26c%20d.jpg?signature=x%26y%3Dz'
    expect(new URL(getCleanUrl(source)).searchParams.get('url')).toBe(source.slice(8))
    expect(getCleanUrl('https://example.com/wsrv.nl/photo.jpg')).toMatch(
      /^https:\/\/wsrv\.nl\/\?url=/
    )
  })
  it('resolves versioned GitHub CDN files and bounds responsive sizes', () => {
    expect(
      new URL(getCleanUrl('https://cdn.jsdelivr.net/gh/owner/repo@v2/img/a.jpg')).searchParams.get(
        'url'
      )
    ).toBe('raw.githubusercontent.com/owner/repo/v2/img/a.jpg')
    expect(new URL(getCleanUrl('https://example.com/a.jpg', NaN)).searchParams.get('w')).toBe('800')
    expect(
      getImageSrcset('https://example.com/a.jpg', [400, 400, -1, 800, NaN])?.split(', ')
    ).toHaveLength(2)
    expect(getCleanUrl('javascript:alert(1)')).toBe('')
  })
})

describe('breeding model boundaries', () => {
  it('does not multiply overlapping Zero and Patternless inputs as independent loci', () => {
    const zero = [{ geneId: 'aft_zero', zygosity: ZYG.HET }]
    const patternless = [{ geneId: 'aft_patternless', zygosity: ZYG.VIS }]
    const result = calculateGenetics(AFTailGeckoConfig, zero, patternless)!
    expect(result.outcomes).toEqual([])
    expect(result.warning).toContain('不能將兩者當成獨立位點相乘')
    expect(calculateGenetics(AFTailGeckoConfig, zero, [])?.outcomes.length).toBeGreaterThan(0)
  })
  it('compound morphs preserve component warnings and albino checks', () => {
    const result = calculateGenetics(
      LeopardGeckoConfig,
      [{ geneId: 'aurora', zygosity: ZYG.VIS }],
      [{ geneId: 'tremper', zygosity: ZYG.VIS }]
    )!
    expect(result.warning).toContain('WY')
    expect(result.warning).toContain('不同白化基因')
  })
  it('warns on Whiteout pairings rather than looking for a nonexistent gene id', () => {
    const result = calculateGenetics(
      AFTailGeckoConfig,
      [{ geneId: 'aft_whiteout', zygosity: ZYG.SGL }],
      [{ geneId: 'aft_whiteout', zygosity: ZYG.SGL }]
    )!
    expect(result.warning).toContain('Super Whiteout')
    expect(result.outcomes.reduce((sum, row) => sum + row.prob, 0)).toBeCloseTo(1)
  })
  it('does not classify all carrier females as affected and makes Zero model assumptions explicit', () => {
    const carrier = calculateGenetics(
      AFTailGeckoConfig,
      [],
      [{ geneId: 'aft_caramel', zygosity: ZYG.HET }]
    )!
    expect(carrier.warning).not.toContain('繁殖力')
    const zero = calculateGenetics(
      AFTailGeckoConfig,
      [{ geneId: 'aft_zero', zygosity: ZYG.HET }],
      []
    )!
    expect(zero.warning).toContain('簡化模型')
    expect(zero.warning).not.toContain('超級零 = 無紋')
  })
  it('conserves probability and parent symmetry for every supported single-locus state', () => {
    for (const cfg of [LeopardGeckoConfig, AFTailGeckoConfig]) {
      for (const gene of cfg.genes.filter(
        (gene) =>
          !('components' in gene) &&
          [CALC_TYPES.REC, CALC_TYPES.CODOM, CALC_TYPES.DOM].includes(gene.type)
      )) {
        const states =
          gene.type === CALC_TYPES.REC
            ? [ZYG.VIS, ZYG.HET]
            : gene.type === CALC_TYPES.CODOM
              ? [ZYG.SGL, ZYG.SUP]
              : [ZYG.VIS]
        for (const state of states) {
          const parent = [{ geneId: gene.id, zygosity: state }]
          const left = calculateGenetics(cfg, parent, [])!
          const right = calculateGenetics(cfg, [], parent)!
          expect(left.outcomes.reduce((sum, row) => sum + row.prob, 0)).toBeCloseTo(1)
          expect(left.outcomes).toEqual(right.outcomes)
          const pair = calculateGenetics(cfg, parent, parent)!
          expect(pair.outcomes.reduce((sum, row) => sum + row.prob, 0)).toBeCloseTo(1)
        }
      }
    }
  })
})

describe('editorial revision drift', () => {
  it('distinguishes applicable corrections, already updated text, and later editorial changes without logging text', () => {
    const rev = articleRevisions[0]
    expect(articleRevisionReport(rev.id, rev.from).find((row) => row.revision === 1)?.status).toBe(
      'applied'
    )
    expect(articleRevisionReport(rev.id, rev.to).find((row) => row.revision === 1)?.status).toBe(
      'current'
    )
    expect(
      articleRevisionReport(rev.id, '新編輯內容').every((row) => row.status === 'review')
    ).toBe(true)
    expect(JSON.stringify(articleRevisionReport(rev.id, rev.from))).not.toContain(rev.from)
    const gene = geneRevisions[0]
    const changed = { Name: gene.name, [gene.field]: '後續人工編輯' }
    expect(geneRevisionReport(changed).find((row) => row.revision === 1)?.status).toBe('review')
    expect(reviewedGeneContent(changed)).toEqual(changed)
  })
})

describe('catalog terminology and funnel privacy', () => {
  it('connects calculator and catalog aliases to the same species reference', () => {
    expect(geneReferenceLink('白黃', '豹紋守宮')).toBe('/genes/WY')
    expect(geneReferenceLink('橘白化', '肥尾守宮')).toBe('/genes/%E6%A9%98%E7%99%BD')
    expect(geneMatchesQuery('立可白', 'White Out')).toBe(true)
    expect(geneReferenceLink('白黃', '肥尾守宮')).toBeUndefined()
  })
  it('allows explicit funnel events while rejecting names, answers and query text', () => {
    expect(
      analyticsEvent('favorite_add', {
        item_id: 'S-1',
        surface: 'product',
        nickname: 'private',
        answers: ['sensitive'],
        query: 'secret'
      })
    ).toEqual({ name: 'favorite_add', parameters: { item_id: 'S-1', surface: 'product' } })
    expect(
      analyticsEvent('article_scroll_90', { item_id: 'ART-001', surface: 'articles' })
    ).not.toBeNull()
    expect(analyticsEvent('article_read')).toBeNull()
  })
})
