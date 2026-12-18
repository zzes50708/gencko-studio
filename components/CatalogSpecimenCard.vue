<script setup>
import { computed, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl } from '~/utils/image'
import { formatAnimalPreviewSex } from '~/utils/incubation-sex'
import { animalGallery } from '~/utils/animal-gallery.mjs'
import { FEATURED_ANIMAL_PRICE_TEXT, isFeaturedAnimal } from '~/utils/featured-animal'
const props = defineProps({
  item: { type: Object, required: true },
  index: { type: Number, default: 0 },
  isWishlisted: Boolean,
  isCompared: Boolean,
  compareDisabled: Boolean,
  hasAuction: Boolean,
  showSpecies: Boolean,
  hidePrice: Boolean,
  onToggleWishlist: { type: Function, required: true },
  onToggleCompare: { type: Function, required: true }
})
const store = useMainStore()
const card = ref(null)
const track = useAnalytics()
// 同一張卡在本次掛載期間只記一次曝光，避免來回滑動重複計數。
const { stop } = useIntersectionObserver(
  card,
  ([entry]) => {
    if (!entry?.isIntersecting || entry.intersectionRatio < 0.5) return
    track('item_impression', { item_id: props.item.ID, surface: 'shop' })
    stop()
  },
  { threshold: 0.5 }
)
const photos = computed(() => animalGallery(props.item.ImageURL, props.item.Images))
const photoIndex = ref(0)
const activePhoto = computed(() => photos.value[photoIndex.value] || photos.value[0])
watch(photos, (next) => {
  if (photoIndex.value >= next.length) photoIndex.value = 0
})
const nextPhoto = () => {
  photoIndex.value = (photoIndex.value + 1) % photos.value.length
}
const sex = computed(() => formatAnimalPreviewSex(props.item))
const genePreview = computed(() =>
  Array.isArray(props.item.Genes) ? props.item.Genes.slice(0, 3) : []
)
const remainingGenes = computed(() =>
  Math.max(0, (props.item.Genes?.length || 0) - genePreview.value.length)
)
const status = computed(
  () =>
    ({ Sold: '已售出', Reserved: '已預訂', Auction: props.hasAuction ? '競標中' : '' })[
      props.item.Status
    ] || ''
)
const price = computed(() => {
  if (isFeaturedAnimal(props.item)) return FEATURED_ANIMAL_PRICE_TEXT
  if (props.hidePrice && !store.isExhibitionMode) return '售價請向官方確認'
  if (store.isExhibitionMode && props.item.Status !== 'Sold') return store.exhibitionNote
  if (props.item.Status === 'Auction' && props.hasAuction) return '查看競標'
  const amount = props.item.ListingPrice
  return amount === null || amount === undefined || amount === ''
    ? '售價未登錄'
    : `NT$ ${Number(amount).toLocaleString('zh-TW')}`
})
</script>
<template>
  <article ref="card" class="catalog-card ui-card">
    <div class="catalog-card-media">
      <NuxtLink
        no-prefetch
        :to="`/product/${item.ID}`"
        class="catalog-card-photo"
        :aria-label="`查看 ${item.Morph}（${item.ID}）`"
      >
        <ArticleImage
          :src="activePhoto ? getCleanUrl(activePhoto, 800) : undefined"
          :alt="`${item.Morph}（${item.ID}）`"
          :loading="index < 4 ? 'eager' : 'lazy'"
          sizes="(max-width: 767px) 75vw, 32vw"
          empty-text="個體照片未提供"
        />
        <ArticleImage
          v-if="photos[1] && photoIndex === 0"
          class="catalog-card-hover-photo"
          :src="getCleanUrl(photos[1], 800)"
          alt=""
          loading="lazy"
          sizes="(max-width: 1023px) 45vw, 23vw"
        />

        <span v-if="status" class="catalog-card-status">{{ status }}</span>
      </NuxtLink>
      <button
        v-if="photos.length > 1"
        type="button"
        class="catalog-card-photo-next btn-app btn-app--icon"
        :aria-label="`切換 ${item.Morph}（${item.ID}）的照片，目前第 ${photoIndex + 1} 張，共 ${photos.length} 張`"
        @click="nextPhoto"
      >
        {{ photoIndex + 1 }} / {{ photos.length }}
        <span aria-hidden="true">›</span>
      </button>
    </div>
    <div class="details">
      <NuxtLink no-prefetch :to="`/product/${item.ID}`" class="catalog-card-name">
        <h2>{{ item.Morph }}</h2>
      </NuxtLink>
      <p class="catalog-card-price">{{ price }}</p>
      <p class="catalog-card-meta">
        <span v-if="showSpecies">{{ item.Species }}</span>
        <span class="catalog-card-id">{{ item.ID }}</span>
        <span class="catalog-card-sex">{{ sex }}</span>
      </p>
      <div v-if="genePreview.length" class="catalog-card-genes" aria-label="選育基因">
        <span v-for="gene in genePreview" :key="gene">{{ gene }}</span>
        <span v-if="remainingGenes" class="catalog-card-more-genes">+{{ remainingGenes }}</span>
      </div>
    </div>
    <div class="catalog-card-footer">
      <div class="catalog-card-actions">
        <button
          type="button"
          class="btn-app btn-app--ghost btn-app--toggle btn-app--xs"
          :aria-label="isWishlisted ? '取消收藏' : '收藏'"
          :aria-pressed="isWishlisted"
          @click="onToggleWishlist(item.ID)"
        >
          <FavoriteHeart :filled="isWishlisted" />
          <span aria-hidden="true">{{ isWishlisted ? '已收藏' : '收藏' }}</span>
        </button>
        <button
          type="button"
          class="btn-app btn-app--ghost btn-app--toggle btn-app--xs"
          :aria-label="isCompared ? '移出比較' : '加入比較'"
          :aria-pressed="isCompared"
          :disabled="compareDisabled"
          @click="onToggleCompare(item.ID)"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path v-if="isCompared" d="m5 12 4 4L19 6" />
            <path v-else d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4" />
          </svg>
          <span aria-hidden="true">{{ isCompared ? '已比較' : '比較' }}</span>
        </button>
      </div>
    </div>
  </article>
