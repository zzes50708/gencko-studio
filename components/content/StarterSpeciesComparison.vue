<script setup lang="ts">
import { onMounted, ref } from 'vue'

const species = [
  {
    key: 'leopard',
    name: '豹紋守宮',
    latin: 'Eublepharis macularius',
    photo: '/images/guide/leopard-gecko.webp'
  },
  {
    key: 'fat-tail',
    name: '肥尾守宮',
    latin: 'Hemitheconyx caudicinctus',
    photo: '/images/guide/fat-tailed-gecko.webp'
  }
]

const careRows = [
  {
    dim: '環境與濕度管理',
    descriptions: [
      '維持通風與乾爽區域，另提供濕躲避處。',
      '更需留意濕度，提供濕躲避處，同時保留通風與乾燥區。'
    ]
  },
  {
    dim: '餌料適應',
    descriptions: [
      '供應合適活餌，到家後依個體的食性與適應情況調整。',
      '部分個體較挑餌，交接前確認原本吃的餌料與餵食方式。'
    ]
  },
  {
    dim: '活動特性',
    descriptions: [
      '白天多在躲避處休息，傍晚或夜間較常出來活動。',
      '白天多躲藏，傍晚或夜間才較活躍。活動量依個體與環境而異。'
    ]
  }
]

const appearanceRows = [
  { dim: '體型', leopard: '較修長，成體約 18–25 cm', fat: '較圓潤，成體約 18–25 cm' },
  { dim: '尾巴形狀', leopard: '尾巴呈細長錐形', fat: '尾部通常更為肥厚' },
  {
    dim: '眼睛特徵',
    leopard: '常見縱向瞳孔，外觀也會因品系而異',
    fat: '眼睛外觀多較深色，品系也會影響眼睛表現'
  },
  { dim: '品系特色', leopard: '顏色與花紋品系選擇較多', fat: '品系選擇較少，但外觀辨識度高' }
]

const photoElements = ref<HTMLImageElement[]>([])
const failedPhotos = ref(new Set<string>())
onMounted(() => {
  for (const image of photoElements.value) {
    if (image.complete && !image.naturalWidth && image.dataset.species)
      failedPhotos.value.add(image.dataset.species)
  }
})
</script>

<template>
  <table class="species-table" aria-label="豹紋守宮與肥尾守宮差異" role="table">
    <thead role="rowgroup">
      <tr role="row">
        <th scope="col" role="columnheader">比較項目</th>
        <th v-for="item in species" :key="item.key" scope="col" role="columnheader">
          {{ item.name }}
        </th>
      </tr>
    </thead>
    <tbody role="rowgroup">
      <tr v-for="row in careRows" :key="row.dim" role="row">
        <th scope="row" role="rowheader">{{ row.dim }}</th>
        <td v-for="(item, index) in species" :key="item.key" role="cell">
          <span class="species-mobile-label" aria-hidden="true">{{ item.name }}</span>
          {{ row.descriptions[index] }}
        </td>
      </tr>
    </tbody>
  </table>

  <section class="species-appearance" aria-labelledby="species-appearance-title">
    <h3 id="species-appearance-title">外觀辨識</h3>
    <div class="species-portraits">
      <figure v-for="item in species" :key="item.key" class="species-portrait">
        <div class="species-photo-frame">
          <img
            v-if="!failedPhotos.has(item.key)"
            ref="photoElements"
            :data-species="item.key"
            :src="item.photo"
            :alt="`${item.name}外觀`"
            width="1200"
            height="1200"
            loading="lazy"
            @error="failedPhotos.add(item.key)"
          />
          <span v-else class="guide-image-unavailable">照片暫時無法載入</span>
        </div>
        <figcaption>
          <strong>{{ item.name }}</strong>
          <i lang="la">{{ item.latin }}</i>
        </figcaption>
      </figure>
    </div>
    <table class="species-table" aria-label="兩種守宮的外觀辨識" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">辨識項目</th>
          <th v-for="item in species" :key="item.key" scope="col" role="columnheader">
            {{ item.name }}
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <tr v-for="row in appearanceRows" :key="row.dim" role="row">
          <th scope="row" role="rowheader">{{ row.dim }}</th>
          <td role="cell">
            <span class="species-mobile-label" aria-hidden="true">豹紋守宮</span>
            {{ row.leopard }}
          </td>
          <td role="cell">
            <span class="species-mobile-label" aria-hidden="true">肥尾守宮</span>
            {{ row.fat }}
          </td>
        </tr>
      </tbody>
    </table>
  </section>

  <div class="species-actions">
    <NuxtLink
      v-for="item in species"
      :key="item.key"
      no-prefetch
      :to="{ path: '/shop/all', query: { sp: item.name } }"
      class="btn-app btn-app--text"
    >
      查看{{ item.name }}個體 →
    </NuxtLink>
  </div>
</template>

<style scoped>
.species-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
.species-table th,
.species-table td {
  padding: 12px;
  border-block-end: 1px solid var(--bd);
  text-align: start;
  vertical-align: top;
  overflow-wrap: anywhere;
}
.species-table thead {
  background: var(--card-bg-solid);
}
.species-table thead th:first-child {
  width: 25%;
}
.species-mobile-label {
  display: none;
}
.species-appearance {
  margin-block: 16px;
}
.species-portraits {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.species-portrait {
  margin: 0;
}
.species-photo-frame {
  position: relative;
  width: min(100%, 320px);
  aspect-ratio: 1;
  margin-inline: auto;
}
.species-photo-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.guide-image-unavailable {
  display: grid;
  place-items: center;
  height: 100%;
  background: var(--card-bg-solid);
  color: var(--txt-muted);
  text-align: center;
}
figcaption {
  display: grid;
  justify-items: center;
  gap: 4px;
  padding-block: 8px;
  overflow-wrap: anywhere;
}
figcaption i {
  color: var(--txt-muted);
  font-size: 0.8rem;
}
.species-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}
@media (max-width: 767px) {
  .species-table,
  .species-table tbody {
    display: block;
  }
  .species-table thead {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .species-table tbody tr {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    border-block-end: 1px solid var(--bd);
  }
  .species-table tbody th {
    grid-column: 1 / -1;
    background: var(--card-bg-solid);
  }
  .species-table tbody th,
  .species-table td {
    padding: 8px;
    border: 0;
  }
  .species-mobile-label {
    display: block;
    margin-bottom: 4px;
    font-weight: 700;
  }
}
</style>
