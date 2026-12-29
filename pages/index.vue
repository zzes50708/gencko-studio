<script setup lang="ts">
import { injectHead } from '#imports'
import StudioLanding from '~/components/hero-preview/StudioLanding.vue'

definePageMeta({ pageTransition: false, layoutTransition: false })

// 品牌頁使用固定底色，主題腳本不應阻塞首屏說明與離開連結。
if (import.meta.server) {
  injectHead().hooks?.hook('tags:resolve', ({ tags }) => {
    // 伺服器不知道使用者是否偏好減少動態，等瀏覽器確認後才下載場景依賴。
    for (let i = tags.length - 1; i >= 0; i--) {
      const tag = tags[i]
      if (tag.tag === 'link' && tag.props.rel === 'prefetch' && tag.props.as === 'script') {
        tags.splice(i, 1)
      }
    }
    const init = tags.find((tag) => tag.tag === 'script' && tag.props.src === '/theme-init.js')
    if (init) init.props.defer = 'defer'
  })
}

// 觸控瀏覽器不一定套用 :active。只在按住入口期間呈現回饋，仍交由原連結導向。
let pressed: HTMLAnchorElement | null = null
function releaseEntry() {
  pressed?.removeAttribute('data-pressed')
  pressed = null
}
function pressEntry(event: PointerEvent) {
  if (event.pointerType !== 'touch' || !event.isPrimary) return
  releaseEntry()
  if (event.target instanceof Element) {
    pressed = event.target.closest<HTMLAnchorElement>('.actions a, dialog a')
    pressed?.setAttribute('data-pressed', '')
  }
}
onBeforeUnmount(releaseEntry)
</script>

<template>
  <StudioLanding
    @pointerdown.capture="pressEntry"
    @pointerup.capture="releaseEntry"
    @pointercancel.capture="releaseEntry"
    @lostpointercapture="releaseEntry"
  />
</template>

<style scoped>
/* 保留六幕自己的導覽與頁尾，離開首頁後恢復網站外框。 */
:global(body:has(#main-content > .dive)),
:global(.cont:has(> #main-content > .dive)) {
  padding: 0 !important;
}
:global(.cont:has(> #main-content > .dive) > footer),
:global(
  .cont:has(> #main-content > .dive)
    :is(.marquee-container, .sticky-nav, .reading-progress-bar, .bottom-nav, .floating-inquire-btn)
) {
  display: none !important;
}
:global(body:has(#main-content > .dive)::before) {
  content: none;
}
:global(html:has(#main-content > .dive)) {
  scrollbar-width: none;
}
</style>

<style>
/* 只調整官網入口的操作層，預覽頁與六幕鏡頭共用的行程維持原值。 */
#main-content > .dive {
  & header {
    top: max(12px, 2vh, env(safe-area-inset-top));
  }
  & footer {
    bottom: max(12px, 2vh, env(safe-area-inset-bottom));
  }
  & .caption {
    text-shadow: 0 2px 8px #08090b;
  }
  & .actions {
    gap: clamp(10px, 2vw, 24px);
  }
  & .actions .fact {
    text-wrap: balance;
  }
  & .tools,
  & .meter {
    gap: 10px;
  }
  & nav {
    right: max(7px, var(--edge) - 19px);
  }
  & nav button:focus-visible,
  & dialog :focus-visible {
    outline: 2px solid #ff9a52;
    outline-offset: 2px;
  }
  & dialog {
    padding: clamp(12px, 3vh, 32px) clamp(16px, 5vw, 32px);
    scroll-padding: 8px;
  }
  & dialog button {
    margin-bottom: 12px;
  }
  & dialog a {
    min-height: clamp(48px, 7vh, 68px);
    gap: 10px;
  }
  & dialog small {
    text-align: right;
  }

  @media (min-height: 521px) {
    & .caption {
      top: auto;
      bottom: max(76px, 10vh, calc(env(safe-area-inset-bottom) + 60px));
      left: var(--edge);
      right: var(--edge);
      transform: none;
    }
  }
  @media (min-width: 960px) and (min-height: 521px) {
    & nav button {
      width: 168px;
      justify-content: flex-end;
      padding-right: 18px;
    }
    & nav button::before {
      content: attr(title);
      position: absolute;
      right: 78px;
      color: #f5e6d5;
      text-shadow:
        0 1px 4px #08090b,
        0 0 8px #08090b;
      font: 14px var(--font-heading-zh);
      letter-spacing: 0.06em;
    }
    & nav button:is([aria-current], :focus-visible)::before {
      color: #ffae70;
    }
    & nav small {
      opacity: 0.85;
      right: 52px;
    }
  }
  @media (max-width: 540px) {
    & .screen {
      --edge: 5vw;
    }
    & .label {
      gap: 10px;
      letter-spacing: 0.08em;
    }
    & .label i {
      width: 8vw;
    }
    & .actions a.btn-app {
      gap: 6px;
      padding-inline: 12px;
      flex-shrink: 0;
    }
    & .actions .fact {
      max-width: none;
      letter-spacing: normal;
    }
    & .tools button,
    & footer button {
      gap: 8px;
      font-size: 12px;
      letter-spacing: 0.04em;
    }
  }
  @media (max-height: 520px) {
    & header {
      top: max(6px, env(safe-area-inset-top));
    }
    & footer {
      bottom: max(6px, env(safe-area-inset-bottom));
    }
    & .caption {
      top: 50%;
      bottom: auto;
      left: var(--edge);
      right: 64px;
      transform: translateY(-50%);
    }
    & .label {
      min-height: 30px;
    }
    & nav {
      max-height: calc(100dvh - 112px);
      overflow-y: auto;
      padding: 4px;
      scroll-padding: 4px;
    }
  }
  /* 橫放時讓六個觸控目標同時可見，避免與場景手勢爭用捲動。 */
  @media (max-height: 392px) {
    & nav {
      display: grid;
      grid-template-columns: repeat(2, 44px);
    }
    & .caption {
      right: 108px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    & .ready .actions a,
    & dialog a {
      transition:
        transform var(--ui-settle) var(--ui-spring),
        box-shadow var(--motion-duration-ui) var(--motion-ease-out);
    }
    & :is(.ready .actions, dialog) a:is(:active, :focus-visible, [data-pressed]) {
      transform: perspective(540px) translateY(-3px) rotateY(-7deg);
      box-shadow:
        inset 0 1px #ffbc77,
        0 5px 18px #e96e2238;
    }
    & .ready .actions a[data-pressed],
    & dialog a[data-pressed] {
      transition: none;
    }
    @media (hover: hover) and (pointer: fine) {
      & :is(.ready .actions, dialog) a:hover {
        transform: perspective(540px) translateY(-3px) rotateY(-7deg);
        box-shadow:
          inset 0 1px #ffbc77,
          0 5px 18px #e96e2238;
      }
    }
  }
}
</style>
