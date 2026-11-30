import { createClient } from '@supabase/supabase-js'
import {
  createPublicPageReader,
  PUBLIC_PAGE_QUERIES,
  waitForPublicPageRead
} from '../../../utils/public-page-read.mjs'

let reader: ReturnType<typeof createPublicPageReader> | undefined
export default defineEventHandler(async (event) => {
  const kind = getRouterParam(event, 'kind') || ''
  if (!Object.hasOwn(PUBLIC_PAGE_QUERIES, kind)) throw createError({ statusCode: 404 })
  if (!reader) {
    const config = useRuntimeConfig(event)
    // Ignore request cookies/Authorization; a shared result must always use the anonymous role.
    const client = createClient(config.public.supabase.url, config.public.supabase.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
    reader = createPublicPageReader(client, { timeoutMs: 12000 })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')
  try {
    const task = reader(kind)
    event.waitUntil(task.catch(() => {}))
    return await waitForPublicPageRead(task)
  } catch {
    throw createError({
      statusCode: 503,
      statusMessage: 'Public page data temporarily unavailable'
    })
  }
})
