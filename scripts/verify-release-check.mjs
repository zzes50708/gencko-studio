import { releaseRunState } from '../utils/release-gate.mjs'

const pollInterval = 120_000
const waitBudget = 39 * 60_000

async function rateLimitDelay(response) {
  const retryAfter = response.headers.get('retry-after')
  const remaining = response.headers.get('x-ratelimit-remaining')
  if (response.status !== 429) {
    if (response.status !== 403) return null
    if (!retryAfter && remaining !== '0') {
      const body = await response.json().catch(() => null)
      if (!/rate limit/i.test(body?.message || '')) return null
    }
  }
  const reset = remaining === '0' ? response.headers.get('x-ratelimit-reset') : null
  const resetDelay = reset ? Number(reset) * 1000 - Date.now() : 0
  return Math.max(pollInterval, (Number(retryAfter) || 0) * 1000, resetDelay || 0)
}

// GitHub's local build must not wait for its own workflow.
if (process.env.VERCEL === '1' && process.env.VERCEL_ENV === 'production') {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA
  if (!/^[a-f0-9]{40}$/.test(sha || '')) throw new Error('正式發布缺少提交版本，停止發布。請使用 Git 部署。')
  const deadline = Date.now() + waitBudget
  const url = new URL('https://api.github.com/repos/zzes50708/gencko-studio/actions/workflows/release-validation.yml/runs')
  url.search = new URLSearchParams({ head_sha: sha, event: 'push', branch: 'main', per_page: '5' })
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Gencko-Release-Gate'
  }
  const token = (process.env.GENCKO_RELEASE_GITHUB_TOKEN || process.env.GITHUB_TOKEN || process.env.GH_TOKEN)?.trim()
  if (token) headers.Authorization = 'Bearer ' + token

  while (true) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
    const limited = await rateLimitDelay(response)
    if (limited === null && !response.ok && response.status !== 404) {
      throw new Error('無法核對發布檢查（HTTP ' + response.status + '），停止發布。')
    }
    const state = response.ok ? releaseRunState((await response.json()).workflow_runs, sha) : 'pending'
    if (state === 'passed') {
      console.log('同版本全站回歸測試通過，繼續建置。')
      break
    }
    if (state !== 'pending') {
      throw new Error('同版本 GitHub Actions 已結束（' + state + '），停止發布。')
    }

    const delay = limited ?? pollInterval
    if (Date.now() + delay >= deadline) {
      if (limited !== null) throw new Error('GitHub API 限流持續超過發布等待上限，停止發布。')
      throw new Error('等待發布檢查逾時，停止發布。')
    }
    console.log(limited === null ? '等待同版本桌面與手機回歸測試…' : 'GitHub API 暫時限流，稍後再查詢。')
    await new Promise((resolve) => setTimeout(resolve, delay))
  }
}
