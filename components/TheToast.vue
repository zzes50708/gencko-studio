<script setup>
const props = defineProps({
  show: { type: Boolean, default: false }
})
</script>

<template>
  <Transition name="toast-anim">
    <div v-show="show" class="toast" role="status" aria-live="polite">已複製到剪貼簿</div>
  </Transition>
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
  transform: translateX(-50%);
  /* 🌟 反向變數：達到完美的視覺反差 */
  background: var(--txt);
  color: var(--bg-dark);
  padding: 12px 24px;
  border-radius: 2px;
  max-width: calc(100vw - 32px);
  width: max-content;
  box-sizing: border-box;
  font-family: var(--font-body-zh);
  font-weight: bold;
  font-size: 0.95rem;
  z-index: 999999;
  box-shadow: none;
  pointer-events: none; /* 不阻擋底下的點擊事件 */
  white-space: normal;
  overflow-wrap: anywhere;
  text-align: center;
  line-height: 1.5;
}

/* 🌟 Vue Transition 動畫設定 */
.toast-anim-enter-active,
.toast-anim-leave-active {
  transition:
    opacity var(--motion-duration-ui) var(--motion-ease-out),
    transform var(--motion-duration-ui) var(--motion-ease-out);
}

.toast-anim-leave-active {
  transition-duration: var(--motion-duration-fast);
}

.toast-anim-enter-from,
.toast-anim-leave-to {
  opacity: 0;
  /* 從下方滑出並配合置中的 transform */
  transform: translate(-50%, 8px);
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
  .toast-anim-enter-active,
  .toast-anim-leave-active {
    transition: none;
  }
  .toast-anim-enter-from,
  .toast-anim-leave-to {
    transform: translateX(-50%);
  }
}
</style>
