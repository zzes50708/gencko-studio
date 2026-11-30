import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createPublicPageReader,
  PUBLIC_PAGE_QUERIES,
  waitForPublicPageRead
} from '../utils/public-page-read.mjs'

function backend(work) {
  const requests = []
  return {
    requests,
    from(table) {
      const request = { table }
      requests.push(request)
      const query = {
        select(fields) {
          request.fields = fields
          return query
        },
        eq(...args) {
          request.eq = args
          return query
        },
        in(...args) {
          request.in = args
          return query
        },
        order(...args) {
          request.order = args
          return query
        },
        abortSignal(signal) {
          return work(request, signal)
        }
      }
      return query
    }
  }
}
afterEach(() => vi.useRealTimers())
describe('anonymous public SSR page reads', () => {
  it('caps SSR waiting while a shared slow success can still warm the cache', async () => {
    vi.useFakeTimers()
    const client = backend(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ data: [{ id: 'ready' }], error: null }), 5000)
        )
    )
    const read = createPublicPageReader(client, { timeoutMs: 12000 })
    const task = read('catalog')
    const response = expect(waitForPublicPageRead(task)).rejects.toThrow('REQUEST_ABORTED')
    await vi.advanceTimersByTimeAsync(3000)
    await response
    const next = read('catalog')
    await vi.advanceTimersByTimeAsync(2000)
    await expect(next).resolves.toEqual([{ id: 'ready' }])
    await expect(read('catalog')).resolves.toEqual([{ id: 'ready' }])
    expect(client.requests).toHaveLength(1)
  })
  it('deduplicates concurrent reads, caches successful empty lists, and expires them', async () => {
    let time = 100,
      resolve
    const client = backend(() => new Promise((done) => (resolve = done)))
    const read = createPublicPageReader(client, { now: () => time, ttlMs: 60 })
    const a = read('catalog'),
      b = read('catalog')
    await Promise.resolve()
    expect(client.requests).toHaveLength(1)
    resolve({ data: [], error: null })
    await expect(a).resolves.toEqual([])
    await expect(b).resolves.toEqual([])
    time = 159
    await expect(read('catalog')).resolves.toEqual([])
    expect(client.requests).toHaveLength(1)
    time = 160
    const next = read('catalog')
    await Promise.resolve()
    expect(client.requests).toHaveLength(2)
    resolve({ data: [{ id: 'new' }], error: null })
    await expect(next).resolves.toEqual([{ id: 'new' }])
  })
  it('never caches errors or serves expired data as a successful refresh', async () => {
    let time = 0,
      failing = false
    const client = backend(() =>
      Promise.resolve(
        failing
          ? { data: null, error: new Error('outage') }
          : { data: [{ id: 'old' }], error: null }
      )
    )
    const read = createPublicPageReader(client, { ttlMs: 60, now: () => time })
    await read('hospitals')
    time = 60
    failing = true
    await expect(read('hospitals')).rejects.toThrow('outage')
    await expect(read('hospitals')).rejects.toThrow('outage')
    expect(client.requests).toHaveLength(3)
  })
  it('aborts stalled reads and lets subsequent requests retry', async () => {
    vi.useFakeTimers()
    const signals = []
    const client = backend((request, signal) => {
      signals.push(signal)
      return new Promise(() => {})
    })
    const read = createPublicPageReader(client, { timeoutMs: 3000 })
    const a = expect(read('collections')).rejects.toThrow('REQUEST_ABORTED')
    await vi.advanceTimersByTimeAsync(3000)
    await a
    expect(signals[0].aborted).toBe(true)
    const b = expect(read('collections')).rejects.toThrow('REQUEST_ABORTED')
    await vi.advanceTimersByTimeAsync(3000)
    await b
    expect(client.requests).toHaveLength(2)
  })
  it('allows only fixed public projections, including active hospitals and published articles', async () => {
    const client = backend(() => Promise.resolve({ data: [], error: null }))
    const read = createPublicPageReader(client)
    for (const kind of ['accounts', 'auctions', '__proto__', 'constructor'])
      await expect(read(kind)).rejects.toThrow('Unknown public page')
    expect(client.requests).toHaveLength(0)
    for (const kind of Object.keys(PUBLIC_PAGE_QUERIES)) await read(kind)
    expect(client.requests.map((r) => r.table)).toEqual([
      'site_public_animals',
      'shop_collection_settings',
      'hospitals',
      'site_public_articles'
    ])
    expect(client.requests.every((r) => !r.fields.includes('*'))).toBe(true)
    expect(client.requests[2].eq).toEqual(['status', 'active'])
    expect(client.requests[3].in).toEqual(['status', ['Published']])
  })
})
