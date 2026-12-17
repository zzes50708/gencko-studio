<script setup lang="ts">
import { brandDialog } from '~/utils/brand-dialog'

const { active, settle } = brandDialog
const dialog = useNativeModal(() => !!active.value)
// Keep the outgoing content in place through the native overlay transition.
const content = computed<typeof active.value>(previous => active.value ?? previous ?? null)
const cancel = () => settle(false)
const route = useRoute()
watch(() => route.fullPath, cancel, { flush: 'sync' })
onBeforeUnmount(cancel)
</script>

<template>
  <dialog ref="dialog" class="ui-modal ui-panel brand-dialog" aria-labelledby="brand-title"
    aria-describedby="brand-message" @cancel.prevent="cancel" @click.self="cancel">
    <section v-if="content">
      <h2 id="brand-title">{{ content.action || 'GENCKO 提醒' }}</h2>
      <p id="brand-message">{{ content.message }}</p>
      <footer>
        <button v-if="content.action" type="button" autofocus class="btn-app btn-app--secondary" @click="cancel">取消</button>
        <button type="button" class="btn-app btn-app--primary" @click="settle(true)">
          {{ content.action || '知道了' }}
        </button>
      </footer>
    </section>
  </dialog>
</template>

<style scoped>
.brand-dialog {
  margin: auto;
  padding: 0;
  width: min(26rem, calc(100vw - 32px));
  max-height: 85dvh;
  border: 1px solid var(--bd-solid);
  border-radius: 22px;
  background: var(--card-bg-solid);
  color: var(--txt);
  box-shadow: inset 0 1px rgb(255 255 255 / 10%), 0 20px 60px rgb(0 0 0 / 24%);
}
section { padding: clamp(18px, 5vw, 28px); }
h2 { margin: 0; font-size: 1.25rem; }
p { white-space: pre-line; overflow-wrap: anywhere; line-height: 1.65; margin: 12px 0 24px; }
footer { display: flex; flex-wrap: wrap; gap: 10px; }
button { flex: 1 0 auto; }
</style>
