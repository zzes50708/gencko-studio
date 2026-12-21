<script setup lang="ts">
import StudioLanding from '~/components/hero-preview/StudioLanding.vue'

useSeoMeta({ robots: 'noindex, nofollow' })
definePageMeta({ pageTransition: false, layoutTransition: false })
</script>

<template>
  <StudioLanding standalone />
</template>
