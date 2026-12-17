<script setup lang="ts">
import type { Runtime, Control } from './controls'
import { TresCanvas } from '@tresjs/core'
import PreviewScene from './PreviewScene.vue'
defineProps<{
  runtime: Runtime
  control: Control
  progress: number
  compact: boolean
  pointer: { x: number; y: number }
}>()
const dpr = Math.min(window.devicePixelRatio || 1, 1.6)
const emit = defineEmits<{
  chapter: [index: number]
  playhead: [value: number]
  ready: []
  unavailable: []
}>()
</script>
<template>
  <TresCanvas
    :dpr="compact ? Math.min(dpr, 1.32) : dpr"
    clear-color="#080809"
    :antialias="false"
    :style="{ pointerEvents: 'none', touchAction: 'auto' }"
    @error="emit('unavailable')"
    @webglcontextlost.capture="emit('unavailable')"
  >
    <PreviewScene
      :runtime="runtime"
      :control="control"
      :progress="progress"
      :compact="compact"
      :pointer="pointer"
      @playhead="emit('playhead', $event)"
      @chapter="emit('chapter', $event)"
      @ready="emit('ready')"
      @unavailable="emit('unavailable')"
    />
  </TresCanvas>
</template>
