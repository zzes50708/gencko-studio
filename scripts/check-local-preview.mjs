import { createServer, get } from 'node:http'

// This probes loopback only. It does not change firewall, proxy, or network settings.
const server = createServer((_request, response) => response.end('gencko-local-preview'))
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const port = server.address().port
  await new Promise((resolve, reject) => {
    const request = get(`http://127.0.0.1:${port}`, (response) => {
      let body = ''
      response.on('data', (chunk) => { body += chunk })
      response.on('end', () => body === 'gencko-local-preview' ? resolve() : reject(new Error('unexpected local response')))
    })
    request.setTimeout(3000, () => request.destroy(new Error('local connection timed out')))
    request.once('error', reject)
  })
  console.log('本機 HTTP 連線檢查通過。可執行 npm run dev，等待 Nitro 編譯完成後再開啟 Local 網址。')
} catch (error) {
  console.error(`本機 HTTP 連線檢查未通過：${error.code || error.message}`)
  console.error('這不是網站畫面驗收結果。請在電腦自己的 PowerShell 執行 npm run dev；保留終端視窗，等待 Nitro 編譯完成。')
  process.exitCode = 1
} finally {
  server.closeAllConnections()
  if (server.listening) await new Promise((resolve) => server.close(resolve))
}
