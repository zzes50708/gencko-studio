<script setup lang="ts">
import { useElementVisibility, usePreferredReducedMotion } from '@vueuse/core'

const props = defineProps<{ probability: number | null }>()
const root = ref<HTMLElement>()
const visible = useElementVisibility(root)
const reduced = usePreferredReducedMotion()
const target = computed(() => (props.probability ?? 0) * 100)
const shown = ref(0)
const format = (value: number) => value > 0 && value < 0.01 ? '<0.01' : String(Number(value.toFixed(2)))

// A single clock keeps the readout and needle in sync, including mid-flight reversals.
watch([target, visible, reduced], ([end, inView, motion], _, cleanup) => {
  if (motion === 'reduce' || props.probability == null) {
    shown.value = end
    return
  }
  if (!inView || shown.value === end) return
  const start = shown.value
  const then = performance.now()
  let frame: number
  function tick(now: number) {
    const t = Math.min(1, Math.max(0, (now - then) / 720))
    shown.value = t === 1 ? end : start + (end - start) * (1 - (1 - t) ** 3)
    if (t < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  cleanup(() => cancelAnimationFrame(frame))
})
</script>

<template>
  <div ref="root" class="chance" :class="{ pending: probability == null }">
    <span class="sr-only">{{ probability == null ? '尚未計算' : format(target) + '%' }}</span>
    <strong aria-hidden="true">{{ probability == null ? '—' : format(shown) }}<small v-if="probability != null">%</small></strong>
    <div class="dial" aria-hidden="true" :style="{ '--level': shown + '%', '--fraction': shown / 100 }">
      <div class="trough"><div class="fill" /></div>
      <div class="marks">
        <i v-for="i in 21" :key="i"><span v-if="(i-1) % 5 === 0">{{ (i-1)*5 }}</span></i>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chance {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  min-width: 0;
  font-family: system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  color: var(--txt);
}
.chance strong {
  color: var(--lens-ink);
  line-height: 1;
  font-size: clamp(22px, 2vw, 30px);
  letter-spacing: -.045em;
  white-space: nowrap;
}
.chance small { font-size: .6em; margin-left: 2px; }
.dial { flex: 1; min-width: 0; margin: 0 10px 0 2px; padding-top: 3px; }
.trough {
  position: relative;
  height: 13px;
  border-radius: 20px;
  background: color-mix(in srgb, var(--txt) 17%, transparent);
  box-shadow: inset 0 2px 4px #0003, 0 1px var(--lens-light);
}
.fill {
  width: 100%;
  transform-origin: left;
  transform: scaleX(var(--fraction));
  height: 100%;
  background: linear-gradient(90deg,#c33406,#ff631b 65%,#ffab57);
  box-shadow: inset 0 1px 2px #fff8, inset 0 -2px 3px #86270042, 0 2px 7px #ed5c163b;
  border-radius: inherit;
}
.chance:not(.pending) .trough::after {
  content: "";
  position: absolute;
  top: -3px;
  left: var(--level);
  transform: translateX(-50%);
  width: 6px;
  height: 19px;
  background: white;
  border: 2px solid var(--pri-btn);
  box-shadow: 0 2px 4px #0003;
  border-radius: 6px;
}
.marks { display: flex; justify-content: space-between; margin-top: 5px; height: 26px; }
.marks i { position: relative; width: 1px; height: 5px; background: var(--txt-muted); }
.marks i:nth-child(5n+1) { height: 9px; width: 2px; background: var(--txt); }
.marks span { white-space: nowrap; width: max-content; position: absolute; left: 50%; transform: translateX(-50%); top: 12px; font: 600 11px/1 system-ui; }
@media (max-width: 380px) { .chance { gap: 10px; } }
</style>
