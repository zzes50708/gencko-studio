<script setup>
defineProps({
  variant: { type: String, default: 'product' }, // 'product' | 'article'
  square: { type: Boolean, default: false },
  imgHeight: { type: Number, default: 200 }
})
</script>

<template>
  <div class="sk-card" :class="{ 'sk-card--catalog': variant === 'catalog' }" aria-hidden="true">
    <div
      class="skeleton sk-img"
      :style="square ? { height: 'auto', aspectRatio: '1/1' } : { height: imgHeight + 'px' }"
    ></div>
    <div class="sk-body">
      <template v-if="variant === 'article'">
        <div class="skeleton sk-text" style="width: 35%; height: 12px; margin-bottom: 10px"></div>
        <div class="skeleton sk-title" style="width: 85%"></div>
        <div class="skeleton sk-text" style="margin-top: 8px"></div>
        <div class="skeleton sk-text" style="width: 75%"></div>
      </template>
      <template v-else-if="variant === 'catalog'">
        <div class="skeleton" style="width: 70%; height: 18px; margin-top: 4px"></div>
        <div class="skeleton" style="width: 85%; height: 16px; margin-top: 2px"></div>
        <div class="skeleton" style="width: 50%; height: 18px; margin-top: 2px"></div>
        <div class="skeleton" style="width: 70%; height: 44px; margin-top: 2px"></div>
      </template>
      <template v-else>
        <div class="skeleton sk-title"></div>
        <div class="skeleton sk-price"></div>
      </template>
    </div>
  </div>
</template>
<style scoped>
.sk-card--catalog {
  border: 0;
  background: transparent;
}
.sk-card--catalog .sk-body {
  padding: 0;
}
</style>
