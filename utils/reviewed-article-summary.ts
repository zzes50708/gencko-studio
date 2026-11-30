import revisions from '../data/article-summary-revisions.json'
export function reviewedArticleSummary(id: string, summary: string) {
  return (
    revisions.find((revision) => revision.id === id && revision.from === summary)?.to || summary
  )
}
