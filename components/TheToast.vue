<script setup>
import { useMainStore } from '~/stores/useMainStore'
const store = useMainStore()
defineProps({
  show: { type: Boolean, default: false }
})
</script>

<template>
  <div class="toast" :data-visible="show" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path pathLength="1" d="m4 12 5 5L20 6" />
    </svg>
    已複製到剪貼簿
  </div>
  <span class="sr-only" role="status" aria-live="polite">{{ show && store.announceToast ? '已複製到剪貼簿' : '' }}</span>
</template>

<style scoped>
/*
  [局部樣式與全域整合]
  已將原本散落於 style.css 的提示氣泡樣式抽回。
  利用反向變數 (背景用文字色，文字用背景色) 達到完美的日夜高對比。
*/
.toast {
  position: fixed;
  /* 配合底部安全區與導航列，讓提示氣泡浮在偏下方但不會被擋住 */
  bottom: calc(100px + env(safe-area-inset-bottom, 0px));
  left: 50%;
  transform: translate(-50%, 8px);
  opacity: 0;
  visibility: hidden;
  transition:
    opacity var(--motion-duration-fast) var(--motion-ease-out),
    transform var(--motion-duration-fast) var(--motion-ease-out),
    visibility 0s linear var(--motion-duration-fast);
  /* 🌟 反向變數：達到完美的視覺反差 */
  background: var(--txt);
  color: var(--bg-dark);
  padding: 12px 24px;
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 24px;
  max-width: calc(100vw - 32px);
  width: max-content;
  box-sizing: border-box;
  font-family: var(--font-body-zh);
  font-weight: bold;
  font-size: 0.95rem;
  z-index: 999999;
  box-shadow: inset 0 1px rgb(255 255 255 / 20%), 0 8px 24px rgb(0 0 0 / 16%);
  pointer-events: none; /* 不阻擋底下的點擊事件 */
  white-space: normal;
  overflow-wrap: anywhere;
  text-align: center;
  line-height: 1.5;
}

.toast[data-visible="true"] {
  opacity: 1;
  transform: translateX(-50%);
  visibility: visible;
  transition-duration: var(--motion-duration-ui), var(--motion-duration-ui), 0s;
  transition-delay: 0s;
}

@media (prefers-reduced-motion: no-preference) {
  .toast path { stroke-dasharray: 1; stroke-dashoffset: 1; }
  .toast[data-visible="true"] path {
    stroke-dashoffset: 0;
    transition: stroke-dashoffset var(--motion-duration-ui) var(--motion-ease-out);
  }
}
@media (max-width: 768px) {
  .toast {
    font-size: 0.9rem;
    padding: 10px 20px;
    /* 手機版稍微調低，因為底部導航列佔了空間 */
    bottom: calc(85px + env(safe-area-inset-bottom, 0px));
  }
}
@media (prefers-reduced-motion: reduce) {
  .toast,
  .toast[data-visible="true"] {
    transform: translateX(-50%);
    transition: none;
  }
}
</style>
