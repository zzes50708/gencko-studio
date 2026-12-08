import geneRevisions from '../data/gene-content-revisions.json'

export function geneRevisionReport(gene: Record<string, unknown> & { Name: string }) {
  return geneRevisions.flatMap((revision, index) => {
    if (revision.name !== gene.Name) return []
    const value = gene[revision.field]
    return [
      {
        name: gene.Name,
        field: revision.field,
        revision: index + 1,
        status: value === revision.from ? 'applied' : value === revision.to ? 'current' : 'review'
      }
    ]
  })
}
export function reviewedGeneContent<
  T extends {
    Name: string
    Warning?: string | null
    Brief?: string | null
    Detail?: string | null
    Source?: string | null
  }
>(gene: T): T {
  const result = { ...gene }
  for (const revision of geneRevisions) {
    if (revision.name !== gene.Name) continue
    const field = revision.field as 'Warning' | 'Brief' | 'Detail' | 'Source'
    if (result[field] === revision.from) result[field] = revision.to
  }
  return result
}

const explicitInheritance = new RegExp(
  '(?:遺傳(?:方式|模式|表現)\\s*(?:被[^，。；]{1,12}歸類為|屬於|[:：為是])\\s*|(?:目前列為|目前將.{1,24}列為|由於為|此為|是(?:[一某]種)?|屬於)\\s*)' +
    '(?:共顯性|不完全顯性|隱性|顯性)(?=\\s|[（(、，。；：]|$|[白基遺配])',
  'u'
)

/** 從已修訂的詞條引用完整句子，保留原文的來源歸屬、標點與限定語。 */
export function geneInheritanceSummary(gene: {
  InheritanceMode?: string | null
  Brief?: string | null
  Detail?: string | null
  Warning?: string | null
}) {
  const mode = gene.InheritanceMode?.trim()
  if (mode) return mode

  const sentences = [gene.Brief, gene.Warning, gene.Detail].flatMap(
    (value) => value?.match(/[^。！？\r\n]+[。！？]?/gu) || []
  )
  return (
    sentences
      .map((sentence) => sentence.trim().replace(/^警語[：:]\s*/, ''))
      .find((sentence) => sentence.length <= 110 && explicitInheritance.test(sentence)) || ''
  )
}
