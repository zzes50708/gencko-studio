<script setup>
import { useCopyFeedback } from '~/composables/useCopyFeedback'
const beginCopy = useCopyFeedback()
import { useMainStore } from '~/stores/useMainStore'
import { createTransferDeadline } from '~/utils/line-login-transfer'
const store = useMainStore()
const route = useRoute()
const checking = ref(true)
const transfer = ref('')
const copyMessage = ref('')
const phase = ref('checking')
let deadline
let revision = 0
let mounted = false
let timer
const failed = computed(() => !['ready'].includes(String(route.query.status)))
useHead({
  title: 'LINE 登入接續',
  meta: [
    { name: 'robots', content: 'noindex, nofollow' },
    { name: 'referrer', content: 'no-referrer' }
  ]
})
function expire() {
  transfer.value = ''
  deadline = null
  phase.value = 'expired'
  copyMessage.value = '接續碼已逾時，請回原 App 重新登入。'
}
function checkExpiry() {
  if (deadline && !deadline.valid()) expire()
}
async function load() {
  const request = ++revision
  checking.value = true
  transfer.value = ''
  copyMessage.value = ''
  deadline = null
  try {
    const result = await store.resumeLineLogin()
    if (!mounted || request !== revision) return
    if (result) {
      await navigateTo(result.returnTo, { replace: true })
      return
    }
    if (failed.value) {
      phase.value = 'failed'
      return
    }
    const started = performance.now()
    const ticket = await $fetch('/api/auth/line/transfer', {
      method: 'POST',
      body: { flow: String(route.query.flow || '') },
      retry: 0,
      timeout: 10000
    })
    if (!mounted || request !== revision) return
    deadline = createTransferDeadline(ticket, { elapsedMs: performance.now() - started })
    if (!deadline.valid()) {
      expire()
      return
    }
    transfer.value = ticket.transfer
    phase.value = 'ready'
  } catch (error) {
    if (!mounted || request !== revision) return
    if (error?.statusCode === 410 || error?.status === 410) expire()
    else {
      phase.value = 'retry'
      copyMessage.value = '目前無法讀取接續碼，請重試；不用重新登入 LINE。'
    }
  } finally {
    if (mounted && request === revision) checking.value = false
  }
}
onMounted(() => {
  mounted = true
  void load()
  timer = setInterval(checkExpiry, 1000)
  window.addEventListener('focus', checkExpiry)
  document.addEventListener('visibilitychange', checkExpiry)
})
watch(
  [() => route.query.flow, () => route.query.status],
  () => {
    if (mounted) void load()
  }
)
onBeforeUnmount(() => {
  mounted = false
  revision++
  transfer.value = ''
  deadline = null
  clearInterval(timer)
  window.removeEventListener('focus', checkExpiry)
  document.removeEventListener('visibilitychange', checkExpiry)
})
async function copy() {
  checkExpiry()
  if (!transfer.value || !deadline?.valid()) return
  const request = revision,
    value = transfer.value
  const feedback = beginCopy()
  try {
    await navigator.clipboard.writeText(value)
    if (!feedback.current()) return
    if (!mounted || request !== revision || !deadline?.valid()) {
      checkExpiry()
      return
    }
    feedback.success()
    copyMessage.value = '已複製。請開啟原本的 Gencko App，貼上接續碼並按「完成登入」。'
  } catch {
    if (!feedback.current()) return
    if (!mounted || request !== revision || !deadline?.valid()) {
      checkExpiry()
      return
    }
    copyMessage.value = '無法自動複製，請長按接續碼，選取全部後複製。'
  }
}

const restart = computed(() => phase.value === 'failed' || phase.value === 'expired')
const heading = computed(() => {
  if (checking.value) return '正在接續 LINE 登入'
  if (phase.value === 'expired') return '登入接續碼已逾時'
  if (phase.value === 'failed') return 'LINE 登入尚未完成'
  if (phase.value === 'retry') return '暫時無法取得接續碼'
  return '請返回原本的 Gencko App'
})
</script>

