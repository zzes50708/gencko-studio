import { readFile, mkdir } from 'node:fs/promises'
import { build } from 'esbuild'
import { createClient } from '@supabase/supabase-js'
import 'dotenv/config'

// Optional --input snapshot.json: { articles: [{ ID, Content }], genes: [{ Name, ... }] }.
// Without input, inspect only the existing public views. Never fetch drafts or private animal data.
const args = process.argv.slice(2)
const inputAt = args.indexOf('--input')
if (inputAt !== -1 && !args[inputAt + 1]) throw new Error('--input 需要 JSON 檔案路徑')
await mkdir('output', { recursive: true })
await build({
  stdin: {
    contents: "export { articleRevisionReport } from './utils/reviewed-article-content'; export { geneRevisionReport } from './utils/reviewed-gene-content'; export { summarizeRevisions } from './utils/content-revisions';",
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, platform: 'node', format: 'esm', outfile: 'output/content-revision-audit.mjs'
})
const { articleRevisionReport, geneRevisionReport, summarizeRevisions } = await import('../output/content-revision-audit.mjs')
try {
  let snapshot
  if (inputAt !== -1) snapshot = JSON.parse(await readFile(args[inputAt + 1], 'utf8'))
  else {
    const url = process.env.SUPABASE_URL || process.env.NUXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_KEY || process.env.NUXT_PUBLIC_SUPABASE_KEY
    if (!url || !key) throw new Error('請設定公開資料連線環境，或使用 --input 指定匯出的 JSON')
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) }) }
    })
    const [articles, genes] = await Promise.all([
      client.from('site_public_articles').select('id, content, summary').order('id'),
      client.from('site_public_genetic_pages').select('name, warning, brief, detail, source').order('name')
    ])
    if (articles.error || genes.error) throw new Error('公開內容讀取失敗，未產生通過結果')
    snapshot = { articles: articles.data, genes: genes.data }
  }
  if (!Array.isArray(snapshot.articles) || !Array.isArray(snapshot.genes)) throw new Error('JSON 需包含 articles 與 genes 陣列')
  const articleRevisions = JSON.parse(await readFile('data/article-content-revisions.json', 'utf8'))
  const geneRevisions = JSON.parse(await readFile('data/gene-content-revisions.json', 'utf8'))
  const summaryRevisions = JSON.parse(await readFile('data/article-summary-revisions.json', 'utf8'))
  const articleIds = new Set(snapshot.articles.map((article) => article.ID ?? article.id))
  const geneNames = new Set(snapshot.genes.map((gene) => gene.Name ?? gene.name))
  const missingArticles = [...new Set(articleRevisions.map((revision) => revision.id))].filter((id) => !articleIds.has(id))
  const missingGenes = [...new Set(geneRevisions.map((revision) => revision.name))].filter((name) => !geneNames.has(name))
  const rows = [
    ...snapshot.articles.flatMap((article) => articleRevisionReport(article.ID ?? article.id, article.Content ?? article.content ?? '')),
    ...snapshot.articles.flatMap((article) => summaryRevisions.flatMap((revision, index) => {
      const id = article.ID ?? article.id
      if (revision.id !== id) return []
      const value = article.Summary ?? article.summary
      return [{ id, field: 'Summary', revision: index + 1, status: value === revision.from ? 'applied' : value === revision.to ? 'current' : 'review' }]
    })),
    ...snapshot.genes.flatMap((gene) => geneRevisionReport({
      Name: gene.Name ?? gene.name,
      Warning: gene.Warning ?? gene.warning,
      Brief: gene.Brief ?? gene.brief,
      Detail: gene.Detail ?? gene.detail,
      Source: gene.Source ?? gene.source
    }))
  ]
  console.log(JSON.stringify({
    scope: 'provided records only; empty input is not a successful full audit',
    articles: snapshot.articles.length, genes: snapshot.genes.length,
    missingArticles, missingGenes,
    counts: summarizeRevisions(rows.map((row) => row.status)),
    needsReview: rows.filter((row) => row.status === 'review')
  }, null, 2))
  if (!rows.length || missingArticles.length || missingGenes.length || rows.some((row) => row.status === 'review')) process.exitCode = 1
} catch {
  // Connection errors may embed URLs or credentials; do not print raw errors.
  console.error('內容修訂檢查未完成。請確認 JSON 格式或公開資料連線設定；沒有修改原始資料。')
  process.exitCode = 1
}
