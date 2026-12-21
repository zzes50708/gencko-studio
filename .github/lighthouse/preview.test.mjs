import assert from 'node:assert/strict'
import test from 'node:test'
import { authorize } from './preview.mjs'

const origin = 'https://gencko-studio-abcdef123-ginos-projects-6a87ed68.vercel.app'
const dummy = 'test-only-placeholder'

test('預覽授權只送到固定主機一次，Cookie 不繼承網域範圍', async () => {
  let calls = 0
  const session = await authorize(origin, dummy, async (url, options) => {
    calls++
    assert.equal(url, origin + '/')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.headers['x-vercel-protection-bypass'], dummy)
    assert.equal(options.headers['x-vercel-set-bypass-cookie'], 'true')
    return new Response(null, { status: 307, headers: {
      location: '/', 'set-cookie': 'preview=abc==; Domain=.vercel.app; Path=/'
    } })
  })
  assert.equal(calls, 1)
  assert.deepEqual(session.cookies, [{ name: 'preview', value: 'abc==', url: origin,
    path: '/', httpOnly: true, secure: true, sameSite: 'Lax' }])
})

test('缺少密鑰或來源不符時，不發送請求', async () => {
  let calls = 0
  const request = () => { calls++ }
  for (const target of [origin + '.example.org', origin + '@example.org', origin + '?x=1',
    origin.replace('https:', 'http:'), origin.replace('gencko-studio', 'other'), origin + '/shop']) {
    await assert.rejects(authorize(target, dummy, request))
  }
  await assert.rejects(authorize(origin, '', request))
  assert.equal(calls, 0)
})

test('拒絕登入轉址、缺少 Cookie 與沒有授權的回應', async () => {
  for (const [status, location] of [[307, 'https://vercel.com/login'], [307, '/'], [401, '/']]) {
    await assert.rejects(authorize(origin, dummy, async () => new Response(null, {
      status, headers: { location, ...(location === '/' ? {} : { 'set-cookie': 'preview=abc' }) }
    })))
  }
})
