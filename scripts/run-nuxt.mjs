import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'

const supports = (value) => {
  const [major, minor, patch] = value.replace(/^v/, '').split('.').map(Number)
  return major >= 26 || (major === 24 && minor >= 15) ||
    (major === 22 && (minor > 22 || (minor === 22 && patch >= 3)))
}
const command = process.argv[2]
if (!['dev', 'build', 'prepare', 'typecheck', 'generate', 'preview', 'test', 'experience', 'dev-smoke'].includes(command))
  throw new Error('Unsupported Nuxt command')
let executable = process.execPath
if (!supports(process.versions.node)) {
  const portable = resolve('output/node-runtime/node_modules/node-win-x64/bin/node.exe')
  if (process.platform !== 'win32' || !existsSync(portable) ||
    !supports(execFileSync(portable, ['--version'], { encoding: 'utf8', timeout: 3000, windowsHide: true }).trim())) {
    console.error('此版本需 Node 22.22.3+（22.x）或 24.15.0+（24.x）。請更新 Node 後再執行。')
    process.exit(1)
  }
  executable = portable
  console.log('使用專案內 Node 24 執行環境。')
}
const entry = command === 'test' ? 'node_modules/vitest/vitest.mjs'
  : command === 'experience' ? 'scripts/verify-experience-local.mjs'
  : command === 'dev-smoke' ? 'scripts/verify-dev-startup.mjs' : 'node_modules/nuxt/bin/nuxt.mjs'
const cliArgs = process.argv.slice(3)
const devDefaults = command === 'dev' && process.platform === 'win32' ? ['--no-fork'] : []
const args = ['test', 'experience', 'dev-smoke'].includes(command)
  ? cliArgs
  : [command, ...devDefaults, ...cliArgs]
const child = spawn(executable, [resolve(entry), ...args], {
  stdio: 'inherit', windowsHide: true,
  env: { ...process.env, PATH: `${dirname(executable)}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH || ''}` }
})
child.once('error', (error) => { console.error(error.message); process.exitCode = 1 })
child.once('exit', (code) => { process.exitCode = code ?? 1 })
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal))
