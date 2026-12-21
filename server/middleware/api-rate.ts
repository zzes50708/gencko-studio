import { createApiGate } from '~/utils/api-rate-policy'

const gate = createApiGate()
export default defineEventHandler((event) => {
  // 僅在託管平台覆寫代理標頭時採用轉送位址。
  const ip = getRequestIP(event, { xForwardedFor: process.env.VERCEL === '1' })
  const retry = gate(getRequestURL(event).pathname, ip || 'unknown')
  if (!retry) return
  setHeader(event, 'Retry-After', retry)
  setHeader(event, 'Cache-Control', 'private, no-store')
  throw createError({ statusCode: 429, statusMessage: 'Too Many Requests' })
})
