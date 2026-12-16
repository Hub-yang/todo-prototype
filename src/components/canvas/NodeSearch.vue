<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{ nodes: Array<{ id: string, label: string }>, browse?: boolean }>()
const emit = defineEmits<{ pick: [nodeId: string] }>()
const keyword = ref('')
const matches = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k && !props.browse)
    return []
  return props.nodes.filter(n => [n.label, n.id].some(s => s.toLowerCase().includes(k)))
})
function pick(id: string) {
  emit('pick', id)
  keyword.value = ''
}
function confirm(e: KeyboardEvent) {
  if (e.isComposing || !matches.value.length)
    return
  // 关闭弹窗会把焦点还给搜索按钮，阻止同一次回车再次打开它。
  e.preventDefault()
  pick(matches.value[0].id)
}
</script>

<template>
  <input v-model="keyword" autofocus type="search" placeholder="输入节点名" aria-label="输入节点名" @keydown.enter="confirm">
  <div class="list">
    <button v-for="hit in matches" :key="hit.id" data-hit @click="pick(hit.id)">
      {{ hit.label }}
    </button>
  </div>
  <p v-if="keyword.trim() && !matches.length" role="status">
    没有匹配的节点
  </p>
</template>
