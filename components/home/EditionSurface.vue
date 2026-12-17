<template>
  <div class="edition-surface site-document-page"><slot /></div>
</template>

<style scoped>
/* 僅供資訊首頁與新手指南共用，主題變數止於頁面根節點。 */
.edition-surface {
  --paper-shadow: var(--ui-float);
  background: var(--bg-dark);
  color: var(--txt);
  overflow-x: clip;
}
.day-mode .edition-surface {
  --paper-shadow: 0 2px 5px rgb(39 58 85 / 5%), 0 12px 35px -14px rgb(39 58 85 / 22%);
  --ui-float: 0 4px 8px rgb(39 58 85 / 6%), 0 20px 38px -12px rgb(39 58 85 / 26%);
  --lens-well: #f5f6f8;
  --card-bg-solid: #fff;
  --btn-secondary-bg: #f0f1f4;
  --btn-secondary-active-bg: #e5e8ed;
  --txt: #25272c;
  --txt-muted: #5c6069;
  --lens-ink: #b83c08;
  --bd: rgb(51 61 80 / 12%);
}
.edition-surface :deep(.btn-app--text) {
  color: var(--lens-ink);
}
.edition-surface :deep(.ui-card) {
  border-radius: 22px;
  background: var(--card-bg-solid);
  box-shadow: var(--paper-shadow);
}
.edition-surface :deep(a:focus-visible) {
  outline: 3px solid var(--lens-ink);
  outline-offset: 3px;
}
@media (prefers-reduced-motion: no-preference) {
  .edition-surface :deep(.ui-card:active) {
    scale: 0.97;
  }
  .edition-surface :deep(.ui-card) {
    transition:
      scale var(--ui-settle) var(--ui-spring),
      translate var(--motion-duration-ui) var(--motion-ease-out),
      box-shadow var(--motion-duration-ui) var(--motion-ease-out);
  }
  @media (min-width: 768px) and (hover: hover) and (pointer: fine) {
    .edition-surface :deep(.ui-card:hover:not(:active)) {
      translate: 0 -5px;
      scale: 1.012;
      box-shadow: var(--ui-float);
    }
  }
  @supports (animation-timeline: view()) {
    .edition-surface :deep(.section-arrival) {
      animation: arrive linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 35%;
    }
  }
}
@keyframes arrive {
  from {
    opacity: 0.6;
    transform: translateY(18px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
</style>
