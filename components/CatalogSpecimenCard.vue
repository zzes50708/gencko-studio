<script setup>
import { computed, ref, watch } from 'vue'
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
  onToggleWishlist: { type: Function, required: true },
  onToggleCompare: { type: Function, required: true }
})
const store = useMainStore()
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
const genePreview = computed(() => (Array.isArray(props.item.Genes) ? props.item.Genes.slice(0, 3) : []))
const remainingGenes = computed(() => Math.max(0, (props.item.Genes?.length || 0) - genePreview.value.length))
const status = computed(
  () =>
    ({ Sold: '已售出', Reserved: '已預訂', Auction: props.hasAuction ? '競標中' : '' })[
      props.item.Status
    ] || ''
)
const price = computed(() => {
  if (isFeaturedAnimal(props.item)) return FEATURED_ANIMAL_PRICE_TEXT
  if (store.isExhibitionMode && props.item.Status !== 'Sold') return store.exhibitionNote
  if (props.item.Status === 'Auction' && props.hasAuction) return '查看競標'
  const amount = props.item.ListingPrice
  return amount === null || amount === undefined || amount === ''
    ? '售價未登錄'
    : `NT$ ${Number(amount).toLocaleString('zh-TW')}`
})
</script>
<template>
  <article class="catalog-card">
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
        sizes="(max-width: 767px) calc((100vw - 44px) / 2), (max-width: 1023px) calc((100vw - 220px) / 2), calc((min(100vw, 1440px) - 310px) / 5)"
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
      <span class="catalog-card-photo-hint">查看個體與選育資訊</span>
      <span v-if="status" class="catalog-card-status">{{ status }}</span>
    </NuxtLink>
    <button
      v-if="photos.length > 1"
      type="button"
      class="catalog-card-photo-next"
      :aria-label="`切換 ${item.Morph}（${item.ID}）的照片，目前第 ${photoIndex + 1} 張，共 ${photos.length} 張`"
      @click="nextPhoto"
    >
      {{ photoIndex + 1 }} / {{ photos.length }} <span aria-hidden="true">›</span>
    </button>
    </div>
    <NuxtLink no-prefetch :to="`/product/${item.ID}`" class="catalog-card-name">
      <h2>{{ item.Morph }}</h2>
    </NuxtLink>
    <p class="catalog-card-meta">
      <span v-if="showSpecies">{{ item.Species }}</span>
      <span class="catalog-card-id">{{ item.ID }}</span>
      <span class="catalog-card-sex">{{ sex }}</span>
    </p>
    <div v-if="genePreview.length" class="catalog-card-genes" aria-label="選育基因">
      <span v-for="gene in genePreview" :key="gene">{{ gene }}</span>
      <span v-if="remainingGenes" class="catalog-card-more-genes">+{{ remainingGenes }}</span>
    </div>
    <div class="catalog-card-footer">
      <p class="catalog-card-price">{{ price }}</p>
      <div class="catalog-card-actions">
        <button
          type="button"
          :aria-label="isWishlisted ? '取消收藏' : '收藏'"
          :title="isWishlisted ? '取消收藏' : '收藏此個體'"
          :aria-pressed="isWishlisted"
          @click="onToggleWishlist(item.ID)"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            :fill="isWishlisted ? 'currentColor' : 'none'"
            stroke="currentColor"
            stroke-width="1.6"
          >
            <path
              d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"
            />
          </svg>
          <span aria-hidden="true">{{ isWishlisted ? '已收藏' : '收藏' }}</span>
        </button>
        <button
          type="button"
          :aria-label="isCompared ? '移出比較' : '加入比較'"
          :title="isCompared ? '移出比較' : '加入比較'"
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
            <path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4" />
          </svg>
          <span aria-hidden="true">{{ isCompared ? '已比較' : '比較' }}</span>
        </button>
      </div>
    </div>
  </article>
