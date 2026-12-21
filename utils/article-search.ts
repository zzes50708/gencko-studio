import { reviewedArticleSummary } from './reviewed-article-summary'
import { absUrl } from './site-constants'
import { seoDate } from './seo-head'

export function articleText(html: unknown) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 僅接收已清理的文章 HTML。保留手動錨點，新增章節不會重編其他標題的網址。 */
export function articleSections(html: string) {
  const used = new Set(Array.from(html.matchAll(/\sid="([^"]+)"/g), match => match[1]))
  const sections: { id: string; name: string }[] = []
  const content = html.replace(/<(h[23])\b([^>]*)>([\s\S]*?)<\/\1>/gi, (original, tag, attrs, body) => {
    const name = articleText(body)
    if (!name) return original
    const existing = attrs.match(/\sid="([^"]+)"/)?.[1]
    if (existing) {
      sections.push({ id: articleText(existing), name })
      return original
    }
    const slug = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
    const base = 'section-' + (Array.from(slug).slice(0, 64).join('') || 'topic')
    let id = base
    for (let i = 2; used.has(id); i++) id = base + '-' + i
    used.add(id)
    sections.push({ id, name })
    return `<${tag}${attrs} id="${id}">${body}</${tag}>`
  })
  return { content, sections }
}

interface PublicArticle {
  id: string
  title: string
  summary?: string | null
  publish_date?: string | null
  status: string
}

export function articleSources(rows: PublicArticle[]) {
  const sources = rows.flatMap(row => {
    if (row.status !== 'Published' || !row.id || !row.title?.trim()) return []
    const title = articleText(row.title).replace(/([\\[\]])/g, '\\$1')
    const url = absUrl('/articles/' + encodeURIComponent(row.id))
    const summary = articleText(reviewedArticleSummary(row.id, row.summary || ''))
    const date = seoDate(row.publish_date)
    return [`- [${title}](${url})${date ? '（發布於 ' + date.slice(0, 10) + '）' : ''}${summary ? '：' + summary : ''}`]
  })
  return sources.length ? '\n## 已公開的守宮文章與摘要\n\n' + sources.join('\n') + '\n' : ''
}
