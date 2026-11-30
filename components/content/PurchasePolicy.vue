<script setup>
import { PURCHASE_POLICY } from '~/utils/customer-guidance'
const rows = [
  ['出貨前確認', PURCHASE_POLICY.health],
  ['交付方式', PURCHASE_POLICY.shipping],
  ['開箱與回報', PURCHASE_POLICY.preparation],
  ['運送異常', PURCHASE_POLICY.transport],
  ['已告知與未告知缺陷', PURCHASE_POLICY.defects],
  ['發色差異', PURCHASE_POLICY.color],
  ['訂金與保留', PURCHASE_POLICY.reservation]
]
</script>
<template>
  <section aria-label="購買與售後規定" class="purchase-policy">
    <h2>購買與售後規定</h2>
    <dl>
      <div v-for="[title, body] in rows" :key="title">
        <dt>{{ title }}</dt>
        <dd>{{ body }}</dd>
      </div>
    </dl>
    <NuxtLink no-prefetch to="/faq?category=purchase">查看完整購買問答 →</NuxtLink>
  </section>
</template>
<style scoped>
.purchase-policy {
  margin-block: 20px;
  line-height: 1.7;
}
h2 {
  font-size: 1rem;
}
dl > div {
  padding-block: 10px;
  border-bottom: 1px solid var(--bd);
}
dt {
  font-weight: 700;
}
dd {
  margin: 4px 0 0;
  color: var(--txt-muted);
  overflow-wrap: anywhere;
}
a {
  display: inline-block;
  padding-block: 12px;
}
</style>
