<script setup>
defineProps({ isDayMode: { type: Boolean, required: true } })
defineEmits(['toggle'])
</script>

<template>
  <button
    type="button"
    class="theme-switch"
    role="switch"
    aria-label="夜間模式"
    :aria-checked="!isDayMode"
    @click="$emit('toggle')"
  >
    <span class="theme-switch-track" aria-hidden="true">
      <span class="theme-switch-thumb" />
      <svg class="theme-switch-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      </svg>
      <svg class="theme-switch-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">
        <path d="M20.5 15A8.5 8.5 0 0 1 9 3.5 8.5 8.5 0 1 0 20.5 15Z" />
      </svg>
    </span>
  </button>
</template>

<style scoped>
.theme-switch {
  --theme-switch-slot: 32px;
  --theme-switch-inset: 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: max-content;
  min-height: var(--control-min-height);
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
}
.theme-switch:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 3px;
}
.theme-switch-track {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, var(--theme-switch-slot));
  grid-auto-rows: var(--theme-switch-slot);
  place-items: center;
  padding: var(--theme-switch-inset);
  border: 1px solid color-mix(in srgb, var(--bd-solid), var(--txt-muted) 32%);
  border-radius: inherit;
  background-color: var(--btn-secondary-bg);
  transition: scale var(--motion-duration-fast) var(--motion-ease-out);
}
.theme-switch:active:not(:focus-visible) .theme-switch-track {
  scale: 0.96;
}
.theme-switch:active .theme-switch-thumb {
  background-color: color-mix(in srgb, var(--pri-btn) 86%, black);
}
.theme-switch-thumb {
  position: absolute;
  inset: var(--theme-switch-inset) auto auto var(--theme-switch-inset);
  width: var(--theme-switch-slot);
  height: var(--theme-switch-slot);
  border-radius: 50%;
  background-color: var(--pri-btn);
  background-image: var(--ui-gloss);
  box-shadow: var(--ui-rim), 0 2px 5px rgb(0 0 0 / 20%);
  transform: translateX(100%);
  transition: transform var(--ui-settle) var(--ui-spring), background-color var(--transition);
}
:global(html.day-mode .theme-switch-thumb) {
  transform: translateX(0);
}
.theme-switch-track svg {
  position: relative;
  width: 19px;
  height: 19px;
  transition: color var(--transition);
}
.theme-switch-sun,
.theme-switch-moon {
  color: var(--txt-muted);
}
.theme-switch-moon {
  color: #fff;
}
:global(html.day-mode .theme-switch-sun) {
  color: #fff;
}
:global(html.day-mode .theme-switch-moon) {
  color: var(--txt-muted);
}
@media (prefers-reduced-motion: reduce) {
  .theme-switch-thumb,
  .theme-switch-track,
  .theme-switch-track svg {
    transition: none;
  }
  .theme-switch:active:not(:focus-visible) .theme-switch-track {
    scale: none;
  }
}
</style>