<template>
  <section class="line-return" aria-labelledby="line-return-title">
    <div class="handoff">
      <div class="instructions">
        <p class="eyebrow">GENCKO　/　LINE LOGIN</p>
        <h1 id="line-return-title">{{ heading }}</h1>
        <p v-if="checking" role="status">請稍候，正在確認這次登入。</p>
        <template v-else-if="restart">
          <p>
            {{
              phase === 'expired' ? '為了保護帳號，這組接續碼已失效。' : '這次登入未完成。'
            }}請回到原本使用的 App 或瀏覽器，重新點選 LINE 登入。
          </p>
          <NuxtLink no-prefetch to="/profile" class="btn-app btn-app--primary btn-app--md line-return__relogin">
            前往我的專區重新登入
          </NuxtLink>
        </template>
        <template v-else-if="phase === 'retry'">
          <p role="status">{{ copyMessage }}</p>
          <button type="button" class="btn-app btn-app--primary" @click="load">
            重新取得接續碼
          </button>
        </template>
        <template v-else-if="transfer">
          <p>LINE 已完成授權。請複製接續碼，在原本的 App 完成登入。</p>
          <button type="button" class="btn-app btn-app--primary" @click="copy">
            複製登入接續碼
          </button>
          <p v-if="copyMessage" role="status" class="feedback">{{ copyMessage }}</p>
          <label>
            手動複製
            <input
              class="line-return__code"
              aria-label="可手動複製的登入接續碼"
              readonly
              :value="transfer"
            />
          </label>
        </template>
      </div>
      <img src="/images/guide/hero-gecko.webp" alt="" />
    </div>
    <ol v-if="!checking && phase === 'ready'">
      <li>
        <strong>複製接續碼</strong>
        請於 4 分鐘內完成，逾時需重新登入。
      </li>
      <li>
        <strong>回到 Gencko App</strong>
        從手機桌面開啟剛才發起登入的 App。
      </li>
      <li>
        <strong>貼上接續碼</strong>
        在接續欄位貼上，按「完成登入」。
      </li>
    </ol>
    <aside>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        aria-hidden="true"
      >
        <path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6" />
      </svg>
      只接續你自己剛才發起的登入，不要把接續碼傳給任何人。
    </aside>
  </section>
</template>

<style scoped>
.line-return {
  width: 100%;
  color: var(--txt);
  line-height: 1.7;
  --surface: #1d1b19;
}
:global(html.day-mode .line-return) {
  --surface: #f5f4f2;
}
.handoff {
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  overflow: hidden;
  border-radius: 24px;
  background: var(--surface);
}
.instructions {
  min-width: 0;
  padding: clamp(24px, 3.5vw, 68px);
  align-self: center;
}
.eyebrow {
  font-weight: 750;
  font-size: 13px;
  letter-spacing: 0.16em;
  color: var(--pri);
  margin: 0;
}
h1 {
  font: 900 var(--site-page-title-size, clamp(1.5rem, 3vw, 2.3rem))/1.12 var(--font-heading-zh);
  margin: 8px 0;
  text-wrap: balance;
}
p {
  margin: 14px 0 22px;
  color: var(--txt-muted);
  text-wrap: pretty;
}
img {
  width: 100%;
  height: 100%;
  min-height: 320px;
  max-height: 100%;
  object-fit: cover;
  object-position: 68% 40%;
  align-self: stretch;
}
label,
.feedback {
  display: block;
  margin: 16px 0 0;
  font-size: 14px;
}
.feedback {
  color: var(--txt);
}
input {
  width: 100%;
  display: block;
  box-sizing: border-box;
  background: var(--card-bg-solid);
  border: 1px solid var(--bd);
  border-radius: 10px;
  min-height: 46px;
  margin-top: 6px;
  padding: 0 14px;
  font: 16px monospace;
  color: inherit;
  user-select: all;
}
ol {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2vw;
  margin: 24px 0;
  padding: 0;
  counter-reset: step;
}
li {
  counter-increment: step;
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 14px;
  font-size: 14px;
  color: var(--txt-muted);
}
li::before {
  content: counter(step, decimal-leading-zero);
  grid-row: span 2;
  color: var(--pri);
  font-weight: 700;
  font-size: 17px;
}
strong {
  font-size: 17px;
  color: var(--txt);
}
aside {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--txt-muted);
  border-top: 1px solid var(--bd);
  padding-top: 16px;
  margin-top: 20px;
  font-size: 14px;
}
svg {
  flex: none;
  color: var(--pri);
}
@media (min-width: 768px) and (prefers-reduced-motion: no-preference) {
  .handoff img {
    animation: focus-photo var(--motion-duration-scene) var(--motion-ease-out);
  }
  @keyframes focus-photo {
    from {
      transform: scale(1.035);
      opacity: 0.7;
    }
  }
}
@media (max-width: 800px) {
  .handoff {
    grid-template-columns: 1fr;
    border-radius: 18px;
  }
  img {
    grid-row: 1;
    min-height: 0;
    height: clamp(110px, 32vw, 190px);
    object-position: 65% 36%;
  }
  .instructions {
    padding: 20px;
  }
  p {
    font-size: 15px;
    margin: 12px 0 16px;
  }
  ol {
    grid-template-columns: 1fr;
    gap: 14px;
    margin: 18px 0;
  }
  li {
    grid-template-columns: 30px 1fr;
    column-gap: 8px;
  }
  aside {
    align-items: flex-start;
  }
}
</style>
