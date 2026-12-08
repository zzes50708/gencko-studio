<script setup lang="ts">
import { PURCHASE_RULES } from '~/utils/customer-guidance'
</script>

<template>
  <section
    id="purchase-rules"
    aria-label="購買與售後規定"
    class="purchase-policy"
    tabindex="-1"
  >
    <h2>購買與售後規定</h2>
    <table class="rules-table" role="table" aria-label="購買與售後規定">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">情況</th>
          <th scope="col" role="columnheader">要做什麼</th>
          <th scope="col" role="columnheader">期限或條件</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <tr v-for="rule in PURCHASE_RULES" :id="rule.id" :key="rule.id" role="row" tabindex="-1">
          <th scope="row" role="rowheader">
            <span class="mobile-label" aria-hidden="true">情況</span>
            {{ rule.situation }}
          </th>
          <td role="cell">
            <span class="mobile-label" aria-hidden="true">要做什麼</span>
            {{ rule.action }}
          </td>
          <td role="cell">
            <span class="mobile-label" aria-hidden="true">期限或條件</span>
            {{ rule.condition }}
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.purchase-policy {
  margin-block: 20px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.purchase-policy,
.rules-table tr {
  scroll-margin-top: calc(var(--site-nav-height, 64px) + 16px);
}
.purchase-policy h2 {
  margin-block: 0 12px;
  font-size: 1.15rem;
}
.rules-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
.rules-table th,
.rules-table td {
  padding: 12px;
  border-block-end: 1px solid var(--bd);
  text-align: start;
  vertical-align: top;
}
.rules-table thead {
  background: var(--card-bg-solid);
}
.rules-table thead th:first-child {
  width: 21%;
}
.rules-table thead th:last-child {
  width: 32%;
}
.rules-table tr:focus {
  outline: 2px solid var(--pri);
  outline-offset: -2px;
}
.mobile-label {
  display: none;
}
@media (max-width: 767px) {
  .purchase-policy,
  .rules-table tr {
    scroll-margin-top: 12px;
  }
  .rules-table,
  .rules-table tbody,
  .rules-table tbody tr,
  .rules-table tbody th,
  .rules-table tbody td {
    display: block;
  }
  .rules-table thead {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .rules-table tbody tr {
    margin-block-end: 12px;
    padding: 10px;
    border: 1px solid var(--bd);
  }
  .rules-table tbody th,
  .rules-table tbody td {
    padding: 4px;
    border: 0;
  }
  .mobile-label {
    display: block;
    color: var(--txt-muted);
    font-size: 0.82rem;
    font-weight: 700;
  }
}
</style>
