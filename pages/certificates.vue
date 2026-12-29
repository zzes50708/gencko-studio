<script setup>
import { getBreadcrumb, getBreadcrumbForPath } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { SOCIAL_LINKS } from '~/utils/site-constants'
import { signalInvalidField } from '~/utils/field-feedback'
import { ref } from 'vue'

const certificateId = ref('')
const certificateField = ref(null)
const searchError = ref('')
const navigating = ref(false)
const ready = ref(false)
const nuxtApp = useNuxtApp()

// 僅在查詢來源的歷史項目記錄座標，不保存輸入內容或個體編號。
onBeforeRouteLeave((to, from) => {
  if (from.path !== '/certificates' || !to.path.startsWith('/identity/')) return
  const entry = window.history.state
  if (entry?.current !== from.fullPath) return
  try {
    window.history.replaceState({ ...entry, certificateLookupY: window.scrollY }, '')
  } catch {
    // 瀏覽器限制歷史寫入時仍可正常開啟證書。
  }
})

onMounted(() => {
  ready.value = true
  const entry = window.history.state
  if (
    !nuxtApp.isHydrating &&
    entry?.forward?.startsWith('/identity/') &&
    Number.isFinite(entry.certificateLookupY)
  ) {
    window.scrollTo({ top: entry.certificateLookupY, behavior: 'instant' })
  }
})
useHead({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(getBreadcrumb(getBreadcrumbForPath('/certificates')))
    }
  ],
  title: '個體證書',
  meta: [{ name: 'description', content: '以個體 ID 查詢 Gencko Studio 的個體紀錄證書。' }],
  link: [{ rel: 'canonical', href: 'https://www.genckobreeding.com/certificates' }]
})
const track = useAnalytics()
const openCertificate = async () => {
  if (navigating.value) return
  const id = certificateId.value.normalize('NFKC').trim().toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(id)) {
    searchError.value = '請輸入完整個體 ID，例如 S-53518。'
    signalInvalidField(certificateField.value)
    return
  }
  searchError.value = ''
  navigating.value = true
  track('certificate_search', { surface: 'certificates' })
  try {
    await navigateTo(`/identity/${encodeURIComponent(id)}`)
  } catch {
    searchError.value = '暫時無法開啟證書，請再試一次。'
  } finally {
    navigating.value = false
  }
}
</script>
<template>
  <section
    class="site-document-page certificate-search-page"
    aria-labelledby="certificate-search-title"
  >
    <header>
      <p class="archive-label">GENCKO　/　INDIVIDUAL ARCHIVE</p>
      <h1 id="certificate-search-title">個體證書</h1>
    </header>
    <div class="lookup">
      <div class="lookup-copy">
        <h2>查詢個體紀錄</h2>
        <p>輸入完整編號，查看這隻守宮的照片、品系與繁育紀錄。</p>
        <form
          aria-label="查詢個體紀錄"
          :aria-busy="navigating"
          class="lookup-form"
          @submit.prevent="openCertificate"
        >
          <label for="certificate-id">個體 ID</label>
          <div
            class="certificate-search-field ui-field-group"
            :class="{ 'is-invalid': Boolean(searchError) }"
          >
            <input
              id="certificate-id"
              ref="certificateField"
              v-model="certificateId"
              type="search"
              enterkeyhint="search"
              maxlength="64"
              placeholder="輸入個體 ID"
              autocomplete="off"
              autocapitalize="characters"
              :spellcheck="false"
              :aria-invalid="Boolean(searchError)"
              :aria-describedby="
                searchError ? 'certificate-id-hint certificate-search-error' : 'certificate-id-hint'
              "
              :disabled="!ready || navigating"
              @input="searchError = ''"
            />
            <button
              class="btn-app btn-app--primary"
              type="submit"
              :disabled="!ready || navigating"
              aria-label="搜尋個體證書"
            >
              <span>{{ navigating ? '開啟中' : '查詢' }}</span>
              <span aria-hidden="true">↗</span>
            </button>
          </div>
          <p id="certificate-id-hint" class="certificate-id-hint">
            例如
            <strong>S-53518</strong>
            。請保留編號中的連字號，英文字母不分大小寫。
          </p>
          <p id="certificate-search-error" class="certificate-search-error" role="alert">
            {{ searchError }}
          </p>
        </form>
      </div>
      <figure class="sample">
        <div class="specimen">
          <img src="/previews/identity-card.png" alt="紅鑽石豹紋守宮的個體照片" />
        </div>
        <figcaption>
          <span class="archive-label">證書範例</span>
          <div class="serial">
            <span>個體 ID</span>
            <strong>S-98305</strong>
          </div>
          <dl>
            <div>
              <dt>物種</dt>
              <dd>豹紋守宮</dd>
            </div>
            <div>
              <dt>品系</dt>
              <dd>紅鑽石</dd>
            </div>
            <div>
              <dt>性別</dt>
              <dd>母</dd>
            </div>
            <div>
              <dt>出生日期</dt>
              <dd>2025-06-05</dd>
            </div>
          </dl>
        </figcaption>
      </figure>
    </div>
    <section class="help" aria-labelledby="certificate-help">
      <h2 id="certificate-help">在哪裡找個體 ID？</h2>
      <NuxtLink no-prefetch class="ui-card" to="/shop">
        <strong>
          商品詳情頁
          <span aria-hidden="true">↗</span>
        </strong>
        <p>在商城開啟個體照片，查看詳情頁上的編號。</p>
      </NuxtLink>
      <div>
        <strong>交接紀錄</strong>
        <p>查看交接時收到的資料，核對照片與個體編號。</p>
      </div>
      <a class="ui-card" :href="SOCIAL_LINKS.line" target="_blank" rel="noopener noreferrer">
        <strong>
          詢問工作室
          <span aria-hidden="true">↗</span>
        </strong>
        <p>找不到編號時，可透過 LINE 聯絡我們。</p>
      </a>
    </section>
  </section>
