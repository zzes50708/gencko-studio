<script setup>
const tools = [
  {
    to: '/genes',
    name: '基因圖鑑',
    text: '用名稱查特徵與遺傳方式',
    icon: 'M4 3Q9 2 12 5Q15 2 20 3V19Q15 18 12 21Q9 18 4 19ZM12 5V21M7 8L9 9M7 12L9 13M15 9L17 8M15 13L17 12'
  },
  {
    to: '/calculator',
    name: '基因計算',
    text: '選擇親代，預測後代的基因組合',
    icon: 'M5 3C5 13 19 11 19 21M19 3C19 13 5 11 5 21M6 6H18M6 18H18M9 9H15M9 15H15'
  },
  {
    to: '/hospital',
    name: '特寵醫院',
    text: '依所在地區找院所與聯絡方式',
    icon: 'M20 10Q20 15 12 22Q4 15 4 10A8 8 0 1 1 20 10ZM9 10H15M12 7V13'
  }
]
</script>
<template>
  <section class="workbench section-arrival" aria-labelledby="home-tools-title">
    <h2 id="home-tools-title">選育與照護工具</h2>
    <div class="instruments">
      <NuxtLink
        v-for="tool in tools"
        :key="tool.to"
        no-prefetch
        :to="tool.to"
        class="instrument ui-card"
      >
        <svg class="symbol" viewBox="0 0 24 24" aria-hidden="true"><path :d="tool.icon" /></svg>
        <div>
          <h3>{{ tool.name }}</h3>
          <p>{{ tool.text }}</p>
        </div>
        <svg class="arrow" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 18 18 6M6 6h12v12" />
        </svg>
      </NuxtLink>
    </div>
  </section>
</template>
<style scoped>
#main-content .workbench {
  margin: 0;
  padding: var(--space) 0 0;
}
.workbench h2 {
  font: 800 clamp(1.6rem, 2.6vw, 3.5rem)/1.25 var(--font-heading-zh);
  margin: 0 0 18px;
}
.instruments {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(12px, 1.35vw, 26px);
}
.instrument {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: clamp(12px, 1.25vw, 22px);
  padding: clamp(18px, 2vw, 34px);
  text-decoration: none;
  color: inherit;
}
.instrument svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.symbol {
  width: clamp(44px, 4vw, 60px);
  padding: 11px;
  box-sizing: border-box;
  background: color-mix(in srgb, var(--pri) 10%, transparent);
  border-radius: 17px;
  color: var(--lens-ink);
}
.arrow {
  width: 20px;
  color: var(--txt-muted);
}
.instrument h3 {
  margin: 0;
  font: 700 clamp(1.12rem, 1.45vw, 1.8rem)/1.35 var(--font-body-zh);
}
.instrument p {
  margin: 4px 0 0;
  font-size: 0.94rem;
  line-height: 1.55;
  color: var(--txt-muted);
  text-wrap: pretty;
}
@media (min-width: 768px) and (max-width: 1100px) {
  .instrument {
    grid-template-columns: 1fr auto;
    align-content: start;
  }
  .instrument div {
    grid-row: 2;
    grid-column: 1/-1;
  }
}
@media (max-width: 767px) {
  .workbench h2 {
    font-size: 1.35rem;
    margin-bottom: 12px;
  }
  .instruments {
    grid-template-columns: 1fr;
  }
  .instrument {
    padding: 16px;
  }
  .instrument p {
    font-size: 0.87rem;
  }
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .instrument svg {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  .instrument:hover .symbol {
    transform: rotate(-6deg) scale(1.06);
  }
  .instrument:hover .arrow {
    transform: translate(3px, -3px);
  }
}
</style>
