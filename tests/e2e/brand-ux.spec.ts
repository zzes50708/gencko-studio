import { test, expect } from '@playwright/test'

for (const path of ['/about', '/about/']) {
  test(path + ' 已移除且不重新導向', async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(404)
  })
}
