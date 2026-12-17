<script setup lang="ts">
import StudioLanding from '~/components/hero-preview/StudioLanding.vue'

definePageMeta({ pageTransition: false, layoutTransition: false })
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
