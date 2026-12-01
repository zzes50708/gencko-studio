import { createRequestDeadline } from './request-deadline.js'
import { readWithAnimalGallery } from './animal-gallery.mjs'

// Fixed, public projections only. Do not add accounts, transactions or preview drafts here.
export const PUBLIC_PAGE_QUERIES = {
  catalog: {
    table: 'site_public_animals',
    fields: 'id,species,morph,genes,gender_type,gender_value,listing_price,image_url,status,tags',
    filter: ['status', 'ForSale']
  },
  collections: {
    table: 'shop_collection_settings',
    fields: 'document,revision,updated_at',
    filter: ['id', 'default']
  },
  hospitals: {
    table: 'hospitals',
    fields:
      'id,name,address,city,district,phone,map_url,region,hours,has_emergency,accept_species,verified_at,latitude,longitude,geocode_source,geocode_source_id',
    filter: ['status', 'active']
  },
  articles: {
    table: 'site_public_articles',
    fields: 'id,title,summary,category,image_url,publish_date,author,keywords,status,updated_at',
    statuses: ['Published']
  }
}

// A response budget need not cancel a deduplicated read shared by other requests.
// The SDK read has its own hard timeout and may finish warming the successful cache.
export function waitForPublicPageRead(task, budgetMs = 3000) {
  return createRequestDeadline(budgetMs).run(() => task)
}

/** One anonymous server reader per backend, with bounded successful reads and in-flight deduplication. */
export function createPublicPageReader(
  client,
  { ttlMs = 60000, timeoutMs = 3000, now = Date.now } = {}
) {
  const cache = new Map(),
    pending = new Map()
  return async (kind) => {
    if (!Object.hasOwn(PUBLIC_PAGE_QUERIES, kind)) throw new Error('Unknown public page projection')
    const cached = cache.get(kind)
    if (cached && now() - cached.loadedAt < ttlMs) return cached.data
    if (pending.has(kind)) return pending.get(kind)
    const task = (async () => {
      const definition = PUBLIC_PAGE_QUERIES[kind]
      const deadline = createRequestDeadline(timeoutMs)
      const result = await deadline.run((signal) => {
        const read = (fields) => {
          let query = client.from(definition.table).select(fields)
          if (definition.filter) query = query.eq(...definition.filter)
          if (definition.statuses) query = query.in('status', definition.statuses)
          if (kind === 'hospitals') query = query.order('id', { ascending: true })
          return query.abortSignal(signal)
        }
        return kind === 'catalog'
          ? readWithAnimalGallery(read, definition.fields)
          : read(definition.fields)
      })
      if (result.error) throw result.error
      if (!Array.isArray(result.data)) throw new Error('Invalid public page response')
      // Failed refreshes do not extend the TTL or turn an outage into a successful empty list.
      cache.set(kind, { data: result.data, loadedAt: now() })
      return result.data
    })()
    pending.set(kind, task)
    try {
      return await task
    } finally {
      pending.delete(kind)
    }
  }
}
