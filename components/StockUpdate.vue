<script setup>
const { arrivals } = useShopWatch()
</script>
<template>
  <NuxtLink v-if="arrivals.length" class="btn-app btn-app--secondary" to="/shop/finder" role="link">
    {{ arrivals.length }} 隻新到貨符合你的條件　查看 ↗
  </NuxtLink>
</template>
