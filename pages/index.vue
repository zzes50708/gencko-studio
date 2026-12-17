<script setup lang="ts">
import { injectHead } from '#imports'
import StudioLanding from '~/components/hero-preview/StudioLanding.vue'

definePageMeta({ pageTransition: false, layoutTransition: false })

// 品牌頁使用固定底色，主題腳本不應阻塞首屏說明與離開連結。
if (import.meta.server) {
  injectHead().hooks?.hook('tags:resolve', ({ tags }) => {
    // 伺服器不知道使用者是否偏好減少動態，等瀏覽器確認後才下載場景依賴。
    for (let i = tags.length - 1; i >= 0; i--) {
      const tag = tags[i]
      if (tag.tag === 'link' && tag.props.rel === 'prefetch' && tag.props.as === 'script') {
        tags.splice(i, 1)
      }
    }
    const init = tags.find(tag => tag.tag === 'script' && tag.props.src === '/theme-init.js')
    if (init) init.props.defer = 'defer'
  })
}
</script>

<template>
  <StudioLanding />
</template>

<style scoped>
/* 保留六幕自己的導覽與頁尾，離開首頁後恢復網站外框。 */
:global(body:has(#main-content > .dive)),
:global(.cont:has(> #main-content > .dive)) {
  padding: 0 !important;
}
:global(.cont:has(> #main-content > .dive) > footer),
:global(
  .cont:has(> #main-content > .dive)
    :is(.marquee-container, .sticky-nav, .reading-progress-bar, .bottom-nav, .floating-inquire-btn)
) {
  display: none !important;
}
:global(body:has(#main-content > .dive)::before) {
  content: none;
}
:global(html:has(#main-content > .dive)) {
  scrollbar-width: none;
}
</style>
