<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  tilted: boolean
  action: 'return' | 'stop' | 'orbit' | null
  progress: number
  height: number
  docked: boolean
  offset: number
  streetView: boolean
  paused: boolean
  landmarksOpen: boolean
  simulation: boolean
}>()
defineEmits<{
  view: [tilted: boolean]
  rotate: []
  overview: []
  action: []
  toggleMotion: []
  landmarks: []
}>()

const labels = { return: '回到院所', stop: '停止環繞', orbit: '360° 環繞' }
const actionPosition = computed(() => {
  // 讓按鈕停靠在可見地圖內，避開圖資署名、定位點及下方資訊卡。
  const { height, docked, offset } = props
  if (height < 310 || (docked && height < 540)) return { left: '10px', top: '74px' }
  const reserved = docked ? Math.min(216, height * 0.34) + 64 : 64
  return {
    top: height - reserved - 56 + 'px',
    left: `calc(50% + ${offset}px)`,
    transform: 'translateX(-50%)'
  }
})
</script>

<template>
  <div class="map-views" role="group" aria-label="地圖視角">
    <div class="ui-segments" :style="{ '--selected': tilted ? 1 : 0 }">
      <button
        type="button"
        class="ui-press ui-compact"
        aria-label="2D 俯視"
        :aria-pressed="!tilted"
        @click="$emit('view', false)"
      >
        2D
      </button>
      <button
        type="button"
        class="ui-press ui-compact"
        aria-label="3D 立體"
        :aria-pressed="tilted"
        @click="$emit('view', true)"
      >
        3D
      </button>
    </div>
    <button
      class="ui-press ui-compact"
      type="button"
      :aria-expanded="landmarksOpen"
      aria-label="附近地標與圖資說明"
      @click="$emit('landmarks')"
    >
      地標
    </button>
    <button
      v-if="streetView && simulation"
      class="ui-press ui-compact"
      type="button"
      :aria-label="paused ? '繼續行人、車流與樹木擺動' : '暫停行人、車流與樹木擺動'"
      :title="paused ? '繼續街景動態' : '暫停街景動態'"
      @click="$emit('toggleMotion')"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
        <path v-if="paused" d="M6 4v16l14-8z" />
        <path v-else d="M6 4h4v16H6zm8 0h4v16h-4z" />
      </svg>
    </button>
    <button
      class="ui-press ui-compact"
      type="button"
      aria-label="旋轉視角 45 度"
      title="旋轉視角 45 度"
      @click="$emit('rotate')"
    >
      <svg
        width="23"
        height="23"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M15 6.4C19 7.1 22 9 22 12c0 3-4.5 5.5-10 5.5S2 15 2 12c0-2.6 3-4.7 7-5.5M6 4l3 2.5-2.5 3"
        />
        <path d="M12 10v4" />
      </svg>
    </button>
    <button
      class="ui-press ui-compact"
      type="button"
      aria-label="回到全台"
      @click="$emit('overview')"
    >
      全台
    </button>
  </div>
  <button
    v-if="action"
    class="map-camera-action btn-app btn-app--pill"
    :class="action === 'orbit' ? 'btn-app--primary' : 'btn-app--secondary'"
    :style="actionPosition"
    type="button"
    :aria-label="labels[action]"
    @click="$emit('action')"
  >
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g v-if="action === 'return'" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
      </g>
      <g v-else>
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          stroke-width="1.75"
          :opacity="action === 'stop' ? 0.25 : 1"
        />
        <path v-if="action === 'orbit'" d="M9.5 7.5 17 12l-7.5 4.5Z" fill="currentColor" />
        <g v-else>
          <circle
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            stroke-width="2"
            pathLength="1"
            stroke-dasharray="1"
            :stroke-dashoffset="1 - progress"
            transform="rotate(-90 12 12)"
          />
          <rect x="8" y="8" width="8" height="8" rx="1.5" fill="currentColor" />
        </g>
      </g>
    </svg>
    {{ labels[action] }}
  </button>
</template>

<style scoped>
.map-camera-action {
  position: absolute;
  white-space: nowrap;
}
.map-camera-action.btn-app--secondary {
  background-color: var(--card-bg-solid);
}
.map-views {
  position: absolute;
  top: 10px;
  right: 64px;
  display: flex;
  align-items: center;
  padding-inline-end: 4px;
  border: 1px solid var(--bd);
  border-radius: 999px;
  background: var(--card-bg-solid);
  box-shadow: var(--ui-rim), var(--ui-float);
  font-size: 14px;
  font-weight: 650;
  color: var(--txt);
}
.map-views button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
}
.map-views > button {
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.map-views button[aria-expanded='true'] {
  color: var(--pri);
}
@media (max-width: 355px) {
  .map-views {
    right: 54px;
  }
  .map-views button {
    width: 41px;
  }
}
.map-views button:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: -2px;
}
.ui-segments > button[aria-pressed='true'] {
  color: var(--pri);
}
</style>
