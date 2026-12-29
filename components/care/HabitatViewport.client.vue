<script setup lang="ts">
import { TresCanvas } from '@tresjs/core'
import { ACESFilmicToneMapping, PCFShadowMap } from 'three'
import HabitatScene from './HabitatScene.vue'
import type { HabitatConfig, HabitatCommand, HabitatPartId } from '~/utils/habitat-parts'

defineProps<{
  playing: boolean
  zone: number
  config: HabitatConfig
  selected: HabitatPartId
  roof: boolean
  command: HabitatCommand
  reducedMotion: boolean
  touchMode: boolean
}>()
const emit = defineEmits<{
  temperature: [zone: number]
  select: [id: HabitatPartId]
  ready: []
  error: []
  change: []
  pins: [{ x: number; y: number }[]]
}>()
</script>

<template>
  <TresCanvas
    clear-color="#ffffff"
    :clear-alpha="0"
    :alpha="true"
    :antialias="true"
    :dpr="touchMode ? [1, 1] : [1, 1.5]"
    render-mode="on-demand"
    :shadows="true"
    :shadow-map-type="PCFShadowMap"
    :tone-mapping="ACESFilmicToneMapping"
    :tone-mapping-exposure="1.1"
    @error="emit('error')"
  >
    <HabitatScene
      :config="config"
      :zone="zone"
      :playing="playing"
      :selected="selected"
      :roof="roof"
      :command="command"
      :reduced-motion="reducedMotion"
      :touch-mode="touchMode"
      @pins="emit('pins', $event)"
      @temperature="emit('temperature', $event)"
      @select="emit('select', $event)"
      @ready="emit('ready')"
      @change="emit('change')"
    />
  </TresCanvas>
</template>
