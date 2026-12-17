<script setup lang="ts">
import { computed, ref } from 'vue'
import { PREPARATION_ITEMS } from '~/utils/customer-guidance'

// 項目取自新手頁既有用品說明；勾選只代表用品備妥，不作飼養資格判定。
const items = PREPARATION_ITEMS
const icons: Record<string, string> = {
  飼養箱: 'M2 6h20v14H2zM2 10h20M12 10v10M5 8h2m2 0h2m2 0h2m2 0h2',
  底材: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  加熱設備: 'M3 17h18v4H3zM7 14C2 10 11 7 7 3M12 14c-5-4 4-7 0-11M17 14c-5-4 4-7 0-11',
  溫控器: 'M3 4h18v16H3zM6 7h12v6H6zM7 16h1m4 0h1m4 0h1',
  溫度計: 'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M12 9v9M18 6h3m-3 4h2',
  濕度計: 'M12 2C8 8 4 11 4 15a8 8 0 0 0 16 0c0-4-4-7-8-13ZM9 18l6-6M9 12h.1M15 18h.1',
  '冷、熱區躲避屋': 'M2 19V14a10 10 0 0 1 20 0v5h-6v-4a4 4 0 0 0-8 0v4zM6 9l2-1',
  濕躲避處: 'M2 21a10 9 0 0 1 20 0h-6a4 4 0 0 0-8 0zM12 2q-6 8 0 8t0-8Z',
  水盆: 'M2 12h20q-1 8-10 8T2 12ZM4 8q2-2 4 0t4 0t4 0t4 0',
  餌料: 'M7 10a5 5 0 0 1 10 0v6a5 5 0 0 1-10 0zM7 10h10M12 10v11M10 5L8 2m6 3 2-3M4 8l3 3m10 0 3-3M3 14h4m10 0h4M4 20l3-3m10 0 3 3',
  純鈣粉: 'M6 3h12v4H6zM7 7l-2 4v10h14V11l-2-4M5 13h14M9 17h6',
  適用的營養補充品: 'M8 2h8v4H8zM8 6L5 10v11h14V10l-3-4M12 11v7m-3.5-3.5h7'
}
const checked = ref<string[]>([])
const progress = computed(() => checked.value.length / items.length)
const groups = [
  { title: '箱體與躲避處', entries: [items[0], items[1], items[6], items[7]] },
  { title: '加熱與監測', entries: items.slice(2, 6) },
  { title: '飲水與餵食', entries: items.slice(8) }
]
</script>
<template>
  <section class="kit" aria-label="到家前用品清單">
    <header>
      <div
        class="meter"
        role="progressbar"
        aria-label="用品準備進度"
        :aria-valuenow="checked.length"
        :aria-valuemax="items.length"
        aria-valuemin="0"
      >
        <svg viewBox="0 0 60 60" aria-hidden="true">
          <circle cx="30" cy="30" r="26" />
          <circle
            cx="30"
            cy="30"
            r="26"
            pathLength="100"
            stroke-dasharray="100"
            :stroke-dashoffset="100 - progress * 100"
          />
        </svg>
        <b :key="checked.length" class="ui-number ui-refresh">{{ checked.length }}</b>
      </div>
      <div>
        <h3>到家前用品清單</h3>
        <span class="preparation-count" role="status">
          已備妥 {{ checked.length }} / {{ items.length }} 項
        </span>
      </div>
    </header>
    <fieldset v-for="group in groups" :key="group.title">
      <legend>{{ group.title }}</legend>
      <div class="supplies">
        <label
          v-for="item in group.entries"
          :key="item"
          class="ui-choice"
          :class="{ 'is-checked': checked.includes(item) }"
        >
          <input v-model="checked" type="checkbox" :value="item" />
          <svg aria-hidden="true" viewBox="0 0 24 24"><path :d="icons[item]" /></svg>
          <span>{{ item }}</span>
        </label>
      </div>
    </fieldset>
    <p>勾選只記錄本次頁面的用品進度。備齊後，還要確認環境穩定與到家安排。</p>
  </section>
</template>
<style scoped>
#main-content .kit {
  background: var(--card-bg-solid);
  border-radius: 18px;
  padding: clamp(16px, 2vw, 36px);
  min-width: 0;
  margin: 0;
}
.kit header,
.supplies label {
  display: flex;
  align-items: center;
  gap: 14px;
}
.kit h3 {
  margin: 0 0 3px;
  font-size: 1.3rem;
}
.meter {
  position: relative;
  display: grid;
  place-items: center;
  width: 62px;
  aspect-ratio: 1;
  color: var(--lens-ink);
  font-size: 1.35rem;
}
.meter svg {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
  fill: none;
  stroke: var(--bd);
  stroke-width: 5;
}
.meter circle + circle {
  stroke: var(--pri);
}
.preparation-count,
.kit p {
  color: var(--txt-muted);
  font-size: 0.9rem;
  line-height: 1.6;
}
.kit p {
  margin: 16px 0 0;
}
fieldset {
  border: 0;
  min-width: 0;
  padding: 0;
  margin: 18px 0 0;
}
legend {
  padding: 0;
  font-weight: 700;
  margin-bottom: 8px;
}
.supplies {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.supplies label {
  position: relative;
  flex-direction: column;
  align-items: start;
  justify-content: start;
  gap: 7px;
  padding: 12px 10px;
  border: 1px solid var(--bd);
  border-radius: 10px;
  cursor: pointer;
  font-size: 0.92rem;
  line-height: 1.45;
}
html:not(.day-mode) .supplies input {
  color-scheme: dark;
}
.supplies input {
  position: absolute;
  right: 10px;
  top: 12px;
  width: 19px;
  height: 19px;
  accent-color: var(--pri);
  opacity: 1;
  margin: 0;
  cursor: pointer;
}
.supplies svg {
  width: 24px;
  fill: none;
  stroke: var(--lens-ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.supplies label:focus-within {
  outline: 2px solid var(--pri);
  outline-offset: 2px;
}
.supplies label.is-checked {
  border-color: var(--pri);
  background: color-mix(in srgb, var(--pri) 9%, transparent);
}
@media (max-width: 680px) {
  .supplies {
    grid-template-columns: 1fr 1fr;
  }
  .supplies label {
    font-size: 0.86rem;
  }
  .kit h3 {
    font-size: 1.15rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .meter circle + circle {
    transition: stroke-dashoffset var(--motion-duration-ui) var(--motion-ease-out);
    stroke-linecap: round;
  }
  .supplies label {
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-out),
      border-color var(--motion-duration-fast) var(--motion-ease-out),
      scale var(--ui-settle) var(--ui-spring);
  }
  .supplies label:active {
    scale: 0.96;
    transition-duration: var(--motion-duration-press);
  }
  .supplies svg {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .supplies .is-checked svg {
    transform: translateX(3px) rotate(-7deg) scale(1.12);
  }
  @media (min-width: 768px) and (hover: hover) and (pointer: fine) {
    .supplies label:hover {
      border-color: var(--lens-ink);
    }
  }
}
</style>