</template>
<style scoped>
.catalog-card-media {
  position: relative;
}
.catalog-card-photo-next {
  position: absolute;
  z-index: 1;
  top: 5px;
  right: 5px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 8px;
  border: 1px solid var(--bd);
  border-radius: 5px;
  background: var(--card-bg-solid);
  color: var(--txt);
  font-size: 13px;
  cursor: pointer;
}
.catalog-card-hover-photo {
  display: none;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .catalog-card-photo:hover .catalog-card-hover-photo {
    display: block;
    position: absolute;
    inset: 0;
    background: var(--card-bg-solid);
  }
}
.catalog-card {
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 8px;
  border: 1px solid var(--bd);
  border-radius: 8px;
  background: var(--card-bg-solid);
  transition:
    border-color 220ms var(--motion-ease-out),
    box-shadow 260ms var(--motion-ease-out),
    transform 260ms var(--motion-ease-out);
}
.catalog-card-photo {
  display: block;
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--card-bg);
  border-radius: 6px;
  background: color-mix(in srgb, var(--card-bg-solid) 92%, var(--pri));
}
.catalog-card-photo :deep(img),
.catalog-card-photo :deep(.article-image-fallback) {
  width: 100%;
  height: 100%;
  object-fit: contain;
  transition: transform 400ms var(--motion-ease-out);
}
.catalog-card-status {
  position: absolute;
  bottom: 8px;
  left: 8px;
  padding: 4px 7px;
  background: var(--card-bg-solid);
  color: var(--txt);
  font-size: 11px;
}
.catalog-card-photo-hint {
  position: absolute;
  right: 8px;
  bottom: 8px;
  padding: 5px 8px;
  border-radius: 4px;
  color: var(--txt);
  background: color-mix(in srgb, var(--card-bg-solid) 92%, transparent);
  font-size: 12px;
  line-height: 1.2;
}
.catalog-card-name {
  color: var(--txt);
  text-decoration: none;
  margin-top: 4px;
}
.catalog-card-name h2 {
  font: 600 15px/1.2 var(--font-body-zh);
  margin: 0;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.catalog-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 6px;
  color: var(--txt-muted);
  font-size: 12px;
  margin: 2px 0;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.catalog-card-id {
  font-variant-numeric: tabular-nums;
}
.catalog-card-sex {
  padding-left: 6px;
  border-left: 1px solid var(--bd);
}
.catalog-card-genes {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 5px 0 2px;
}
.catalog-card-genes span {
  max-width: 100%;
  padding: 3px 7px;
  border: 1px solid var(--bd);
  border-radius: 999px;
  color: var(--txt-muted);
  background: var(--bg);
  font-size: 12px;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.catalog-card-genes .catalog-card-more-genes {
  color: var(--pri);
  background: color-mix(in srgb, var(--pri) 7%, var(--card-bg-solid));
}
.catalog-card-footer {
  margin-top: auto;
}
.catalog-card-price {
  font-size: 18px;
  font-weight: 650;
  margin: 2px 0 0;
  line-height: 1.2;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.catalog-card-actions {
  display: flex;
  gap: 0;
}
.catalog-card-actions button {
  display: grid;
  place-items: center;
  min-width: 44px;
  min-height: 44px;
  border: 0;
  background: transparent;
  color: var(--txt-muted);
  font-size: 21px;
  cursor: pointer;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .catalog-card:hover,
  .catalog-card:focus-within {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--pri) 48%, var(--bd));
    box-shadow: 0 10px 24px rgb(18 14 9 / 12%);
  }
  .catalog-card-photo-hint {
    opacity: 0;
    transform: translateY(4px);
    transition:
      opacity 180ms ease,
      transform 180ms ease;
  }
  .catalog-card:hover .catalog-card-photo-hint,
  .catalog-card:focus-within .catalog-card-photo-hint {
    opacity: 1;
    transform: translateY(0);
  }
  .catalog-card-actions button {
    min-height: 32px;
    min-width: 36px;
    font-size: 19px;
  }
}
.catalog-card-actions button[aria-pressed='true'] {
  color: var(--pri);
}
.catalog-card-actions button:disabled {
  opacity: 0.35;
  cursor: default;
}
.catalog-card :is(a, button):focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 3px;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .catalog-card-photo:hover :deep(img) {
    transform: scale(1.035);
  }
  .catalog-card-name:hover {
    color: var(--pri);
  }
  .catalog-card-actions button:not(:disabled):hover {
    color: var(--pri);
    background: var(--card-bg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .catalog-card,
  .catalog-card-photo :deep(img),
  .catalog-card-photo-hint {
    transition: none;
    transform: none !important;
  }
}

@media (max-width: 767px), (hover: none), (pointer: coarse) {
  .catalog-card-photo-hint {
    font-size: 11px;
  }
}

.catalog-card-actions {
  gap: 6px;
  margin-top: 2px;
}
.catalog-card-actions button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  transition:
    color 160ms ease,
    background-color 160ms ease;
}
.catalog-card-actions svg {
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
}
.catalog-card-actions button[aria-pressed='true'] {
  background: color-mix(in srgb, var(--pri) 7%, transparent);
}
@media (prefers-reduced-motion: reduce) {
  .catalog-card-actions button {
    transition: none;
  }
}
</style>
