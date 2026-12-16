<script setup lang="ts">
import { nextTick, ref } from 'vue'

defineProps<{ url: string, summary: string, hint?: string }>()
const message = ref('')
const fallback = ref('')
const area = ref<HTMLTextAreaElement>()
async function copy(text: string, label: string) {
  fallback.value = ''
  try {
    await navigator.clipboard.writeText(text)
    message.value = `已复制${label}`
  }
  catch {
    message.value = '请手动复制下方内容'
    fallback.value = text
    await nextTick()
    area.value?.select()
  }
}
</script>

<template>
  <pre>{{ summary }}</pre>
  <button data-share class="action" @click="copy(url, '分享链接')">
    <i class="i-ph-link-simple-bold" />复制分享链接
  </button>
  <button data-summary @click="copy(summary, '步骤摘要')">
    复制步骤摘要
  </button>
  <p role="status">
    {{ message || hint || '链接会还原当前场景、步骤和主题。' }}
  </p>
  <textarea v-if="fallback" ref="area" aria-label="手动复制内容" readonly :value="fallback" />
</template>

<style scoped>
textarea { background: var(--bg); width: 100%; padding: 10px; border-radius: 7px; min-height: 85px; margin-top: 10px; }
</style>
