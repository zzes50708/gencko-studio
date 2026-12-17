<script setup lang="ts">
import PreviewPage from '~/components/hero-preview/PreviewPage.vue'
import { chapters, exhibits } from '~/components/hero-preview/exhibits'
import { SITE_URL, DEFAULT_OG_IMAGE } from '~/utils/site-constants'

defineProps<{ standalone?: boolean }>()
const title = 'Gencko Studio'
const description =
  '從豹紋守宮的虹膜與遺傳特徵出發，試算配對、查找特寵院所、認識工作室種群，並查看目前在售個體與競標。'
const url = SITE_URL + '/'
useSeoMeta({
  title,
  description,
  ogTitle: title,
  ogDescription: description,
  ogUrl: url,
  ogType: 'website',
  ogLocale: 'zh_TW',
  ogSiteName: title,
  ogImage: DEFAULT_OG_IMAGE,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: 'Gencko Studio 守宮繁育工作室',
  twitterCard: 'summary_large_image',
  twitterTitle: title,
  twitterDescription: description,
  twitterImage: DEFAULT_OG_IMAGE
})
useHead({ titleTemplate: '%s', link: [{ rel: 'canonical', href: url }] })
</script>

<template>
  <PreviewPage :standalone="standalone">
    <section class="sr-only" aria-label="六幕導覽">
      <h1>{{ title }}</h1>
      <p>{{ description }}</p>
      <p>按上下方向鍵切換場景，或按數字 1 至 6 直達各幕。橫向拖曳可轉動視角。</p>
      <section v-for="chapter in chapters" :key="chapter.title">
        <h2>{{ chapter.title }} · {{ chapter.link }}</h2>
        <p>
          {{
            exhibits.find((item) => item.to === chapter.to)?.detail ||
            '探索工作室最新競標與守宮照護資源。'
          }}
        </p>
      </section>
    </section>
  </PreviewPage>
</template>
