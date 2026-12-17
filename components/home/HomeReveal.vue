<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useIntersectionObserver, useMediaQuery } from '@vueuse/core'
const props = withDefaults(defineProps<{ as?: 'div' | 'section' | 'article' | 'figure'; lift?: boolean }>(), {
  as: 'div',
  lift: true
})

// 漸進增強：SSR、無 JS 及減少動態時內容預設可見。
const root = ref<HTMLElement | null>(null)
const hidden = ref(false)
const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
function reveal() {
  hidden.value = false
  stop()
}
const { stop } = useIntersectionObserver(
  root,
  ([entry]) => {
    if (entry?.isIntersecting) reveal()
  },
  { threshold: 0 }
)

onMounted(() => {
  if (props.lift && !reduceMotion.value && 'IntersectionObserver' in window && root.value) {
    hidden.value = root.value.getBoundingClientRect().top > window.innerHeight
  }
  if (!hidden.value) stop()
})
watch(reduceMotion, (value) => {
  if (value) reveal()
})
onUnmounted(stop)
</script>

<template>
  <component
    :is="as"
    ref="root"
    class="experience-reveal"
    :class="{ 'experience-reveal--pending': hidden }"
    @focusin.once="reveal"
    :style="{ '--reveal-distance': lift ? '12px' : '0px' }"
  >
    <slot />
  </component>
</template>

<style scoped>
.experience-reveal {
  min-width: 0;
  opacity: 1;
  transform: none;
  transition:
    opacity var(--motion-duration-scene) var(--motion-ease-out),
    transform var(--motion-duration-scene) var(--motion-ease-out);
}
.experience-reveal--pending {
  opacity: 0;
  transform: translateY(var(--reveal-distance, 12px));
}
.experience-reveal:focus-within {
  transition: none;
  opacity: 1;
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  .experience-reveal {
    opacity: 1;
    transform: none;
    transition: none;
  }
}
</style>
