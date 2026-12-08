import { test, expect } from '@playwright/test'

test('舊案例頁已下線', async ({ request }) => {
  const response = await request.get('/stories', { maxRedirects: 0 })
  expect(response.status()).toBe(404)
})
