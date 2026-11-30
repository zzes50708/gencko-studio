import articleRevisions from '../data/article-content-revisions.json'
import { applyContentRevisions, revisionStatus } from './content-revisions'

// Exact original fragments only: idempotent, and later editorial changes take precedence.
export function reviewedArticleContent(id: string, content: string) {
  return applyContentRevisions(
    content || '',
    articleRevisions.filter((revision) => revision.id === id)
  )
}

export function articleRevisionReport(id: string, content: string) {
  return articleRevisions.flatMap((revision, index) =>
    revision.id === id
      ? [{ id, revision: index + 1, status: revisionStatus(content || '', revision) }]
      : []
  )
}
