import { aiDiscoveryText } from '~/utils/ai-discovery'
import { serverSupabaseClient } from '#supabase/server'
import { articleSources } from '~/utils/article-search'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  const guide = aiDiscoveryText(true)
  try {
    const client = await serverSupabaseClient(event)
    const { data, error } = await client
      .from('site_public_articles')
      .select('id,title,summary,publish_date,status')
      .eq('status', 'Published')
      .order('publish_date', { ascending: false })
      .order('id')
      .limit(20)
      .abortSignal(AbortSignal.timeout(4000))
    if (error) throw error
    const sources = articleSources(data || [])
    setHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=300')
    return guide + sources
  } catch {
    // 文章索引暫時無法取得時仍提供原有問答與圖鑑，避免快取不完整的版本。
    setHeader(event, 'Cache-Control', 'no-store')
    return guide
  }
})
