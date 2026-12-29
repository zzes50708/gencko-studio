<script setup lang="ts">
import EditionSurface from '~/components/home/EditionSurface.vue'
import { useHead } from '#imports'
import {
  guideArticle,
  getBreadcrumb,
  getBreadcrumbForPath,
  getWebPage,
  GECKO_TAXONS
} from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { absUrl, STARTER_SPECIES_ID, STARTER_SPECIES_PATH } from '~/utils/site-constants'

// 原生焦點只保證核取方塊可見，鍵盤操作還需要看清整張用品標籤。
function revealSupply(event: FocusEvent) {
  const input = event.target
  if (
    !(input instanceof HTMLInputElement) ||
    !input.matches('input[type="checkbox"]:focus-visible')
  )
    return
  input.labels?.[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

const title = '守宮新手｜第一次養守宮，該從哪開始'
const description = '第一次養守宮，先選定物種、試運轉飼養箱，再確認餵食與就醫安排。'
const pageUrl = absUrl('/start-here')
const steps = [
  {
    title: '選定物種',
    done: '能比較濕度、餌料與活動需求，選定適合自己照護條件的物種。'
  },
  {
    title: '備妥並試運轉環境',
    done: '用品齊備，空箱試運轉後可穩定維持所選物種需要的冷熱區與濕度。'
  },
  {
    title: '確認照護與就醫準備',
    done: '知道到家後的安置、餵食與觀察安排，也已確認可收診的院所。'
  }
]

useSeoMeta({
  title,
  description,
  ogTitle: title,
  ogDescription: description,
  ogUrl: pageUrl,
  ogImage: absUrl('/images/home-gecko.webp')
})
useHead({
  link: [{ rel: 'canonical', href: pageUrl }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(
        getWebPage({
          url: pageUrl,
          name: title,
          about: GECKO_TAXONS,
          mainEntity: guideArticle(pageUrl, '守宮新手入門', description, steps),
          hasPart: {
            '@type': 'WebPageElement',
            url: absUrl(STARTER_SPECIES_PATH),
            name: '豹紋守宮與肥尾守宮比較'
          }
        })
      )
    },
    {
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(getBreadcrumb(getBreadcrumbForPath('/start-here')))
    }
  ]
})
</script>

<template>
  <EditionSurface class="first-gecko">
    <header class="welcome">
      <div class="welcome-copy">
        <h1>守宮新手入門</h1>
        <p>{{ description }}</p>
        <NuxtLink no-prefetch class="btn-app btn-app--primary" to="/qs">
          開始飼養前自我評估
        </NuxtLink>
      </div>
      <img
        src="/images/home-gecko.webp"
        alt="橘色豹紋守宮的背部與尾部"
        width="940"
        height="940"
        fetchpriority="high"
      />
      <ol aria-label="飼養準備三步">
        <li v-for="(step, i) in steps" :key="step.title">
          <span aria-hidden="true">0{{ i + 1 }}</span>
          <div>
            <h2>{{ step.title }}</h2>
            <p>
              <strong class="sr-only">完成標準</strong>
              {{ step.done }}
            </p>
          </div>
        </li>
      </ol>
    </header>
    <section
      :id="STARTER_SPECIES_ID"
      class="stage"
      aria-labelledby="starter-species-title"
      tabindex="-1"
    >
      <h2 id="starter-species-title">
        <span aria-hidden="true">01</span>
        豹紋守宮與肥尾守宮比較
      </h2>
      <ContentStarterSpeciesComparison />
    </section>
    <section
      id="starter-checklist"
      class="stage setup"
      aria-labelledby="starter-environment-title"
      tabindex="-1"
    >
      <h2 id="starter-environment-title">
        <span aria-hidden="true">02</span>
        環境準備與試運轉
      </h2>
      <div class="setup-grid section-arrival" @focusin="revealSupply">
        <div class="tank">
          <figure>
            <img
              src="/images/care/habitat-overview.webp"
              loading="lazy"
              width="1200"
              height="800"
              alt="飼養箱、躲避處、水盆與溫控設備配置示意"
            />
            <figcaption>飼養箱配置示意</figcaption>
          </figure>
          <h3>先空箱試運轉</h3>
          <p>
            先設好溫控器、冷熱區與躲避處，空箱試運轉並實測溫度與濕度。數值穩定且符合所選物種需求後，再安排接回。
          </p>
          <NuxtLink no-prefetch to="/care" class="btn-app btn-app--secondary">
            查看飼養指南 ↗
          </NuxtLink>
        </div>
        <ContentPreparationChecklist />
      </div>
    </section>
    <section id="starter-paths" class="stage" aria-labelledby="starter-care-title" tabindex="-1">
      <h2 id="starter-care-title">
        <span aria-hidden="true">03</span>
        照護與就醫準備
      </h2>
      <div class="routes section-arrival">
        <article>
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <path d="M5 30 32 7l27 23M12 25v31h40V25M24 56V38a8 8 0 0 1 16 0v18" />
          </svg>
          <div>
            <h3>到家後，先讓牠安頓</h3>
            <p>
              到家先安置，適應與餵食安排依個體交接說明。先確認活餌來源，並預留長期照護及就醫預算。
            </p>
            <NuxtLink no-prefetch to="/health" class="btn-app btn-app--text">
              查看健康評估 ↗
            </NuxtLink>
          </div>
        </article>
        <article>
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <path
              d="M52 24Q52 37 32 57Q12 37 12 24a20 20 0 1 1 40 0ZM24 24h16M32 16v16M12 48Q-6 60 32 60T52 48"
            />
          </svg>
          <div>
            <h3>先查好能收診的院所</h3>
            <p>查好可收診的爬蟲獸醫、聯絡方式與就醫路線，並確認何時應求助。</p>
            <NuxtLink no-prefetch to="/hospital" class="btn-app btn-app--text">
              查詢特寵醫院 ↗
            </NuxtLink>
          </div>
        </article>
      </div>
      <aside class="last-check section-arrival">
        <img alt="" src="/images/guide/hero-gecko.webp" loading="lazy" />
        <div>
          <h3>接回之前，還缺哪一步？</h3>
          <p>用 18 道題檢視時間、預算與照護安排。</p>
        </div>
        <NuxtLink no-prefetch to="/qs" class="btn-app btn-app--primary">
          開始飼養前自我評估
        </NuxtLink>
      </aside>
    </section>
  </EditionSurface>
</template>
<style scoped>
#main-content .first-gecko.site-document-page {
  padding-block: 0 !important;
  --inset: var(--site-content-gutter);
  --rhythm: calc(var(--site-section-space) + var(--site-section-pad));
  color: var(--txt);
}
.first-gecko p {
  line-height: 1.7;
  margin: 6px 0 0;
  color: var(--txt-muted);
  text-wrap: pretty;
}
.welcome {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--site-grid-gap) var(--inset);
  padding-top: var(--site-page-top-space);
}
.welcome-copy {
  align-self: center;
}
#main-content .welcome h1 {
  font-size: var(--site-page-title-size) !important;
  line-height: var(--site-page-title-line);
  margin: 0 !important;
  font-weight: 800;
}
.welcome-copy p {
  font-size: clamp(1rem, 1.1vw, 1.2rem);
  max-width: 26em;
  margin: 10px 0 14px;
  text-wrap: balance;
}
.welcome > img {
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: clamp(180px, 13vw, 224px);
  object-fit: cover;
  object-position: 50% 26%;
  border-radius: 18px;
}
.welcome ol {
  grid-column: 1/-1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
  margin: 0;
  padding: var(--site-section-pad) 0;
  border-block: 1px solid var(--bd);
}
.welcome li {
  padding-inline: var(--site-card-pad);
}
.welcome li:first-child {
  padding-left: 0;
}
.welcome li + li {
  border-left: 1px solid var(--bd);
}
.welcome li,
.stage > h2 {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.welcome li > span,
.stage h2 > span {
  font:
    italic 1.25em/1 Georgia,
    serif;
  color: var(--lens-ink);
}
.welcome li > span {
  white-space: nowrap;
  font-size: 1.55rem;
  color: var(--lens-ink);
}
.welcome h2,
.first-gecko h3 {
  font: 700 clamp(1.05rem, 1.15vw, 1.35rem)/1.4 var(--font-body-zh);
  margin: 0;
  color: inherit;
}
.welcome li p {
  color: var(--txt-muted);
  font-size: 0.94rem;
}
#main-content .first-gecko .stage {
  padding-block: var(--rhythm);
  margin-block: 0;
  scroll-margin-top: calc(var(--site-nav-height, 64px) + 8px);
}
.stage:focus-visible {
  outline: 2px solid var(--pri);
}
.stage > h2 {
  margin: 0 0 var(--site-grid-gap);
  font: 800 clamp(1.25rem, 1.8vw, 2rem)/1.35 var(--font-heading-zh);
}
/* 僅調整新手頁內的比較卡，保留共用元件的表格語意與圖片互動。 */
.stage :deep(.dossiers) {
  gap: var(--site-grid-gap);
}
.stage :deep(.identity) {
  grid-template-columns: min(34%, 240px) minmax(0, 1fr);
  gap: var(--site-card-pad);
}
.stage :deep(.identity > div) {
  min-width: 0;
  padding: 10px 10px 10px 0;
  overflow-wrap: anywhere;
}
.stage :deep(.identity img) {
  aspect-ratio: 1;
  object-fit: contain;
}
.stage :deep(.dossiers dl) {
  padding: var(--site-card-pad);
  row-gap: 10px;
}
.stage :deep(table) {
  margin-top: var(--site-grid-gap);
}
.stage :deep(td),
.stage :deep(th) {
  padding-block: 10px;
}
.setup {
  background: var(--lens-well);
  margin-inline: calc(-1 * var(--inset));
  padding-inline: var(--inset);
}
.setup-grid {
  display: grid;
  grid-template-columns: 34% minmax(0, 1fr);
  gap: var(--rhythm);
  align-items: center;
}
#main-content .setup :deep(.kit) {
  padding: var(--site-card-pad);
}
.setup :deep(.supplies label) {
  scroll-margin-block: calc(var(--site-nav-height, 64px) + env(safe-area-inset-top, 0px) + 12px)
    12px;
  gap: 4px;
  padding-block: 9px;
  min-height: 44px;
}
.setup :deep(fieldset),
.setup :deep(.kit p) {
  margin-top: var(--site-stack-gap);
}
.tank figure {
  position: relative;
  margin: 0 0 10px;
}
.tank img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1.9;
  object-fit: contain;
  background: #f8f7f4;
  border-radius: 14px;
}
.tank figcaption {
  position: absolute;
  left: 14px;
  bottom: 10px;
  font-size: 0.8rem;
  color: #64594f;
}
.tank a {
  margin-top: 14px;
}
.routes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--site-grid-gap);
  margin-bottom: var(--site-grid-gap);
}
.routes article {
  display: flex;
  gap: var(--site-grid-gap);
  padding: var(--site-card-pad);
  background: var(--card-bg-solid);
  border-radius: 18px;
  box-shadow: var(--paper-shadow);
}
.routes article > div {
  display: flex;
  flex-direction: column;
  align-items: start;
}
.routes p {
  flex: 1;
  margin-bottom: 6px;
}
.routes svg {
  width: clamp(36px, 3vw, 54px);
  height: fit-content;
  flex: none;
  stroke: var(--lens-ink);
  stroke-width: 2;
  fill: none;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.last-check {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  align-items: center;
  padding: var(--site-card-pad);
  border-radius: 18px;
  position: relative;
  isolation: isolate;
  overflow: hidden;

  background: var(--lens-well);
  color: var(--txt);
}
.last-check img {
  width: min(20%, 210px);
  border-radius: 16px;
  aspect-ratio: 1.9;
  object-fit: cover;
}
.last-check div {
  flex: 1;
}
.last-check h3 {
  font: 700 clamp(1.2rem, 1.6vw, 1.7rem)/1.35 var(--font-heading-zh);
}
.last-check p {
  color: var(--txt-muted);
}
@media (max-width: 960px) {
  .setup-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .tank figure {
    float: left;
    width: 40%;
    margin: 0 18px 0 0;
  }
  .stage :deep(.identity) {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
  .stage :deep(.identity > div) {
    padding: 10px 4px;
  }
  .stage :deep(.identity img) {
    width: min(100%, 210px);
    justify-self: center;
    border-radius: 12px;
  }
  .stage :deep(.dossiers article) {
    min-width: 0;
  }
  .stage :deep(.dossiers dl) {
    padding-top: 0;
  }
}
@media (max-width: 767px) {
  .welcome {
    grid-template-columns: minmax(0, 1fr) 32%;
    gap: 10px;
  }
  .setup :deep(.supplies label) {
    scroll-margin-block: 0 calc(var(--mobile-nav-height) + 12px);
  }
  .welcome-copy {
    display: contents;
  }
  .welcome > img {
    grid-column: 2;
    grid-row: 1 / 3;
    max-height: 138px;
    object-position: 76% 24%;
    border-radius: 12px;
  }
  .welcome-copy p {
    margin: 0;
    line-height: 1.55;
  }
  .welcome-copy a {
    grid-column: 1 / -1;
  }
  .welcome ol,
  .routes {
    grid-template-columns: minmax(0, 1fr);
  }
  .welcome ol {
    gap: 10px;
  }
  .welcome li,
  .welcome li + li {
    padding: 0;
    border: 0;
  }
  .welcome li > span {
    font-size: 1.25rem;
  }
  .welcome li p {
    margin-top: 2px;
    font-size: 0.9rem;
    line-height: 1.5;
  }
  .welcome h2 {
    font-size: 1rem;
  }
  .stage > h2 {
    gap: 8px;
    font-size: clamp(1.05rem, 5.3vw, 1.5rem);
  }
  .stage :deep(.identity i) {
    margin: 4px 0;
    line-height: 1.4;
  }
  .stage :deep(td) {
    padding-block: 0;
  }
  .stage :deep(tr) {
    margin-top: 10px;
    gap: 6px;
  }
  .stage :deep(th) {
    padding-block: 6px;
  }
  .setup-grid {
    gap: 14px;
  }
  .tank figure {
    width: 100%;
    float: none;
    margin-bottom: 10px;
  }
  .last-check {
    display: grid;
    grid-template-columns: 25% minmax(0, 1fr);
    gap: 12px;
  }
  .last-check img {
    width: 100%;
    aspect-ratio: 1;
    object-position: 50% 34%;
  }
  .last-check a {
    grid-column: 1 / -1;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .welcome > img {
    animation: unfold var(--motion-duration-scene) var(--motion-ease-out);
  }
  .welcome li {
    animation: step-in var(--ui-settle) var(--ui-spring) backwards;
  }
  .welcome li:nth-child(2) {
    animation-delay: var(--motion-duration-press);
  }
  .welcome li:nth-child(3) {
    animation-delay: var(--motion-duration-fast);
  }
  @media (min-width: 768px) and (hover: hover) and (pointer: fine) {
    .routes svg,
    .tank img {
      transition: transform var(--ui-settle) var(--ui-spring);
    }
    .routes article:has(a:hover) svg {
      transform: translateY(-4px) rotate(-5deg);
    }
    .tank:has(a:hover) img {
      transform: scale(1.025);
    }
  }
}
@keyframes unfold {
  from {
    clip-path: inset(0 8% 0 8% round 28px);
  }
  to {
    clip-path: inset(0 round 28px);
  }
}
@keyframes step-in {
  from {
    opacity: 0.4;
    transform: translateY(14px);
  }
}
</style>
