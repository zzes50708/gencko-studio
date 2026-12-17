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
  <div class="dossiers section-arrival">
    <article v-for="(item, index) in species" :key="item.key">
      <div class="identity">
        <img
          v-if="!failedPhotos.has(item.key)"
          ref="photoElements"
          :data-species="item.key"
          :src="item.photo"
          :alt="item.name + '外觀'"
          width="1200"
          height="1200"
          @error="failedPhotos.add(item.key)"
        />
        <span v-else>照片暫時無法載入</span>
        <div>
          <h3>{{ item.name }}</h3>
          <i lang="la">{{ item.latin }}</i>
          <NuxtLink
            no-prefetch
            :to="{ path: '/shop/all', query: { sp: item.name } }"
            class="btn-app btn-app--secondary btn-app--sm"
          >
            查看{{ item.name }}個體 ↗
          </NuxtLink>
        </div>
      </div>
      <dl aria-label="外觀辨識">
        <div v-for="row in appearanceRows" :key="row.dim">
          <dt>{{ row.dim }}</dt>
          <dd>{{ index === 0 ? row.leopard : row.fat }}</dd>
        </div>
      </dl>
    </article>
  </div>
  <table aria-label="豹紋守宮與肥尾守宮差異">
    <thead>
      <tr>
        <th scope="col">比較項目</th>
        <th v-for="item in species" :key="item.key" scope="col">{{ item.name }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in careRows" :key="row.dim">
        <th scope="row">{{ row.dim }}</th>
        <td v-for="(value, i) in row.descriptions" :key="species[i].key">
          <span aria-hidden="true" class="species-mobile-label">{{ species[i].name }}</span>
          {{ value }}
        </td>
      </tr>
    </tbody>
  </table>
</template>
<style scoped>
.dossiers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: clamp(12px, 2vw, 40px);
}
.dossiers article {
  background: var(--card-bg-solid);
  box-shadow: var(--paper-shadow);
  overflow: hidden;
  border-radius: 18px;
}
.identity {
  display: grid;
  grid-template-columns: 45% 1fr;
  align-items: center;
  gap: 2vw;
}
.identity img {
  width: 100%;
  height: auto;
  display: block;
  border-bottom-right-radius: 45%;
}
.identity h3 {
  font: 800 clamp(1.4rem, 2.4vw, 3rem)/1.3 var(--font-heading-zh);
  margin: 0;
}
.identity i {
  display: block;
  font:
    italic clamp(1rem, 1.25vw, 1.5rem)/1.4 Georgia,
    serif;
  color: var(--txt-muted);
  margin: 6px 0 18px;
}
.identity a {
  min-height: 44px;
}
dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 24px;
  padding: 22px;
  margin: 0;
}
dt,
tbody th {
  font-weight: 700;
  color: var(--lens-ink);
}
dt {
  font-size: 0.88rem;
}
dd {
  margin: 4px 0 0;
  line-height: 1.55;
}
table {
  width: 100%;
  table-layout: fixed;
  margin-top: 22px;
  border-collapse: collapse;
}
th,
td {
  text-align: left;
  padding: 14px;
  line-height: 1.6;
  border-bottom: 1px solid var(--bd);
  vertical-align: top;
}
th:first-child {
  width: 18%;
}
thead {
  background: var(--lens-well);
}
.species-mobile-label {
  display: none;
}
@media (max-width: 960px) {
  .identity {
    grid-template-columns: 1fr;
    text-align: center;
    gap: 12px;
  }
  .identity img {
    border-radius: 0;
  }
  .identity i {
    font-size: 0.86rem;
    min-height: 2.8em;
    margin: 6px 4px;
  }
  .identity a {
    font-size: 0.8rem;
    padding-inline: 6px;
    white-space: normal;
    max-width: 94%;
  }
  dl {
    grid-template-columns: 1fr;
    gap: 12px;
    padding: 14px;
    font-size: 0.92rem;
  }
  .dossiers article {
    display: grid;
    grid-template-rows: subgrid;
    grid-row: span 5;
    gap: 0;
  }
  .identity {
    align-self: start;
  }
  dl {
    grid-row: span 4;
    grid-template-rows: subgrid;
    row-gap: 12px;
  }
}
@media (max-width: 767px) {
  .dossiers {
    gap: 8px;
  }
  .identity h3 {
    font-size: 1.2rem;
  }
  dl {
    padding: 14px 10px;
  }
  table,
  tbody {
    display: block;
  }
  thead {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  tr {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 16px;
  }
  tr th:first-child {
    width: auto;
    grid-column: 1/-1;
    background: var(--lens-well);
    padding: 6px 10px;
    border: 0;
  }
  td {
    border: 0;
    font-size: 0.92rem;
    padding: 0 4px;
  }
  .species-mobile-label {
    display: block;
    font-weight: 700;
    margin-bottom: 3px;
  }
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .identity img {
    transition: transform var(--ui-settle) var(--ui-spring);
    transform-origin: 65% 45%;
  }
  .identity:has(a:hover) img {
    transform: scale(1.045) rotate(-1deg);
  }
  tbody tr {
    transition: background-color var(--motion-duration-fast) var(--motion-ease-out);
  }
  tbody tr:hover {
    background: color-mix(in srgb, var(--pri) 7%, transparent);
  }
}
</style>
