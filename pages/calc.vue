<script setup>
const route = useRoute()
await navigateTo(
  { path: '/calculator', query: route.query, hash: route.hash },
  { redirectCode: 301, replace: true }
)
</script>
<template><span role="status">正在開啟基因計算機…</span></template>
