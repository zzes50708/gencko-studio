<script setup lang="ts">
import { STARTER_SPECIES_PATH } from '~/utils/site-constants'

const species = [
  {
    name: '豹紋守宮',
    latin: 'Eublepharis macularius',
    image: '/images/guide/leopard-gecko.webp',
    code: 'LEOPARD GECKO'
  },
  {
    name: '肥尾守宮',
    latin: 'Hemitheconyx caudicinctus',
    image: '/images/guide/fat-tailed-gecko.webp',
    code: 'FAT-TAILED GECKO'
  }
]
</script>

<template>
  <section class="twins section-arrival" aria-labelledby="brand-bridge-title">
    <div class="decision">
      <h2 id="brand-bridge-title">
        第一隻守宮，
        <br />
        怎麼選？
      </h2>
      <p>先看環境濕度、活餌來源與每天能照護的時間，再挑喜歡的花紋。</p>
      <NuxtLink no-prefetch class="btn-app btn-app--primary" :to="STARTER_SPECIES_PATH">
        比較兩種守宮
      </NuxtLink>
    </div>
    <NuxtLink
      no-prefetch
      v-for="item in species"
      :key="item.name"
      class="taxon ui-card"
      :to="{ path: '/shop', query: { sp: item.name } }"
      :aria-label="'查看' + item.name + '個體'"
    >
      <img :src="item.image" :alt="item.name" width="1200" height="1200" loading="lazy" />
      <div>
        <h3>{{ item.name }}</h3>
        <i lang="la">{{ item.latin }}</i>
        <strong>查看個體 ↗</strong>
      </div>
    </NuxtLink>
  </section>
</template>
<style scoped>
#main-content .twins {
  display: grid;
  grid-template-columns: 0.85fr 1fr 1fr;
  gap: 2vw;
  align-items: center;
  margin: 0 calc(-1 * var(--site-content-gutter));
  padding: var(--space) var(--site-content-gutter);
  background: var(--lens-well);
}
.twins h2,
.twins h3 {
  font: 800 clamp(1.65rem, 2.7vw, 3rem)/1.24 var(--font-heading-zh);
  margin: 0;
}
.twins p {
  color: var(--txt-muted);
  line-height: 1.6;
  max-width: 23em;
  margin: 12px 0 18px;
}
.taxon {
  padding: clamp(12px, 1.35vw, 24px);
  display: grid;
  grid-template-columns: 49% 1fr;
  gap: 1.3vw;
  align-items: center;
  color: inherit;
  text-decoration: none;
}
.taxon img {
  width: 100%;
  height: auto;
  border-radius: 50%;
  outline: 1px solid var(--bd);
  outline-offset: 5px;
}
.twins h3 {
  font-size: clamp(1.2rem, 1.85vw, 2.4rem);
}
.taxon i {
  display: block;
  font:
    italic 1rem/1.45 Georgia,
    serif;
  color: var(--txt-muted);
  margin: 6px 0 16px;
  overflow-wrap: anywhere;
}
.taxon strong {
  font-size: 0.94rem;
  color: var(--lens-ink);
}
@media (max-width: 1000px) {
  #main-content .twins {
    grid-template-columns: 1fr 1fr;
    gap: 22px;
  }
  .decision {
    grid-column: 1/-1;
  }
  .decision br {
    display: none;
  }
  .decision p {
    max-width: none;
  }
}
@media (max-width: 640px) {
  .taxon {
    grid-template-columns: 1fr;
    text-align: center;
    gap: 16px;
  }
  .taxon img {
    width: 88%;
    margin: auto;
  }
  .taxon i {
    font-size: 0.86rem;
    min-height: 2.9em;
    margin: 4px 0 8px;
  }
}

@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .taxon img {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .taxon:hover img {
    transform: rotate(-5deg) scale(1.04);
  }
  .taxon:last-child:hover img {
    transform: rotate(5deg) scale(1.04);
  }
}
</style>
