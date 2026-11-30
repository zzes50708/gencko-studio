<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { getImageSrcset, getDirectImageUrl } from '~/utils/image'
defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    src?: string
    alt: string
    loading?: 'eager' | 'lazy'
    emptyText?: string
    retryable?: boolean
  }>(),
  { loading: 'lazy', emptyText: '文章圖片未提供', retryable: false }
)
const failed = ref(false)
const responsive = ref(true)
const direct = ref(false)
const source = computed(() => (direct.value ? getDirectImageUrl(props.src) : props.src))
const image = ref<HTMLImageElement | null>(null)
const onImageError = (event?: Event) => {
  const element = (event?.target as HTMLImageElement | null) || image.value
  if (element && element !== image.value) return
  const hasCandidates = !!getImageSrcset(props.src)
  // 忽略已經切換嘗試後才送達的舊圖片事件。
  if (hasCandidates && element?.hasAttribute('srcset') !== responsive.value) return
  if (responsive.value && hasCandidates) responsive.value = false
  else if (
    !direct.value &&
    getDirectImageUrl(props.src) &&
    getDirectImageUrl(props.src) !== props.src
  )
    direct.value = true
  else failed.value = true
}
// SSR 圖片可能在 Vue 掛載前就失敗，掛載後再次核對。
const checkImage = () => {
  if (image.value?.currentSrc && image.value.complete && image.value.naturalWidth === 0)
    onImageError()
}
const retryImage = async () => {
  failed.value = false
  responsive.value = false
  direct.value = false
  await nextTick()
  checkImage()
}
onMounted(checkImage)
watch(
  () => props.src,
  async () => {
    failed.value = false
    responsive.value = true
    direct.value = false
    await nextTick()
    checkImage()
  }
)
let imageDeadline: ReturnType<typeof setTimeout> | undefined
let visibility: IntersectionObserver | undefined
const clearImageDeadline = () => {
  clearTimeout(imageDeadline)
  visibility?.disconnect()
}
watch(
  image,
  (element) => {
    clearImageDeadline()
    if (!element || (element.complete && element.naturalWidth > 0)) return
    const start = () => {
      visibility?.disconnect()
      imageDeadline = setTimeout(() => onImageError({ target: element } as unknown as Event), 8000)
    }
    if (props.loading === 'eager' || typeof IntersectionObserver === 'undefined') start()
    else {
      visibility = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) start()
        },
        { rootMargin: '300px' }
      )
      visibility.observe(element)
    }
  },
  { flush: 'post' }
)
onBeforeUnmount(clearImageDeadline)
</script>
<template>
  <img
    v-if="src && !failed"
    :key="`${source}:${responsive ? 'responsive' : 'original'}`"
    ref="image"
    v-bind="$attrs"
    :src="source"
    :srcset="responsive && !direct ? getImageSrcset(src) : undefined"
    :sizes="
      String(
        $attrs.sizes || '(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) 45vw, 33vw'
      )
    "
    :alt="alt"
    :loading="loading"
    decoding="async"
    @error="onImageError"
    @load="clearImageDeadline"
  />
  <div
    v-else
    v-bind="$attrs"
    class="article-image-fallback"
    :role="src && retryable ? 'group' : 'img'"
    :aria-label="`${alt}（${src ? '圖片暫時無法顯示' : emptyText}）`"
  >
    <span>{{ src ? '圖片暫時無法顯示' : emptyText }}</span>
    <button
      v-if="src && retryable"
      type="button"
      :aria-label="`重新載入${alt}圖片`"
      @click.prevent.stop="retryImage"
    >
      重新載入圖片
    </button>
  </div>
</template>
<style scoped>
.article-image-fallback {
  display: grid;
  place-items: center;
  min-height: 90px;
  height: 100%;
  padding: 12px;
  box-sizing: border-box;
  background: var(--card-bg);
  color: var(--txt-muted);
  font-size: 0.8rem;
  text-align: center;
}
.article-image-fallback button {
  min-height: 36px;
  padding: 4px 8px;
  border: 1px solid currentColor;
  border-radius: 2px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
@media (hover: none), (pointer: coarse) {
  .article-image-fallback button {
    min-height: 44px;
  }
}
</style>
