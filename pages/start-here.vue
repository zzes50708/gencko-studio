<script setup lang="ts">
import EditionSurface from '~/components/home/EditionSurface.vue'
import { useHead } from '#imports'
import { getBreadcrumb, getBreadcrumbForPath, getWebPage, GECKO_TAXONS } from '~/utils/seo-schemas'
import { serializeJsonLd } from '~/utils/structured-data'
import { absUrl, STARTER_SPECIES_ID, STARTER_SPECIES_PATH } from '~/utils/site-constants'

const title = '守宮新手｜第一次養守宮，該從哪開始'
const description = '比較豹紋守宮與肥尾守宮，備妥並試運轉環境，再確認照護與就醫準備。'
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

useHead({
  title,
  meta: [
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: pageUrl }
  ],
  link: [{ rel: 'canonical', href: pageUrl }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(
        getWebPage({
          url: pageUrl,
          name: title,
          about: GECKO_TAXONS,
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
        <p>先想想你能提供什麼樣的環境，再決定要接哪一隻回家。</p>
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
      <div class="setup-grid section-arrival">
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
  --rhythm: clamp(24px, 2.5vw, 48px);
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
  grid-template-columns: 42% 58%;
  margin-inline: calc(-1 * var(--inset));
}
.welcome-copy {
  padding: var(--rhythm) var(--inset);
  align-self: center;
}
#main-content .welcome h1 {
  font-size: clamp(36px, 5vw, 92px) !important;
  margin: 0 !important;
  font-weight: 800;
}
.welcome-copy p {
  font-size: clamp(1rem, 1.35vw, 1.5rem);
  max-width: 21em;
  margin: 18px 0 22px;
  text-wrap: balance;
}
.welcome > img {
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: clamp(300px, 24vw, 550px);
  object-fit: cover;
  object-position: 50% 18%;
}
.welcome ol {
  grid-column: 1/-1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
  gap: 3vw;
  margin: 0;
  padding: 24px var(--inset);
  background: var(--lens-well);
  color: var(--txt);
}
.welcome li,
.stage > h2 {
  display: flex;
  align-items: baseline;
  gap: 16px;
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
  font-size: 2.3rem;
  color: var(--lens-ink);
}
.welcome h2,
.first-gecko h3 {
  font: 700 clamp(1.14rem, 1.45vw, 1.9rem)/1.4 var(--font-body-zh);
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
  margin: 0 0 20px;
  font: 800 clamp(1.45rem, 2.35vw, 3.4rem)/1.35 var(--font-heading-zh);
}
.setup {
  background: var(--lens-well);
  margin-inline: calc(-1 * var(--inset));
  padding-inline: var(--inset);
}
.setup-grid {
  display: grid;
  grid-template-columns: 36% minmax(0, 1fr);
  gap: 3vw;
  align-items: center;
}
.tank figure {
  position: relative;
  margin: 0 0 18px;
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
  gap: 5vw;
  margin-bottom: 20px;
}
.routes article {
  display: flex;
  gap: 2vw;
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
  width: clamp(44px, 5vw, 88px);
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
  padding: clamp(22px, 3vw, 56px);
  border-radius: 18px;
  position: relative;
  isolation: isolate;
  overflow: hidden;

  background: var(--lens-well);
  color: var(--txt);
}
.last-check img {
  width: 24%;
  border-radius: 16px;
  aspect-ratio: 1.9;
  object-fit: cover;
}
.last-check div {
  flex: 1;
}
.last-check h3 {
  font: 700 clamp(1.4rem, 2.2vw, 3rem)/1.35 var(--font-heading-zh);
}
.last-check p {
  color: var(--txt-muted);
}
@media (max-width: 960px) {
  .welcome li {
    gap: 8px;
  }
  .welcome li > span {
    white-space: nowrap;
    font-size: 1.6rem;
  }
  .setup-grid {
    grid-template-columns: 1fr;
  }
  .tank figure {
    float: left;
    width: 45%;
    margin-right: 24px;
  }
  .tank img {
    aspect-ratio: 1.45;
  }
  .routes {
    gap: 16px;
  }
}
@media (max-width: 767px) {
  .welcome,
  .welcome ol,
  .routes {
    grid-template-columns: 1fr;
  }
  .welcome > img {
    grid-row: 1;
    aspect-ratio: 2.35;
    height: auto;
  }
  .welcome-copy {
    padding-block: 18px;
  }
  #main-content .welcome h1 {
    font-size: 2rem !important;
  }
  .welcome-copy p {
    margin: 10px 0 14px;
  }
  .welcome ol {
    padding-block: 16px;
    gap: 14px;
  }
  .welcome li {
    gap: 14px;
  }
  .welcome li p {
    margin-top: 3px;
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
  .tank figure {
    width: 100%;
    float: none;
    margin: 0 0 16px;
  }
  .setup-grid {
    gap: 20px;
  }
  .routes article {
    gap: 12px;
  }
  .routes article + article {
    border-top: 1px solid var(--bd);
    padding-top: 16px;
  }
  .last-check {
    flex-direction: column;
    align-items: start;
  }
  .last-check img {
    width: 100%;
    aspect-ratio: 3.2;
    object-position: 50% 34%;
  }
}

.welcome > img {
  border-radius: 28px;
  max-width: calc(100% - var(--inset));
}
.welcome {
  padding-top: var(--rhythm);
  row-gap: var(--rhythm);
}
.welcome ol {
  gap: 16px;
}
.welcome li {
  background: var(--card-bg-solid);
  padding: 20px;
  border-radius: 20px;
  box-shadow: var(--paper-shadow);
}
.routes article {
  padding: 20px;
  background: var(--card-bg-solid);
  border-radius: 22px;
  box-shadow: var(--paper-shadow);
}
.routes {
  gap: 20px;
}
@media (max-width: 767px) {
  .welcome > img {
    margin-inline: auto;
    max-width: calc(100% - 2 * var(--inset));
  }
  .welcome {
    row-gap: 0;
    padding-top: 16px;
  }
  .welcome li {
    padding: 14px;
  }
  .routes article {
    padding: 16px;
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
