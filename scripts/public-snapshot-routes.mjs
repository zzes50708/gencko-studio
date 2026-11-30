// Read-only public data fixtures; never forwards unmocked mutations.
const installed = new WeakSet()

export async function installPublicSnapshot(context, snapshot) {
  if (!snapshot || installed.has(context)) return
  installed.add(context)
  await context.route('https://*.supabase.co/rest/v1/**', async (route) => {
    const request = route.request()
    // Test-specific routes registered later take precedence. No unmocked mutations may reach production.
    if (!['GET', 'HEAD'].includes(request.method())) return route.abort('blockedbyclient')
    const url = new URL(request.url())
    const table = url.pathname.split('/').at(-1)
    // Explicit test routes take precedence. These optional reads have isolated defaults,
    // so tests never depend on the production exhibition setting or active auctions.
    if (table === 'site_settings') return route.fulfill({ status: 200, json: null })
    if (['auctions', 'auction_bids'].includes(table))
      return route.fulfill({ status: 200, json: [] })
    if (!Object.hasOwn(snapshot, table)) return route.continue()
    let rows = [...snapshot[table]]
    for (const [field, value] of url.searchParams) {
      if (value.startsWith('eq.'))
        rows = rows.filter((row) => String(row[field]) === value.slice(3))
      else if (value.startsWith('gt.'))
        rows = rows.filter((row) => String(row[field]) > value.slice(3))
      else if (value.startsWith('in.(')) {
        const options = value
          .slice(4, -1)
          .split(',')
          .map((value) => value.replace(/^"|"$/g, ''))
        rows = rows.filter((row) => options.includes(String(row[field])))
      }
    }
    const order = url.searchParams.get('order')
    if (order) {
      const terms = order.split(',').map((term) => term.split('.'))
      rows.sort((a, b) => {
        for (const [field, direction] of terms) {
          const diff = String(a[field] ?? '').localeCompare(String(b[field] ?? ''))
          if (diff) return direction === 'desc' ? -diff : diff
        }
        return 0
      })
    }
    const offset = Number(url.searchParams.get('offset') || 0)
    const limit = Number(url.searchParams.get('limit') || rows.length)
    const page = rows.slice(offset, offset + limit)
    const object = request.headers().accept?.includes('application/vnd.pgrst.object+json')
    return route.fulfill({ status: 200, json: object ? (page[0] ?? null) : page })
  })
}

