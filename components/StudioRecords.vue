<script setup>
import records from '~/data/studio-records.json'
import { isFeaturedAnimal } from '~/utils/featured-animal'
const props = defineProps({ item: { type: Object, required: true } })
const hidden = useCatalogPriceVisibility()
const profile = computed(() => records.profiles.find((x) => x.id === props.item.ID))
const months = computed(() =>
  hidden.value || isFeaturedAnimal(props.item)
    ? []
    : records.trends
        .filter((x) => x.species === props.item.Species && x.morph === props.item.Morph)
        .slice(0, 12)
)
</script>
<template>
  <section v-if="profile || months.length" class="provenance" aria-label="工作室公開紀錄">
    <template v-if="profile?.video">
      <h2>個體實拍 · {{ profile.filmed }}</h2>
      <video
        :key="profile.video"
        aria-label="個體外觀實拍"
        controls
        playsinline
        preload="none"
        :src="profile.video"
      ></video>
    </template>
    <template v-if="profile?.parents.length">
      <h2>親代與繁殖紀錄</h2>
      <article v-for="parent in profile.parents" :key="parent.label">
        <img
          v-if="parent.photo"
          :src="parent.photo"
          :alt="parent.label + ' ' + parent.id"
          loading="lazy"
          width="160"
          height="160"
        />
        <h3>{{ parent.label }} · {{ parent.id }}</h3>
        <p v-if="parent.genes.length">{{ parent.genes.join('、') }}</p>
        <p v-if="parent.pairing">{{ parent.pairing }}</p>
      </article>
    </template>
    <template v-if="months.length">
      <h2>{{ item.Morph }} · 工作室成交紀錄</h2>
      <p>
        同物種、同品系每月已付款的成交中位數。只顯示至少五筆獲准公開的月份，個體條件與價格各有差異。
      </p>
      <table>
        <thead>
          <tr>
            <th>月份</th>
            <th>筆數</th>
            <th>中位數（NT$）</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in months" :key="m.month">
            <th scope="row">{{ m.month }}</th>
            <td>{{ m.count }}</td>
            <td>{{ m.median.toLocaleString('zh-TW') }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </section>
</template>
<style scoped>
.provenance {
  margin-block: 32px;
  overflow-wrap: anywhere;
}
video {
  width: 100%;
  max-height: 65vh;
}
img {
  object-fit: cover;
  border-radius: 16px;
}
table {
  width: 100%;
  text-align: left;
}
td,
th {
  padding: 8px 4px;
  border-bottom: 1px solid var(--bd);
}
</style>
