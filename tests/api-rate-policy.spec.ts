import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { apiPolicy, createApiGate } from '../utils/api-rate-policy'

describe('站內 API 額度', () => {
  it('每個檔案均需明確對應政策', () => {
    const paths = readdirSync('server/api', { recursive: true, encoding: 'utf8' })
    for (const file of paths.filter(path => path.endsWith('.ts'))) {
      const url = '/api/' + file.replaceAll('\\', '/').replace(/(\.[a-z]+)?\.ts$/, '')
      expect(apiPolicy(url)?.[0], url).not.toBe('other')
      expect(apiPolicy(url), url).toBeDefined()
    }
  })
  it('場次共用額度、不同訪客與路由隔離、到期復原', () => {
    const gate = createApiGate()
    for (let i = 0; i < 90; i++) expect(gate('/api/auctions/' + i + '/bid', 'a', 0)).toBe(0)
    expect(gate('/API//auctions/2/bid/', 'a', 1000)).toBe(59)
    expect(gate('/api/auctions/2/bid', 'b', 1000)).toBe(0)
    expect(gate('/api/server-time', 'a', 1000)).toBe(0)
    expect(gate('/api/auctions/2/bid', 'a', 60000)).toBe(0)
  })
  it('滿載時不驅逐既有額度，且一般頁面不受影響', () => {
    const gate = createApiGate(1)
    expect(gate('/api/unknown', 'a', 0)).toBe(0)
    expect(gate('/api/unknown', 'b', 1)).toBe(60)
    expect(gate('/care', 'b', 1)).toBe(0)
    expect(gate('/api/unknown', 'b', 60000)).toBe(0)
  })
})
