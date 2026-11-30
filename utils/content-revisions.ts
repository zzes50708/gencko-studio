export interface ContentRevision {
  from: string
  to: string
}

export type RevisionStatus = 'applied' | 'current' | 'review'

/** A changed source must remain intact; diagnostics never contain article or gene text. */
export function revisionStatus(content: string, revision: ContentRevision): RevisionStatus {
  if (content.includes(revision.from)) return 'applied'
  if (content.includes(revision.to)) return 'current'
  return 'review'
}

export function applyContentRevisions(content: string, revisions: ContentRevision[]) {
  return revisions.reduce(
    (result, revision) => result.replaceAll(revision.from, revision.to),
    content
  )
}

export function summarizeRevisions(statuses: RevisionStatus[]) {
  return statuses.reduce(
    (counts, status) => {
      counts[status]++
      return counts
    },
    { applied: 0, current: 0, review: 0 }
  )
}
