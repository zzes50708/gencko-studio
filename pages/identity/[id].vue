<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { waitForPrintReady } from '~/utils/print-readiness'
import { useRoute } from 'vue-router'
import { useHead, useLazyAsyncData, useSupabaseClient } from '#imports'
import { getCleanUrl } from '~/utils/image'
import { formatAnimalSex } from '~/utils/incubation-sex'

const route = useRoute()
const supabase = useSupabaseClient()
const identityId = String(route.params.id || '')
  .normalize('NFKC')
  .trim()
  .toUpperCase()

//[SEO] 透過 SSR 抓取電子身分證資料，確保分享連結能直接預覽
const identityRequest = useLazyAsyncData(`identity-${identityId}`, async (_nuxt, { signal }) => {
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(identityId)) return null
  const { data, error: fetchError } = await supabase
    .from('site_public_animals')
    .select('id,morph,gender_type,gender_value,birthday,species,image_url')
    .eq('id', identityId)
    .abortSignal(signal)
    .maybeSingle()

  if (fetchError) throw new Error('資料暫時無法載入，請重新嘗試')
  if (!data) return null

  return {
    ID: data.id,
    Morph: data.morph,
    GenderType: data.gender_type,
    GenderValue: data.gender_value,
    Birthday: data.birthday,
    Species: data.species,
    ImageURL: data.image_url
  }
})

const { data: item, pending, error, refresh } = identityRequest
useContentResponse(item, pending, error, identityRequest)

// 圖片來源先正規化，讓代理失敗時仍能直接載入原始來源
const getIdentityImageSource = (url) => {
  if (!url) return null

  let target = String(url).trim()
  const driveRegex = /file\/d\/([a-zA-Z0-9_-]+)\//
  const match = target.match(driveRegex)
  if (match && match[1]) target = 'https://drive.google.com/uc?id=' + match[1]

  if (target.includes('cdn.jsdelivr.net/gh/')) {
    target = target
      .replace('https://cdn.jsdelivr.net/gh/', 'https://raw.githubusercontent.com/')
      .replace('@main/', '/main/')
      .replace('@master/', '/master/')
  }

  return target
}

const imageState = ref('optimized')
watch(
  () => item.value?.ImageURL,
  () => {
    imageState.value = 'optimized'
  }
)
const identityImageEl = ref(null)

const originalImg = computed(() => {
  if (!item.value || !item.value.ImageURL) return null
  return getIdentityImageSource(item.value.ImageURL)
})

const displayImg = computed(() => {
  if (!originalImg.value) return null
  return getCleanUrl(originalImg.value, 1200)
})

const identityImageSrc = computed(() => {
  if (imageState.value === 'failed') return null
  if (imageState.value === 'fallback') return originalImg.value
  return displayImg.value
})

const handleImageError = () => {
  if (
    imageState.value === 'optimized' &&
    originalImg.value &&
    originalImg.value !== displayImg.value
  ) {
    imageState.value = 'fallback'
    return
  }

  imageState.value = 'failed'
}

onMounted(() => {
  const image = identityImageEl.value
  if (image?.complete && image.naturalWidth === 0) handleImageError()
})

// 性別格式化
const fmtSex = computed(() =>
  formatAnimalSex(item.value, { disclaimer: false, fallback: '未確認', detail: false })
)

// 動態生成 SEO 與社群分享卡片 (Open Graph)
const siteData = computed(() => {
  if (item.value) {
    const i = item.value
    const title = `${i.Morph}｜個體證書`
    const desc = `Gencko Studio 嚴選選育個體。ID: ${i.ID}，性別: ${fmtSex.value}，出生日: ${i.Birthday || '未登錄'}。查看已建檔的個體資料。`
    const img =
      displayImg.value ||
      'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
    const url = `https://www.genckobreeding.com/identity/${i.ID}`
    return { title, desc, img, url }
  }
  return {
    title: '個體證書',
    desc: 'Gencko Studio 個體證書查詢',
    img: 'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85',
    url: `https://www.genckobreeding.com/identity/${identityId}`
  }
})

