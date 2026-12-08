<script setup lang="ts">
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
  <div class="site-document-page starter-page">
    <header class="starter-header">
      <h1 class="page-title">守宮新手入門</h1>
      <ol class="starter-steps" aria-label="飼養準備三步">
        <li v-for="step in steps" :key="step.title">
          <h2>{{ step.title }}</h2>
          <p>
            <strong>完成標準</strong>
            {{ step.done }}
          </p>
        </li>
      </ol>
    </header>

    <section
      :id="STARTER_SPECIES_ID"
      class="starter-step"
      aria-labelledby="starter-species-title"
      tabindex="-1"
    >
      <h2 id="starter-species-title">豹紋守宮與肥尾守宮比較</h2>
      <ContentStarterSpeciesComparison />
    </section>

    <section
      id="starter-checklist"
      class="starter-step"
      aria-labelledby="starter-environment-title"
      tabindex="-1"
    >
      <h2 id="starter-environment-title">環境準備與試運轉</h2>
      <p>
        先設好溫控器、冷熱區與躲避處，空箱試運轉並實測溫度與濕度。數值穩定且符合所選物種需求後，再安排接回。
      </p>
      <ContentPreparationChecklist />
      <NuxtLink no-prefetch to="/care" class="btn-app btn-app--text">查看飼養指南 →</NuxtLink>
    </section>

    <section
      id="starter-paths"
      class="starter-step"
      aria-labelledby="starter-care-title"
      tabindex="-1"
    >
      <h2 id="starter-care-title">照護與就醫準備</h2>
      <ul>
        <li>
          到家先安置，適應與餵食安排依個體交接說明。先確認活餌來源，並預留長期照護及就醫預算。
        </li>
        <li>查好可收診的爬蟲獸醫、聯絡方式與就醫路線，並確認何時應求助。</li>
      </ul>
      <div class="starter-actions">
        <NuxtLink no-prefetch to="/qs" class="btn-app btn-app--primary btn-app--sm">
          開始飼養前自我評估
        </NuxtLink>
        <NuxtLink no-prefetch to="/hospital" class="btn-app btn-app--text">查詢特寵醫院 →</NuxtLink>
        <NuxtLink no-prefetch to="/health" class="btn-app btn-app--text">查看健康評估 →</NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.starter-page {
  padding-inline: clamp(12px, 3vw, 24px);
  overflow-wrap: anywhere;
}
.starter-header {
  padding-block: 16px;
}
.starter-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 24px;
  padding-inline-start: 1.4em;
  margin-block: 16px 0;
}
.starter-steps li {
  padding-inline-end: 4px;
}
.starter-steps li::marker {
  color: var(--pri);
  font-weight: 800;
}
.starter-steps h2 {
  margin: 0;
  font-size: 1rem;
}
.starter-steps p {
  margin: 4px 0 0;
}
.starter-step {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + 12px);
  border-block-start: 1px solid var(--bd);
  padding-block: 18px;
}
.starter-step:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
.starter-step h2 {
  margin: 0 0 12px;
}
.starter-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}
@media (max-width: 767px) {
  .starter-steps {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .starter-step {
    scroll-margin-top: 12px;
  }
}
</style>
