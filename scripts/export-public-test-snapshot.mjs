import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { mkdir, writeFile } from 'node:fs/promises'

const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) }) }
})
const tables = {}
for (const table of ['site_public_animals', 'site_public_articles', 'site_public_genetic_pages', 'site_public_merchandise', 'site_public_config']) {
  const rows = []
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await client.from(table).select('*').range(offset, offset + 199).order(table === 'site_public_genetic_pages' ? 'name' : table === 'site_public_merchandise' ? 'item_id' : table === 'site_public_config' ? 'text' : 'id')
    if (error || !Array.isArray(data)) throw new Error(`無法取得公開測試資料：${table}`)
    rows.push(...data)
    if (data.length < 200) break
  }
  tables[table] = rows
}
await mkdir('output', { recursive: true })
await writeFile('output/public-test-snapshot.json', JSON.stringify({ capturedAt: new Date().toISOString(), scope: 'public views only; fixture-based browser verification, not live service verification', tables }))
console.log(JSON.stringify(Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length]))))
