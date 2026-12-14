<script setup>
import { computed, ref, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useVerticalSpring } from '~/composables/useVerticalSpring'
import { getCleanUrl, getDirectImageUrl } from '~/utils/image'

const props = defineProps({
  item: { type: Object, default: null },
  lineLink: { type: String, default: '' }
})

const emit = defineEmits(['close'])

const dialog = useNativeModal(() => Boolean(props.item))
const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const imageFailed = ref(false)
const imageLoading = ref(false)
const imageAttempt = ref(0)
const directImage = ref(false)
const lightboxImage = ref(null)
// 單指向下滑動關閉預覽。
const canvas = ref(null)
const gesture = useVerticalSpring((position) => {
  if (!canvas.value) return
  canvas.value.style.transform = `translate3d(0,${position}px,0)`
  canvas.value.style.opacity = String(Math.max(0, Math.min(1, 1 - position / 350)))
})
let isDragging = false
let swipe = null
const flickWindowMs = 100
const flickMinDistance = 24
const flickProjectionMs = 120

const onTouchStart = (event) => {
  if (event.touches.length !== 1 || event.target?.closest?.('button, a')) {
    cancelSwipe()
    return
  }
  const { identifier, clientX, clientY } = event.touches[0]
  const position = gesture.stop()
  swipe = {
    identifier, position,
    x: clientX,
    y: clientY,
    samples: [{ y: clientY, time: event.timeStamp }]
  }
}

const onTouchMove = (event) => {
  if (!swipe) return
  const touch = event.touches[0]
  if (event.touches.length !== 1 || touch.identifier !== swipe.identifier) {
    cancelSwipe()
    return
  }
  const deltaY = touch.clientY - swipe.y
  const deltaX = Math.abs(touch.clientX - swipe.x)
  if (!isDragging && Math.max(deltaX, Math.abs(deltaY)) < 8) return
  if (!isDragging && (deltaY <= 0 || deltaX >= deltaY)) {
    cancelSwipe()
    return
  }
  isDragging = true
  if (!reduceMotion.value) gesture.track(swipe.position + deltaY < 0 ? (swipe.position + deltaY) * 0.2 : swipe.position + deltaY)
  swipe.samples = swipe.samples.filter(({ time }) => event.timeStamp - time <= flickWindowMs)
  swipe.samples.push({ y: touch.clientY, time: event.timeStamp })
}

const onTouchEnd = (event) => {
  if (!swipe) return
  const touch = event.changedTouches[0]
  if (!isDragging || event.touches.length || touch?.identifier !== swipe.identifier) {
    cancelSwipe()
    return
  }
  const deltaY = touch.clientY - swipe.y
  const sample = swipe.samples.find(({ time }) => event.timeStamp - time <= flickWindowMs)
  const elapsed = sample ? event.timeStamp - sample.time : 0
  const velocity = elapsed > 0 ? (touch.clientY - sample.y) / elapsed : 0
  const shouldClose =
    deltaY > Math.abs(touch.clientX - swipe.x) &&
    deltaY >= flickMinDistance && deltaY + velocity * flickProjectionMs > 100
  swipe = null
  isDragging = false
  if (reduceMotion.value) {
    gesture.track(0)
    if (shouldClose) emit('close')
  } else if (shouldClose) {
    gesture.settle(window.innerHeight, velocity, () => emit('close'))
  } else {
    gesture.settle(0, velocity)
  }
}

function cancelSwipe() {
  swipe = null
  isDragging = false
  if (reduceMotion.value) gesture.track(0)
  else gesture.settle(0, 0)
}

// ?? 摰????蝬脣??摩嚗Ⅱ靽?GitHub ???雯???湔憿舐內
const getImgSrc = (item) => {
  if (!item) return ''

  const rawUrl = item.ImageURL || item.image_url || ''
  return getCleanUrl(rawUrl)
}
const imageSrc = computed(() =>
  directImage.value ? getDirectImageUrl(getImgSrc(props.item)) : getImgSrc(props.item)
)
watch(
  [() => props.item, () => props.item?.ImageURL, () => props.item?.image_url],
  () => {
    swipe = null
    isDragging = false
    gesture.stop()
    gesture.track(0)
    imageFailed.value = false
    imageLoading.value = Boolean(imageSrc.value)
    imageAttempt.value = 0
    directImage.value = false
  },
  { immediate: true }
)

function retryImage() {
  imageLoading.value = true
  imageFailed.value = false
  imageAttempt.value += 1
  directImage.value = false
}

function onImageError(event) {
  if (event?.target && event.target !== lightboxImage.value) return
  const origin = getDirectImageUrl(getImgSrc(props.item))
  if (!directImage.value && origin && origin !== imageSrc.value) {
    directImage.value = true
    imageAttempt.value += 1
    return
  }
  imageLoading.value = false
  imageFailed.value = true
}
</script>

