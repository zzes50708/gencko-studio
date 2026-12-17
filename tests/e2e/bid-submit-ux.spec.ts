import { test, expect } from './fixtures/public-test'

test.use({ serviceWorkers: 'block' })

test('競標送出不重複，失敗後可以重新出價', async ({ page }) => {
  const now = Date.now()
  const auction = {
    id: 'UX-SUBMIT',
    morph: '測試',
    gender: '公',
    status: 'active',
    start_price: 1000,
    min_increment: 100,
    end_time: new Date(now + 86400000).toISOString(),
    images: []
  }
  await page.route('**/rest/v1/auctions**', (r) =>
    r.fulfill({ json: r.request().url().includes('id=eq.') ? auction : [auction] })
  )
  await page.route('**/rest/v1/auction_bids**', (r) => r.fulfill({ json: [] }))
  await page.route('**/api/server-time', (r) => r.fulfill({ json: { serverTime: now } }))
  await page.route('**/rest/v1/rpc/get_auction_contact_status', (r) =>
    r.fulfill({ json: { required: false, ready: false, restricted: false } })
  )
  let requests = 0
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/auctions/**/bid', async (route) => {
    if (!new URL(route.request().url()).pathname.endsWith('/UX-SUBMIT/bid')) {
      await route.abort()
      return
    }
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toMatchObject({ amount: 2000 })
    requests++
    await gate
    await route.fulfill({
      status: 400,
      json: { message: '測試送出失敗', data: { outcome: 'rejected' } }
    })
  })
  await page.goto('/certificates')
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as any)?.__vue_app__
    return !!app?.config.globalProperties.$pinia?._s.get('main')
  })
  await page.evaluate(async (fixture) => {
    const { $pinia, $router, $supabase } =
      (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties
    $supabase.client.auth.getSession = async () => ({
      data: {
        session: {
          user: {
            id: 'BID-UX-MEMBER',
            app_metadata: { provider: 'custom:line-oauth' },
            user_metadata: {}
          }
        }
      },
      error: null
    })
    const store = $pinia._s.get('main')
    const member = {
      id: 'BID-UX-MEMBER',
      type: 'line',
      authSource: 'supabase',
      email: 'ux@example.invalid'
    }
    store.currentUser = member
    store.auctionList = [fixture]
    await $router.push('/auction/UX-SUBMIT')
    store.currentUser = member
  }, auction)

  const dialog = page.locator('dialog.brand-dialog[open]')
  const confirm = dialog.getByRole('button', { name: '確認出價', exact: true })
  const submit = page.locator('.btn-bid')
  await expect(submit).toBeEnabled()
  await page.getByLabel('出價金額', { exact: true }).fill('2000')
  for (const method of ['取消', 'Escape', '遮罩']) {
    if (method === 'Escape') {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.evaluate(() => {
        document.documentElement.classList.add('day-mode')
        const canvas = document.createElement('canvas')
        canvas.id = 'motion-test-canvas'
        document.body.appendChild(canvas)
      })
    }
    await submit.click()
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused()
    if (method === 'Escape') {
      await expect(dialog).toHaveCSS('transition-duration', '0s')
      expect(await dialog.evaluate(el => getComputedStyle(el, '::backdrop').backdropFilter)).toBe('none')
    }
    if (method === '取消') await dialog.getByRole('button', { name: '取消' }).click()
    else if (method === 'Escape') await page.keyboard.press('Escape')
    else await page.mouse.click(5, 5)
    await expect(dialog).toHaveCount(0)
    if (method === 'Escape') {
      await page.evaluate(() => {
        document.getElementById('motion-test-canvas')?.remove()
        document.documentElement.classList.remove('day-mode')
      })
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
    expect(requests).toBe(0)
    expect(await page.evaluate(() => Object.keys(sessionStorage).some(k => k.startsWith('auction-bid-request:')))).toBe(false)
  }
  try {
    await submit.evaluate((button: HTMLButtonElement) => {
      button.click()
      button.click()
    })
    await expect(confirm).toHaveCount(1)
    await confirm.evaluate((button: HTMLButtonElement) => {
      button.click()
      button.click()
    })
    await expect.poll(() => requests).toBe(1)
    await expect(submit).toBeDisabled()
    await expect(submit).toHaveAttribute('aria-busy', 'true')
    await expect(dialog).toHaveCount(0)
  } finally {
    release()
  }

  await expect(submit).toBeEnabled()
  await expect(submit).toHaveAttribute('aria-busy', 'false')
  expect(requests).toBe(1)
  await dialog.getByRole('button', { name: '知道了' }).click()
  await submit.click()
  await confirm.click()
  await expect.poll(() => requests).toBe(2)
  await expect(submit).toBeEnabled()
})