useHead({
  bodyAttrs: { class: 'identity-print-page' },
  title: computed(() => siteData.value.title),
  meta: [
    { name: 'description', content: computed(() => siteData.value.desc) },
    { name: 'robots', content: 'noindex, nofollow' },
    {
      property: 'og:title',
      content: computed(
        () =>
          `${item.value ? item.value.Morph + '｜個體個體紀錄證書' : siteData.value.title} | Gencko Studio`
      )
    },
    { property: 'og:description', content: computed(() => siteData.value.desc) },
    { property: 'og:image', content: computed(() => siteData.value.img) },
    { property: 'og:url', content: computed(() => siteData.value.url) },
    { property: 'og:type', content: 'profile' },
    { name: 'twitter:card', content: 'summary_large_image' }
  ],
  link: [{ rel: 'canonical', href: computed(() => siteData.value.url) }]
})

const printBusy = ref(false)
const printStatus = ref('')
const printController = new AbortController()
onBeforeUnmount(() => printController.abort())
const triggerPrint = async () => {
  if (!import.meta.client || printBusy.value) return
  printBusy.value = true
  printStatus.value = '正在準備照片與字型…'
  const ready = await waitForPrintReady(
    () => (identityImageSrc.value ? identityImageEl.value : null),
    document.fonts.ready,
    printController.signal
  )
  if (printController.signal.aborted) return
  printBusy.value = false
  printStatus.value = ready ? '' : '照片或字型尚未載入完成，請稍後再試。'
  if (ready) window.print()
}
</script>

<template>
  <div class="site-document-page id-page-container">
    <div v-if="pending" class="status-msg" aria-busy="true">
      <p role="status">正在取得個體證書</p>
    </div>
    <div v-else-if="error || !item" class="status-msg err">
      <h1>無法顯示個體證書</h1>
      <p role="alert">{{ error?.message || '找不到此個體資料或已下架' }}</p>
      <button type="button" class="act-btn btn-app btn-app--secondary" @click="refresh()">
        重新載入
      </button>
      <TheBackButton fallback="/certificates" text="返回搜尋" />
    </div>
    <div v-else-if="item" class="id-content-wrap">
      <nav class="identity-navigation" aria-label="證書操作">
        <NuxtLink
          no-prefetch
          to="/certificates"
          class="certificate-back btn-app btn-app--ghost btn-app--sm"
        >
          ← 個體證書
        </NuxtLink>
        <button
          type="button"
          class="act-btn btn-app btn-app--secondary"
          :disabled="printBusy"
          :aria-busy="printBusy"
          aria-label="儲存個體證書為 PDF"
          aria-describedby="identity-print-hint"
          @click="triggerPrint"
        >
          {{ printBusy ? '準備列印中' : '儲存證書 PDF' }}
          <span aria-hidden="true">↗</span>
        </button>
      </nav>
      <p class="print-notice" v-if="printStatus" role="status">{{ printStatus }}</p>
      <article
        class="identity-certificate id-card print-target"
        data-phase3-surface="identity"
        :class="{
          'extended-record':
            item.ID?.length > 24 || item.Morph?.length > 90 || item.Species?.length > 60
        }"
        aria-labelledby="identity-title"
      >
        <header class="certificate-header">
          <div class="certificate-title">
            <p>GENCKO　/　INDIVIDUAL RECORD</p>
            <h1 id="identity-title">個體紀錄證書</h1>
          </div>

          <div class="certificate-registration">
            <span>個體編號　/　ID</span>
            <strong>{{ item.ID }}</strong>
          </div>
        </header>
        <div class="certificate-record-body">
          <figure class="card-photo-box">
            <img
              v-if="identityImageSrc"
              ref="identityImageEl"
              :src="identityImageSrc"
              :alt="`${item.Morph} 個體 ${item.ID} 照片`"
              loading="eager"
              fetchpriority="high"
              decoding="async"
              @error="handleImageError"
            />
            <div v-else class="no-img">暫無照片</div>
            <figcaption>
              <span>個體照片　/　PORTRAIT</span>
              <span>{{ item.ID }}</span>
            </figcaption>
          </figure>
          <section class="certificate-profile" aria-label="個體資料">
            <div class="certificate-morph-heading">
              <span>品系 / MORPH</span>
              <h2 class="certificate-morph">{{ item.Morph || '尚未登錄品系' }}</h2>
            </div>
            <dl class="info-grid">
              <div>
                <dt>
                  物種
                  <span>SPECIES</span>
                </dt>
                <dd>{{ item.Species || '未登錄' }}</dd>
              </div>
              <div>
                <dt>
                  性別紀錄
                  <span>SEX RECORD</span>
                </dt>
                <dd>{{ fmtSex }}</dd>
              </div>
              <div>
                <dt>
                  出生日
                  <span>DATE OF BIRTH</span>
                </dt>
                <dd>{{ item.Birthday || '未登錄' }}</dd>
              </div>
            </dl>
          </section>
        </div>
        <footer class="certificate-footer">
          <svg
            class="certificate-seal"
            viewBox="-50 -50 100 100"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <circle r="47" stroke-width=".7" />
            <circle r="43" stroke-dasharray="1 2" stroke-width="3" />
            <ellipse
              v-for="i in 18"
              :key="i"
              rx="24"
              ry="38"
              stroke-width=".55"
              :transform="'rotate(' + i * 10 + ')'"
            />
            <path
              d="M0 -17C-27 0 27 0 0 17M0 -17C27 0 -27 0 0 17M-6 -10H6M-6 10H6"
              stroke-width="2"
            />
          </svg>
          <div class="certificate-issuer">
            <strong>GENCKO STUDIO</strong>
            <span>個體紀錄存檔</span>
          </div>
          <p>品系、性別與出生日 依目前建檔資料呈現。</p>
        </footer>
      </article>
      <div class="id-actions">
        <NuxtLink no-prefetch class="btn-app btn-app--secondary" to="/profile">我的專區 ↗</NuxtLink>
        <p id="identity-print-hint" class="id-hint">
          儲存時請在列印面板選擇「另存為 PDF」，使用 A4 直式。
        </p>
      </div>
    </div>
  </div>