</template>
<style scoped>
.catalog-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  container-type: inline-size;
  color: var(--txt);
}
.catalog-card-media,
.catalog-card-photo {
  position: relative;
  display: block;
}
.catalog-card-photo {
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--mist);
}
.catalog-card-photo :deep(img),
.catalog-card-photo :deep(.article-image-fallback) {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.catalog-card-photo :deep(.catalog-card-hover-photo) {
  display: none;
}
.catalog-card-status,
.catalog-card-photo-next {
  position: absolute;
  border-radius: 24px;
}
.catalog-card-status {
  left: 10px;
  bottom: 10px;
  background: var(--card-bg-solid);
  padding: 5px 10px;
  font-size: 13px;
}
#main-content .catalog-card .catalog-card-photo-next {
  top: 8px;
  right: 8px;
  width: auto;
  padding-inline: 12px;
  background: var(--card-bg-solid);
  color: var(--txt);
  font-size: 13px;
}
.details {
  padding: 16px 16px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-wrap: anywhere;
}
.catalog-card-name {
  color: inherit;
  text-decoration: none;
}
h2 {
  margin: 0;
  font: 700 clamp(17px, 7cqw, 24px)/1.35 var(--font-body-zh);
}
.catalog-card-meta,
.catalog-card-genes,
.catalog-card-footer,
.catalog-card-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.catalog-card-meta {
  order: 0;
  color: var(--txt-muted);
  font-size: 13px;
  margin: 0;
}
.catalog-card-id {
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}
.catalog-card-genes span {
  background: var(--mist);
  font-size: 12px;
  line-height: 1.4;
  border-radius: 7px;
  padding: 4px 7px;
}
.catalog-card-footer {
  margin: auto 14px 0;
  justify-content: space-between;
  padding-bottom: 10px;
}
.catalog-card-price {
  font-size: clamp(16px, 7cqw, 22px);
  margin: 0;
  overflow-wrap: anywhere;
}
.catalog-card-actions {
  gap: 2px;
}
.catalog-card-actions .btn-app {
  min-width: 44px;
  min-height: 44px;
  padding-inline: 8px;
}
.catalog-card-actions :deep(svg) {
  width: 19px;
  height: 19px;
}
@container (max-width:385px) {
  .catalog-card-actions span {
    display: none;
  }
}
@container (max-width:244px) {
  .details {
    padding: 10px;
    gap: 5px;
  }
  .catalog-card-footer {
    margin-inline: 10px;
    padding-bottom: 5px;
  }
  .catalog-card-meta {
    font-size: 12px;
  }
  .catalog-card-actions {
    width: 100%;
    justify-content: space-between;
  }
  .catalog-card-actions .btn-app {
    flex: 1;
    padding-inline: 3px;
  }
  .catalog-card-actions span {
    display: inline;
    font-size: 12px;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .catalog-card-photo :deep(img.catalog-card-hover-photo) {
    display: block;
    position: absolute;
    inset: 0;
    opacity: 0;
    background: var(--card-bg-solid);
  }
  .catalog-card-photo:hover :deep(img.catalog-card-hover-photo) {
    opacity: 1;
  }
  @media (prefers-reduced-motion: no-preference) {
    .catalog-card-photo :deep(img) {
      transition:
        opacity var(--motion-duration-ui) var(--motion-ease-out),
        scale var(--ui-settle) var(--ui-spring);
    }
    .catalog-card-photo:hover :deep(img) {
      scale: 1.035;
    }
  }
}
</style>
