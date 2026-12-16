<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps<{ title: string }>()
defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const opener = document.activeElement
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => {
  dialog.value?.close()
  if (opener instanceof HTMLElement && opener.isConnected)
    opener.focus({ preventScroll: true })
})
</script>

<template>
  <dialog
    ref="dialog" class="px-dialog" :aria-label="title" @cancel.prevent="$emit('close')" @click.self="e => {
      const rect = dialog!.getBoundingClientRect()
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
        $emit('close')
    }"
  >
    <button aria-label="关闭" title="关闭" @click="$emit('close')">
      <i class="i-ph-x-bold" />
    </button>
    <div class="px-detail">
      <h3>{{ title }}</h3>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
dialog.px-dialog { position: fixed; inset: 0; margin: auto; max-height: 88dvh; max-width: calc(100% - 24px); color: var(--text); }
dialog::backdrop { background: color-mix(in srgb, var(--shade) 62%, transparent); backdrop-filter: blur(6px); }
</style>