<template>
  <dialog
    v-if="item"
    ref="dialog"
    class="lightbox-overlay"
    aria-label="圖片預覽"
    @cancel.prevent="emit('close')"
    @click.self="emit('close')"
    @touchstart="$event.touches.length > 1 && cancelSwipe()"
  >
    <div
      class="lightbox-content-wrapper"
      ref="canvas"
      @touchstart="onTouchStart"
      @touchmove="onTouchMove"
      @touchend="onTouchEnd"
      @touchcancel="cancelSwipe"
      @click.stop
    >
      <button class="lightbox-close-btn" type="button" @click="emit('close')" aria-label="關閉">
        ×
      </button>
      <!-- ?? 銝??????內 -->
      <div class="swipe-hint-container">
        <div class="swipe-indicator"></div>
        <span class="swipe-text">向下滑動可關閉</span>
      </div>

      <!-- ?? 雿輻?? img 隞亦Ⅱ靽?GitHub ?湧?雯???擃帘摰改?銝???Nuxt Image ?? -->
      <p v-if="imageLoading" class="lightbox-image-status" role="status">正在載入照片</p>
      <img
        v-if="imageSrc && !imageFailed"
        ref="lightboxImage"
        :key="imageAttempt"
        :src="imageSrc"
        :alt="item.Morph || item.Name || 'Gencko Showcase'"
        class="lightbox-img"
        loading="eager"
        decoding="async"
        draggable="false"
        @load="imageLoading = false"
        @error="onImageError"
      />
      <div v-else class="lightbox-image-placeholder">
        <p role="status">{{ imageFailed ? '照片暫時無法載入' : '尚未提供照片' }}</p>
        <button
          v-if="imageFailed"
          type="button"
          class="btn-app btn-app--secondary btn-app--md"
          @click="retryImage"
        >
          重新載入圖片
        </button>
      </div>

      <div class="lightbox-info">
        <h2 class="lightbox-title">{{ item.Morph || item.Name || '圖片預覽' }}</h2>
        <a
          v-if="item.Status === 'ForSale' || (item.Available && item.Available !== 'No')"
          :href="item.ExternalLink || lineLink"
          target="_blank"
          class="btn-app btn-app--primary btn-app--lg btn-app--pill app-btn-buy"
          rel="noopener noreferrer"
        >
          立即私訊購買
        </a>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.lightbox-overlay {
  margin: 0;
  border: 0;
  max-width: none;
  max-height: none;
  color: var(--txt);
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100dvh;
  background: var(--card-bg);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  z-index: 999999;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
    env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
}

.lightbox-close-btn {
  position: fixed;
  top: calc(12px + env(safe-area-inset-top, 0px));
  right: 12px;
  width: 44px;
  height: 44px;
  border-radius: 2px;
  border: 1px solid var(--txt);
  background: var(--card-bg);
  color: var(--txt);
  cursor: pointer;
  font-size: 1.4rem;
  font-weight: 300;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000002;
  transition:
    background 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    border-color 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    color 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    transform 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    box-shadow 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: none;
}

@media (hover: hover) and (pointer: fine) {
  .lightbox-close-btn:hover {
    background: var(--pri);
    border-color: var(--pri);
    color: #fff;
    transform: none;
    box-shadow: none;
  }
}

.lightbox-close-btn:active {
  transform: none;
  box-shadow: none;
}

.lightbox-content-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  touch-action: none;
}
.lightbox-image-status {
  margin: 8px 0;
  font-size: 0.85rem;
  color: var(--txt-muted);
}
.lightbox-image-placeholder {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 16px;
  width: min(90vw, 640px);
  min-height: min(240px, 40dvh);
  padding: 24px;
  border: 1px solid var(--bd);
  background: var(--card-bg-solid);
  text-align: center;
}
.lightbox-image-placeholder p {
  margin: 0;
}
.lightbox-title {
  overflow-wrap: anywhere;
  padding-inline: 16px;
}

.swipe-hint-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 12px;
  opacity: 0.6;
  animation: none;
}

@keyframes float {
  0% {
    transform: translateY(0px);
  }
  50% {
    transform: translateY(-5px);
  }
  100% {
    transform: translateY(0px);
  }
}

.swipe-indicator {
  width: 40px;
  height: 5px;
  border-radius: 5px;
  background: var(--txt);
  margin-bottom: 6px;
}

.swipe-text {
  font-size: 0.75rem;
  color: var(--txt);
  font-weight: bold;
  letter-spacing: 1px;
}

.lightbox-img {
  max-width: 95%;
  width: auto;
  height: auto;
  max-height: 70vh;
  border-radius: 2px;
  box-shadow: none;
  object-fit: contain;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
  background: rgba(128, 128, 128, 0.05);
  border: 1px solid var(--bd);
}

.lightbox-info {
  margin-top: 20px;
  text-align: center;
  width: 100%;
  position: relative;
  z-index: 1000000;
}

.lightbox-title {
  font-family: var(--font-heading-zh);
  color: var(--txt);
  margin: 0 0 15px 0;
  font-size: 1.5rem;
  font-weight: 900;
  text-shadow: none;
}

.app-btn-buy {
  z-index: 100001;
  border-radius: 2px;
  min-height: 44px;
  font-family: var(--font-body-zh);
  white-space: nowrap;
  box-shadow: none;
}

@media (max-width: 768px) {
  .lightbox-img {
    max-height: 60vh;
  }

  .lightbox-title {
    font-size: 1.25rem;
    margin-bottom: 12px;
  }

  .app-btn-buy {
    padding: 12px 25px;
    font-size: 1rem;
  }
}
</style>