</template>
<style scoped>
.certificate-search-page {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  --tint: color-mix(in srgb, var(--pri) 9%, var(--bg-dark));
  padding-top: var(--site-page-top-space);
  color: var(--txt);
  line-height: 1.7;
  overflow-wrap: anywhere;
  width: 100%;
  max-width: none;
  margin: 0;
}
header {
  display: flex;
  flex-direction: row-reverse;
  justify-content: space-between;
  align-items: center;
  gap: var(--site-stack-gap);
  min-height: var(--site-page-heading-height);
}
.archive-label {
  font: 700 12px/1.6 var(--font-body-zh);
  color: var(--pri);
  letter-spacing: 0.13em;
  margin: 0;
}
.lookup {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(16px, 3vw, 48px);
  margin-block: var(--site-stack-gap) var(--site-section-space);
  background: linear-gradient(110deg, var(--tint), var(--soft) 60%);
  padding: var(--site-card-pad);
  border-radius: 20px;
}
.lookup-copy {
  padding-inline: var(--site-section-pad);
}
.lookup-form :is(input, button),
.help a {
  scroll-margin-block: 88px 104px;
}
.lookup-form :focus-visible,
.help a:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 3px;
}
.certificate-id-hint strong {
  color: var(--txt);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.lookup-copy,
.lookup-form,
.sample,
.sample figcaption {
  min-width: 0;
}
.lookup h2,
.help h2 {
  margin: 0;
  font: 700 clamp(20px, 1.65vw, 28px)/1.4 var(--font-heading-zh);
}
.lookup-copy > p,
.help p,
.certificate-id-hint,
dt {
  color: var(--txt-muted);
  margin: 4px 0 0;
}
.lookup-form {
  margin-top: var(--site-section-space);
}
.lookup-form label {
  font-weight: 700;
}
#main-content .lookup-form .certificate-search-field {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 6px 6px 18px;
  background: var(--bg-dark);
  border: 1px solid var(--bd);
  border-radius: 32px;
  margin-top: 4px;
}
#main-content .lookup-form .certificate-search-field:focus-within {
  border-color: var(--pri);
}
#main-content .lookup-form input {
  min-width: 0;
  width: 0;
  flex: 1;
  color: var(--txt);
  letter-spacing: 0.04em;
  font: inherit;
  font-size: max(16px, 1em);
  background: transparent;
  border: 0;
  box-shadow: none;
  padding: 8px 0;
}
.lookup-form button {
  flex: none;
}
.certificate-id-hint,
.certificate-search-error {
  font-size: 14px;
}
.certificate-search-error {
  color: var(--pri);
  margin: 6px 0 0;
}
.certificate-search-error:empty {
  display: none;
}
.sample {
  margin: 0;
  display: grid;
  grid-template-columns: minmax(0, 46%) minmax(0, 1fr);
  background: var(--card-bg-solid);
  border-radius: 20px;
  overflow: hidden;
  box-shadow: 0 12px 32px rgb(64 39 12 / 0.09);
}
.specimen {
  container-type: size;
  position: relative;
  overflow: hidden;
}
.specimen img {
  position: absolute;
  /* 範例圖左側是照片。窄幅時保留頭部，避免帶入右側已另列的證書文字。 */
  left: min(0px, 100cqw - 80cqh);
  top: 0;
  width: 223%;
  max-width: none;
  height: 100%;
  object-fit: cover;
  object-position: left 12%;
}
.sample figcaption {
  padding: var(--site-card-pad);
}
.serial {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 8px;
  border-block: 1px solid var(--bd);
  padding-block: var(--site-stack-gap);
  margin-block: var(--site-stack-gap);
  font-size: 14px;
}
.serial strong {
  font: 750 clamp(22px, 2vw, 34px)/1.1 var(--font-body-zh);
  letter-spacing: 0.025em;
}
dl {
  margin: 0;
  display: grid;
  gap: 4px;
}
dl > div {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  font-size: 14px;
}
dt,
dd {
  margin: 0;
}
dd {
  font-weight: 650;
}
.help {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--site-grid-gap);
}
.help h2 {
  grid-column: 1/-1;
}
.help > :is(a, div) {
  padding: var(--site-card-pad);
  border-radius: 18px;
  background: var(--soft);
  color: inherit;
  text-decoration: none;
  box-shadow: none;
  border: none;
}
.help strong {
  display: flex;
  justify-content: space-between;
  font-size: 17px;
}
.help strong span {
  color: var(--pri);
}
.help p {
  font-size: 15px;
}
@media (max-width: 879px) {
  .lookup {
    grid-template-columns: 1fr;
    gap: var(--site-grid-gap);
  }
  .lookup-copy {
    padding: 0;
  }
  .sample {
    grid-template-columns: minmax(0, 42%) minmax(0, 1fr);
  }
}
@media (max-width: 767px) {
  .help {
    grid-template-columns: 1fr;
  }
  .help > :is(a, div) {
    border-radius: 12px;
  }
  .help strong {
    font-size: 16px;
  }
  .help p {
    margin-top: 2px;
    line-height: 1.5;
  }
}
@media (max-width: 540px) {
  header {
    flex-direction: column;
    align-items: start;
    gap: 0;
  }
  .lookup {
    background: none;
    padding: 0;
  }
  .lookup-copy {
    background: var(--tint);
    border-radius: 16px;
    padding: var(--site-card-pad);
  }
  .lookup-copy > p,
  .certificate-id-hint,
  .certificate-search-error {
    line-height: 1.5;
  }
  .sample {
    border-radius: 16px;
    background: var(--soft);
    box-shadow: none;
  }
  .serial {
    margin-block: 4px;
    padding-block: 4px;
  }
  .serial strong {
    font-size: 21px;
  }
  dl > div {
    line-height: 1.45;
    font-size: 13px;
  }
  .lookup-form button {
    padding-inline: 12px;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .specimen img,
  .help span {
    transition: transform var(--ui-settle) var(--ui-spring);
    transform-origin: 22% center;
  }
  .sample:hover img {
    transform: scale(1.05);
  }
  .help a:hover span {
    transform: translate(2px, -2px);
  }
}
</style>
