import { fork } from 'node:child_process'
import { pathToFileURL } from 'node:url'

export const routes = ['/', '/articles', '/shop', '/calculator']
export const previewOrigin = /^https:\/\/gencko-studio-[a-z0-9]{9}-ginos-projects-6a87ed68\.vercel\.app$/
export const metrics = ['performance', 'accessibility', 'best-practices', 'seo']

// 僅接受本專案、團隊的不可變部署網址，拒絕別名、查詢字串與外部主機。
export async function authorize(target, secret, request = fetch) {
  if (!previewOrigin.test(target?.replace(/\/$/, '')) ||
      !secret?.trim()) throw new Error('預覽來源或密鑰不符')
  const origin = new URL(target).origin
  // 不跟隨重新導向，避免轉送自訂標頭。密鑰不交給 Lighthouse 或 Chrome。
  const response = await request(origin + '/', {
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
    headers: {
      'x-vercel-protection-bypass': secret,
      'x-vercel-set-bypass-cookie': 'true'
    }
  })
  await response.body?.cancel()
  const location = response.headers.get('location')
  if (![301, 302, 303, 307, 308].includes(response.status) || !location ||
      new URL(location, origin).origin !== origin) throw new Error('預覽授權失敗')
  const cookies = response.headers.getSetCookie().map(line => {
    const pair = line.split(';', 1)[0]
    const split = pair.indexOf('=')
    if (split < 1 || !pair.slice(split + 1)) throw new Error('無效的預覽 Cookie')
    return { name: pair.slice(0, split), value: pair.slice(split + 1),
      url: origin, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }
  })
  if (!cookies.length) throw new Error('未收到預覽 Cookie')
  return { origin, cookies }
}

async function main() {
  const device = process.argv[2]
  if (!['desktop', 'mobile'].includes(device)) throw new Error()
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  delete process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  const session = await authorize(process.env.PREVIEW_URL, secret)
  // 以程序內通訊傳遞短期工作階段。第三方工具的原始輸出與錯誤均不進入 Actions。
  const worker = fork(new URL('./audit.mjs', import.meta.url), [device], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  })
  const labels = [...metrics, 'preview-seo']
  let count = 0
  worker.on('message', scores => {
    if (scores === 'blocked' || scores === 'invalid') {
      console.error(scores === 'blocked' ? '預覽存取受阻或網址不符' : '未取得完整 Lighthouse 分數')
      process.exitCode = 1
      return
    }
    if (scores === 'seo-failed') {
      console.error('預覽索引保護或 SEO 細項未通過')
      process.exitCode = 1
      return
    }
    if (count >= 12 || !Array.isArray(scores) || scores.length !== labels.length ||
        !scores.every(n => Number.isInteger(n) && n >= 0 && n <= 100)) return
    console.log(device, routes[Math.floor(count / 3)], count % 3 + 1,
      labels.map((key, i) => key + '=' + scores[i]).join(' '))
    count++
  })
  worker.on('error', () => { process.exitCode = 1 })
  worker.on('exit', code => {
    if (code !== 0 || count !== 12) {
      console.error(count === 12 ? 'Lighthouse CI 未通過評分門檻' : '檢測未完成，請核對預覽授權與資源載入')
      process.exitCode = 1
    }
  })
  worker.send(session)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error('無法取得預覽授權，請核對部署網址與 VERCEL_AUTOMATION_BYPASS_SECRET')
    process.exitCode = 1
  })
}
