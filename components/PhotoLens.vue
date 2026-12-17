<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'

// 採用 Inspira UI Lens 的圓形遮罩與游標原點縮放；觸控裝置不綁定滑鼠事件。
const props = withDefaults(
  defineProps<{
    src: string
    zoomFactor?: number
    lensSize?: number
    fit?: 'cover' | 'contain'
  }>(),
  { zoomFactor: 2.25, lensSize: 300, fit: 'cover' }
)
const enabled = useMediaQuery('(min-width: 768px) and (hover: hover) and (pointer: fine)')
const hovering = ref(false)
const activated = ref(false)
const loadedSource = ref('')
const overlay = ref<HTMLElement | null>(null)
const zoomImage = ref<HTMLImageElement | null>(null)
let frame = 0
let point: { target: HTMLElement; x: number; y: number } | null = null

function move(event: MouseEvent) {
  point = { target: event.currentTarget as HTMLElement, x: event.clientX, y: event.clientY }
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    if (!point || !overlay.value) return
    const rect = point.target.getBoundingClientRect()
    overlay.value.style.setProperty('--lens-x', (point.x - rect.left) + 'px')
    overlay.value.style.setProperty('--lens-y', (point.y - rect.top) + 'px')
  })
}

function onImageLoad(event: Event) {
  if (event.target === zoomImage.value) loadedSource.value = props.src
}

function leave() {
  hovering.value = false
  cancelAnimationFrame(frame)
  frame = 0
  point = null
}

const listeners = computed(() =>
  enabled.value
    ? {
        mouseenter: (event: MouseEvent) => {
          activated.value = true
          hovering.value = true
          move(event)
        },
        mousemove: move,
        mouseleave: leave
      }
    : {}
)
watch(enabled, (value) => {
  if (value) return
  leave()
  activated.value = false
  loadedSource.value = ''
})
watch(() => props.src, () => { loadedSource.value = '' }, { flush: 'sync' })
onBeforeUnmount(leave)
</script>

<template>
  <div class="photo-lens" :data-lens-enabled="enabled" v-on="listeners">
    <slot />
    <div
      v-if="enabled && activated"
      ref="overlay"
      class="photo-lens__overlay"
      :data-visible="hovering && loadedSource === src"
      :style="{ '--lens-radius': (lensSize / 2) + 'px' }"
      aria-hidden="true"
    >
      <div class="photo-lens__zoom" :style="{ scale: zoomFactor }">
        <img
          :key="src"
          ref="zoomImage"
          :src="src"
          alt=""
          draggable="false"
          :style="{ objectFit: fit }"
          @load="onImageLoad"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.photo-lens {
  position: relative;
  display: block;
  overflow: hidden;
  width: 100%;
}
.photo-lens__overlay,
.photo-lens__zoom {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.photo-lens__overlay {
  overflow: hidden;
  mask-image: radial-gradient(
    circle var(--lens-radius) at var(--lens-x, 50%) var(--lens-y, 50%),
    black 100%,
    transparent 100%
  );
  opacity: 0;
  visibility: hidden;
  transition:
    opacity var(--motion-duration-fast) var(--motion-ease-out),
    visibility 0s linear var(--motion-duration-fast);
}
.photo-lens__overlay[data-visible="true"] {
  opacity: 1;
  visibility: visible;
  transition-delay: 0s;
}
.photo-lens__zoom {
  transform-origin: var(--lens-x, 50%) var(--lens-y, 50%);
}
.photo-lens__zoom img {
  display: block;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
}
@media (prefers-reduced-motion: reduce) {
  .photo-lens__overlay {
    transition: none;
  }
}
</style>
