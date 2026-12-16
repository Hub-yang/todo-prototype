<script setup lang="ts">
import type { ExportOptions } from '~/utils/exportImage'
import { ref, watch } from 'vue'
import { useTheme } from '~/composables/useTheme'
import { exportPng } from '~/utils/exportImage'

const props = defineProps<{ target: HTMLElement | null, filename: string, caption?: ExportOptions['caption'] }>()
const { theme } = useTheme()
const paper = ref(false)
const retry = ref(0)
const failed = ref(false)
const image = ref('')
watch([() => props.target, paper, retry, () => props.caption], async ([target], _, onCleanup) => {
  failed.value = false
  image.value = ''
  if (!target)
    return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  try {
    const data = await exportPng(target, props.filename, { preview: true, caption: props.caption, theme: paper.value ? 'paper' : theme.value, signal: controller.signal })
    if (!controller.signal.aborted && data)
      image.value = data
  }
  catch {
    if (!controller.signal.aborted)
      failed.value = true
  }
}, { immediate: true })
</script>

<template>
  <div class="formats">
    <button :aria-pressed="!paper" @click="paper = false">
      当前配色
    </button>
    <button :aria-pressed="paper" @click="paper = true">
      博客浅色
    </button>
  </div>
  <template v-if="image">
    <img :src="image" alt="当前画布预览">
    <a :href="image" :download="filename"><i data-icon class="i-ph-download-simple-bold" />保存 PNG</a>
  </template>
  <button v-else-if="failed" @click="retry++">
    <i data-icon class="i-ph-warning-circle-bold" />导出失败，点击重试
  </button>
  <p v-else role="status">
    正在生成预览…
  </p>
</template>

<style scoped>
.formats { display: flex; gap: 6px; margin-block: 10px; }
.formats button { justify-content: center; }
img { display: block; width: 100%; max-height: 53dvh; object-fit: contain; border: 1px solid var(--stroke); border-radius: 9px; }
</style>
