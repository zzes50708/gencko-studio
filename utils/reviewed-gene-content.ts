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
