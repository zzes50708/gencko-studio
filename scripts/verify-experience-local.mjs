import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdir, appendFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// Keep the server and its checks in one process tree, including restricted local executors.
// This does not deploy, expose a LAN listener, or change machine network settings.
const reservation = createServer()
await new Promise((resolve, reject) => {
  reservation.once('error', reject)
  reservation.listen(0, '127.0.0.1', resolve)
})
const port = reservation.address().port
await new Promise((resolve) => reservation.close(resolve))
await mkdir('output', { recursive: true })
const root = `http://127.0.0.1:${port}`
const env = { ...process.env, HOST: '127.0.0.1', PORT: String(port), NUXT_PUBLIC_ENABLE_GA: 'false', AUDIT_URL: root, UX_BASE_URL: root }
if (!env.PLAYWRIGHT_CHANNEL && process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')) env.PLAYWRIGHT_CHANNEL = 'chrome'
if (!process.argv.includes('--layout') && existsSync('output/public-test-snapshot.json')) {
  env.GENCKO_PUBLIC_SNAPSHOT = resolve('output/public-test-snapshot.json')
  console.log('瀏覽器回歸使用公開資料快照；不代表正式服務或真實交易驗收。')
}
const server = spawn(process.execPath, ['--no-experimental-require-module', '.output/server/index.mjs'], {
  env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
})
const log = (chunk) => { void appendFile('output/local-experience-server.log', chunk).catch(() => {}) }
server.stdout.on('data', log)
server.stderr.on('data', log)
let exited = false
let checker
server.once('exit', () => { exited = true })
const stop = () => {
  if (checker && checker.exitCode === null) checker.kill()
  if (!exited) server.kill()
}
process.once('SIGINT', () => { stop(); process.exit(130) })
process.once('SIGTERM', () => { stop(); process.exit(143) })
try {
  let ready = false
  const deadline = Date.now() + 60000
  while (!ready && Date.now() < deadline && !exited) {
    try {
      const response = await fetch(`${root}/api/server-time`, { signal: AbortSignal.timeout(2000) })
      ready = response.ok && Number.isFinite((await response.json()).serverTime)
    } catch { /* A startup URL alone is not proof that the server is ready. */ }
    if (!ready) await delay(250)
  }
  if (!ready) throw new Error('本機服務尚無法連線，請查閱 output/local-experience-server.log')
  console.log(`已確認本機服務可回應：${root}`)
  const args = process.argv.slice(2)
  const suite = args.includes('playwright.release.config.ts') ? 'release' : args.includes('playwright.optimization.config.ts') ? 'optimization' : 'ui'
  const resultLabel = env.GENCKO_RESULT_LABEL || suite
  if (!/^[a-z0-9-]+$/i.test(resultLabel)) throw new Error('Invalid local result label')
  env.PLAYWRIGHT_JSON_OUTPUT_FILE = resolve(`output/${resultLabel}-experience-results.json`)
  const command = args[0] === '--layout'
    ? ['scripts/audit-layout.mjs']
    : args[0] === '--diagnose' ? ['scripts/diagnose-local-runtime.mjs']
    : args[0] === '--hero' ? ['scripts/audit-hero-loading.mjs']
    : args[0] === '--performance' ? ['scripts/audit-local-performance.mjs']
    : ['node_modules/@playwright/test/cli.js', 'test', ...(args.length ? args : ['--config', 'playwright.ui.config.ts']), '--reporter=list,json']
  const test = checker = spawn(process.execPath, command, {
    env, windowsHide: true, stdio: 'inherit'
  })
  const code = await new Promise((resolve, reject) => {
    test.once('error', reject)
    test.once('exit', (code) => resolve(code ?? 1))
  })
  process.exitCode = code
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  stop()
}
