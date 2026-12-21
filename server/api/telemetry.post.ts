import { sanitizeMonitoringEvent } from '~/utils/site-monitoring'

export default defineEventHandler(async (event) => {
  const origin = getHeader(event, 'origin')
  if (origin && origin !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
  if (Number(getHeader(event, 'content-length')) > 8192) throw createError({ statusCode: 413 })
  const raw = await readRawBody(event)
  if (!raw || raw.length > 8192) throw createError({ statusCode: 400 })
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400 })
  }
  if (!Array.isArray(body?.events) || body.events.length > 10)
    throw createError({ statusCode: 400 })
  const events = body.events.map(sanitizeMonitoringEvent).filter(Boolean)
  // 不記錄 IP、會員、網址參數、錯誤原文或權杖；只留下診斷分類與效能數值。
  if (events.length) console.info('[site-health]', JSON.stringify({ events }))
  setHeader(event, 'Cache-Control', 'no-store')
  setResponseStatus(event, 204)
  return null
})