</template>
<style scoped>
.id-page-container {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  --pad: clamp(12px, 1.3vw, 22px);
  padding-block: clamp(8px, 1vw, 16px) 20px;
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.status-msg {
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: clamp(20px, 3vw, 44px) var(--pad);
  background: var(--soft);
  border-radius: 22px;
}
.id-page-container :is(a, button) {
  scroll-margin-block: 88px;
}
.status-msg :is(h1, p) {
  margin: 0;
}
.status-msg :deep(.nav-action-row) {
  justify-content: center;
  margin: 0;
}
.print-notice {
  margin: 0 0 10px;
  color: var(--txt);
}
.identity-navigation,
.certificate-header,
.certificate-footer,
.id-actions,
.info-grid > div,
.card-photo-box figcaption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.identity-navigation,
.id-actions {
  flex-wrap: wrap;
}
.identity-navigation {
  margin-bottom: 16px;
}
#main-content .id-page-container .identity-certificate {
  display: block;
  width: 100%;
  max-width: none;
  padding: 0;
  margin: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
  border-radius: 0;
  color: var(--txt);
}
.id-page-container .certificate-header {
  position: relative;
  min-height: 0;
  border-block: 1px solid var(--bd);
  padding-block: 10px;
}
.id-page-container .certificate-title {
  padding: 0;
}
.certificate-title p,
.certificate-registration span,
.certificate-morph-heading span,
.certificate-issuer strong {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.certificate-title h1 {
  margin: 6px 0 0;
}
.certificate-registration {
  display: grid;
  text-align: right;
  min-width: 0;
  max-width: 48%;
}
.id-page-container .certificate-registration strong {
  font: 700 clamp(26px, 2.6vw, 46px)/1.25 var(--font-body-zh);
  font-variant-numeric: tabular-nums;
  text-shadow: none;
  letter-spacing: 0.02em;
}
.id-page-container .certificate-record-body {
  display: grid;
  grid-template-columns: minmax(0, 44fr) minmax(0, 56fr);
  align-items: stretch;
  gap: clamp(20px, 2.3vw, 44px);
  padding: var(--pad) 0;
}
.card-photo-box {
  margin: 0;
  min-width: 0;
  position: relative;
}
.card-photo-box img,
.no-img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: contain;
  background: var(--soft);
  border-radius: 22px;
}
.no-img {
  display: grid;
  place-items: center;
  color: var(--txt-muted);
}
.card-photo-box figcaption {
  font: 600 12px/1.6 var(--font-body-zh);
  letter-spacing: 0.08em;
  color: var(--txt-muted);
  margin-top: 10px;
}
.certificate-profile {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.certificate-morph-heading {
  padding: var(--pad);
  background: var(--soft);
  border-radius: 20px;
}
.certificate-morph {
  font: 700 clamp(27px, 2.65vw, 50px)/1.45 var(--font-heading-zh);
  margin: 6px 0 0;
  text-wrap: balance;
}
.id-page-container .info-grid {
  display: block;
  margin: 4px 0 0;
  padding: 0;
}
.info-grid > div {
  padding: clamp(9px, 0.85vw, 16px) 0;
  border-bottom: 1px solid var(--bd);
}
.info-grid dt {
  font-weight: 650;
  flex: none;
}
.info-grid dt span {
  display: block;
  font-size: 11px;
  letter-spacing: 0.09em;
  color: var(--txt-muted);
}
.info-grid dd {
  margin: 0;
  text-align: right;
  font-size: clamp(20px, 1.55vw, 32px);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.id-page-container .certificate-footer {
  margin: 0;
  padding: 10px 0;
  border-top: 1px solid var(--bd);
  text-align: left;
  cursor: auto;
  color: var(--txt);
}
.id-page-container .certificate-footer .certificate-seal {
  display: block;
  position: static;
  transform: none;
  width: 56px;
  flex: none;
  color: var(--pri);
  filter: none;
}
.certificate-issuer {
  display: grid;
  margin-right: auto;
}
.certificate-issuer strong {
  font-size: 16px;
}
.certificate-footer p,
.id-hint {
  font-size: 14px;
  color: var(--txt-muted);
  margin: 0;
}
.id-actions {
  padding: 10px var(--pad);
  border-radius: 18px;
  background: var(--soft);
  flex-direction: row-reverse;
}
@media screen {
  .card-photo-box img,
  .no-img {
    height: clamp(278px, 40svh, 490px);
    aspect-ratio: auto;
    border-radius: 16px;
  }
  .card-photo-box figcaption {
    margin-top: 5px;
    gap: 6px;
  }
  .card-photo-box figcaption span:first-child {
    flex: none;
  }
  .card-photo-box figcaption span:last-child {
    text-align: right;
  }
  .certificate-morph-heading {
    background: linear-gradient(105deg, var(--tint), var(--soft));
    border-radius: 14px;
  }
  .certificate-morph {
    margin-top: 2px;
    font-size: clamp(24px, 2.2vw, 40px);
    line-height: 1.35;
  }
  .info-grid > div:last-child {
    border-bottom: 0;
  }
  .id-page-container .certificate-profile {
    justify-content: flex-start;
  }
  .id-page-container .info-grid {
    display: grid;
    flex: 1;
    grid-template-rows: repeat(3, auto);
  }
  .id-page-container .info-grid > div {
    min-width: 0;
  }
  .info-grid dd {
    min-width: 0;
  }
  .id-actions {
    gap: 8px;
  }
}
@media screen and (max-width: 767px) {
  .card-photo-box img,
  .no-img {
    height: clamp(168px, 56vw, 290px);
  }
  .card-photo-box figcaption {
    letter-spacing: 0.02em;
  }
  .id-page-container .certificate-title h1 {
    margin-top: 0;
  }
  .certificate-morph-heading {
    padding: 8px 12px;
  }
  .info-grid > div {
    padding: 6px 0;
    gap: 8px;
  }
  .info-grid dt {
    line-height: 1.4;
  }
  .identity-navigation {
    gap: 6px;
  }
  .identity-navigation .btn-app {
    font-size: 14px;
    padding-inline: 12px;
  }
  .id-page-container .certificate-header {
    display: block;
    padding: 7px 0;
  }
  .certificate-registration {
    display: flex;
    gap: 12px;
    justify-content: space-between;
    align-items: center;
    max-width: none;
  }
  .certificate-registration span {
    flex: none;
  }
  .id-page-container .certificate-registration strong {
    font-size: 20px;
  }
  .id-page-container .certificate-record-body {
    grid-template-columns: minmax(0, 1fr);
    gap: 9px;
  }
  .id-page-container .info-grid {
    margin-top: 0;
  }
  .info-grid dd {
    font-size: 18px;
  }
  .id-page-container .certificate-footer {
    flex-wrap: wrap;
    gap: 4px 12px;
  }
  .id-page-container .certificate-footer .certificate-seal {
    width: 42px;
  }
  .certificate-footer p {
    flex-basis: 100%;
  }
  .id-actions {
    flex-direction: column-reverse;
    align-items: start;
  }
}
@media screen and (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .id-page-container .certificate-footer .certificate-seal {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .id-page-container .certificate-footer:hover .certificate-seal {
    transform: rotate(15deg);
  }
}
@media print {
  /* 長編號與多行資料預留續頁空間，保留原 A4 紙張及所有欄位。 */
  .extended-record .card-photo-box img,
  .extended-record .no-img {
    height: 79mm;
  }
  .id-page-container .extended-record .certificate-registration strong {
    font-size: 18px;
  }
  .extended-record .certificate-morph {
    font-size: 17px;
    text-wrap: wrap;
    orphans: 3;
    widows: 3;
  }
  .extended-record .info-grid dd {
    font-size: 16px;
  }
  .certificate-header,
  .card-photo-box,
  .certificate-footer,
  .info-grid > div {
    break-inside: avoid;
  }
  .certificate-footer,
  .info-grid > div:last-child {
    break-before: avoid;
  }
  .card-photo-box figcaption span:first-child {
    flex: none;
  }
  .card-photo-box figcaption span:last-child {
    text-align: right;
  }
  .identity-navigation,
  .id-actions,
  .print-notice,
  .status-msg {
    display: none !important;
  }
  #main-content .id-page-container {
    --txt: #251f1c;
    --txt-muted: #59534c;
    --pri: #a63b13;
    --bd: #d7c9bc;
    --soft: #f6f3ee;
    padding: 0 !important;
    margin: 0 !important;
    max-width: none !important;
    width: 100% !important;
    animation: none !important;
    transform: none !important;
  }
  #main-content .id-page-container .identity-certificate {
    padding: 11mm;
    border: 1px solid var(--bd);
    border-top: 2mm solid var(--pri);
    break-inside: avoid;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .id-page-container .certificate-header {
    border: 0;
    padding: 0 0 7mm;
  }
  .id-page-container .certificate-record-body {
    display: block;
    padding: 0;
  }
  .card-photo-box img,
  .no-img {
    height: 114mm;
    border-radius: 0;
    object-fit: contain;
  }
  .card-photo-box figcaption {
    margin: 2mm 0 5mm;
  }
  .certificate-morph-heading {
    padding: 3mm 5mm;
    border-radius: 0;
  }
  .certificate-morph {
    font-size: 20px;
    margin: 0;
  }
  .id-page-container .info-grid {
    margin: 0;
  }
  .info-grid > div {
    padding: 3.5mm 0;
  }
  .info-grid dd {
    font-size: 18px;
  }
  .info-grid dt span {
    display: inline;
    margin-left: 3mm;
  }
  .id-page-container .certificate-footer {
    border: 0;
    padding: 5mm 0 0;
  }
  .certificate-footer p {
    max-width: 48%;
    text-align: right;
  }
  :global(body.identity-print-page .cont > :not(main)),
  :global(body.identity-print-page .skip-to-content),
  :global(body.identity-print-page #nuxt-devtools-container) {
    display: none !important;
  }
  :global(html:has(body.identity-print-page)) {
    padding: 0 !important;
    min-height: 0 !important;
  }
  :global(body.identity-print-page) {
    page: gencko-certificate;
    min-height: 0 !important;
  }
  :global(body.identity-print-page),
  :global(body.identity-print-page .cont),
  :global(body.identity-print-page #main-content) {
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
    color: #111;
  }
}
@page gencko-certificate {
  size: A4 portrait;
  margin: 12mm;
}
:global(body.identity-print-page .floating-inquire-btn) {
  display: none;
}
</style>
