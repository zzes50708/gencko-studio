import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdir, open, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// Exercise the actual dev bundle on Windows and Linux, not just a production build.
// Own an isolated build directory and process tree; never take over an editor's server.
const buildDir = `output/dev-startup-${process.pid}`
await mkdir(buildDir, { recursive: true })
const reservation = createServer()
await new Promise((ok, fail) => {
  reservation.once('error', fail)
  reservation.listen(0, '127.0.0.1', ok)
})
const port = reservation.address().port
await new Promise((ok) => reservation.close(ok))
const root = `http://127.0.0.1:${port}`
const log = await open(`${buildDir}/server.log`, 'w')
const child = spawn(process.execPath, ['scripts/run-nuxt.mjs', 'dev', '--host', '127.0.0.1', '--port', String(port)], {
  windowsHide: true,
  stdio: ['ignore', log.fd, log.fd],
  env: { ...process.env, GENCKO_BUILD_DIR: buildDir, NUXT_PUBLIC_ENABLE_GA: 'false' }
})
let spawnError
child.once('error', (error) => { spawnError = error })
const results = []
try {
  const deadline = Date.now() + 480000
  let ready = false
  while (Date.now() < deadline && child.exitCode === null && !spawnError) {
    try {
      const response = await fetch(`${root}/api/server-time`, { signal: AbortSignal.timeout(3000) })
      if (response.status === 500) throw new Error((await response.text()).slice(0, 1200))
      ready = response.ok && Number.isFinite((await response.json()).serverTime)
    } catch (error) {
      if (/Cannot find module|ERR_MODULE_NOT_FOUND/.test(error.message)) throw error
    }
    if (ready) break
    await delay(500)
  }
  if (!ready) throw spawnError || new Error('Dev server did not become ready within 480 seconds')
  for (const [path, expected] of [['/api/server-time', 200], ['/api/public-page-data/unknown', 404], ['/shop/all', 200], ['/hospital', 200], ['/hero-lab', 200], ['/hero-lab-preview', 200]]) {
    const response = await fetch(root + path, { signal: AbortSignal.timeout(30000) })
    const body = await response.text()
    if (response.status !== expected || /Cannot find module|ERR_MODULE_NOT_FOUND/.test(body))
      throw new Error(`${path}: expected ${expected}, got ${response.status}: ${body.slice(0, 800)}`)
    const scene = path === '/hero-lab' ? 'hero-lab full-bleed' : path === '/hero-lab-preview' ? 'class="dive"' : ''
    if (scene && !body.includes(scene)) throw new Error(path + ' 沒有輸出預覽場景')
    results.push({ path, status: response.status })
  }
  const bundle = await readFile(`${buildDir}/dev/index.mjs`, 'utf8')
  for (const helper of ['createPublicPageReader', 'createRequestDeadline', 'readWithAnimalGallery']) {
    if (!bundle.includes(`function ${helper}(`))
      throw new Error(`${helper} must be bundled into the dev server`)
  }
  console.log(JSON.stringify({ platform: process.platform, root, results, bundledHelpers: true }))
  if (process.argv.includes('--hero-debug')) {
    const checker = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--config', 'playwright.hero-debug.config.ts', 'hero-embryo-fit', 'hero-preview-media', 'hero-video-visibility', 'hero-interactions'], {
      windowsHide: true, stdio: 'inherit',
      env: { ...process.env, HERO_DEBUG_URL: root }
    })
    const code = await new Promise((ok, fail) => {
      checker.once('error', fail)
      checker.once('exit', code => ok(code ?? 1))
    })
    if (code !== 0) throw new Error(`Hero dev diagnostics failed (${code})`)
  }
} catch (error) {
  console.error(error.message)
  console.error(`Dev log: ${resolve(buildDir, 'server.log')}`)
  process.exitCode = 1
} finally {
  if (child.pid && child.exitCode === null) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    else child.kill('SIGTERM')
  }
  await log.close()
  await writeFile(`${buildDir}/results.json`, JSON.stringify({ platform: process.platform, results, passed: !process.exitCode }, null, 2))
}
