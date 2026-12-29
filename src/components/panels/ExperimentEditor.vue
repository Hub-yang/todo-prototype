<script setup lang="ts">
import type { Status } from '../../composables/useExperiment'
import type { Failure } from '../../runtime/engine'
import { computed, ref } from 'vue'

const props = defineProps<{
  draft: string
  status: Status
  diagnostic?: Failure
  previous?: string
  restore?: boolean
  line?: number
  column?: number
  statement?: string
}>()
const emit = defineEmits<{ edit: [source: string], run: [], stop: [], load: [] }>()
const reading = ref(false)
const input = ref<HTMLTextAreaElement>()
const busy = computed(() => props.status === 'running')
function key(e: KeyboardEvent) {
  if (e.isComposing || e.key !== 'Enter' || !(e.metaKey || e.ctrlKey))
    return
  e.preventDefault()
  emit('run')
}
const hints: Record<string, string> = {
  memory: '内存不足，请缩小对象规模',
  runtime: '执行异常，请检查变量和属性',
  unsupported: '语法范围限制',
  syntax: '语法错误',
  engine: '引擎不可用',
}
function locate() {
  const area = input.value
  const d = props.diagnostic
  if (!area || !d?.line)
    return
  const lines = area.value.split('\n')
  const index = lines.slice(0, d.line - 1).reduce((n, s) => n + s.length + 1, 0) + (d.column ?? 1) - 1
  area.focus()
  area.setSelectionRange(index, index + 1)
  area.scrollTop = Math.max(0, (d.line - 3) * 21)
}
</script>

<template>
  <section class="experiment">
    <div class="editbar">
      <strong>自由实验</strong><button :aria-haspopup="draft ? 'dialog' : undefined" @click="emit('load')">
        {{ restore ? '恢复示例' : '载入示例' }}
      </button>
      <button
        data-run
        :title="busy ? '停止运行' : '运行 (Ctrl / Cmd + Enter)'"
        @click="busy ? emit('stop') : emit('run')"
      >
        {{ busy ? '停止' : '运行' }}
      </button>
    </div>
    <textarea
      ref="input"
      aria-label="实验代码"
      :value="draft"
      placeholder="粘贴同步 JavaScript，或载入示例"
      spellcheck="false"
      autocapitalize="off"
      autocomplete="off"
      autocorrect="off"
      wrap="off"
      @input="emit('edit', ($event.target as HTMLTextAreaElement).value)"
      @keydown="key"
    />
    <small>{{
      busy
        ? '正在运行…'
        : status === 'success' && line
          ? `运行记录 · 第 ${line} 行`
          : 'Ctrl / ⌘ + Enter 运行'
    }}</small>
    <div v-if="statement && (status === 'success' || (reading && previous !== undefined))" data-statement>
      <b>{{ previous !== undefined ? '旧图 · ' : '' }}{{ line }}:{{ column }}</b> {{ statement }}
    </div>
    <div v-if="diagnostic" class="diagnostic" role="alert">
      <button v-if="diagnostic.line" @click="locate">
        {{ diagnostic.line }}{{ diagnostic.column ? `:${diagnostic.column}` : '' }}
      </button>
      {{ hints[diagnostic.error] }} {{ diagnostic.message }}
    </div>
    <div v-if="previous !== undefined" class="previous">
      <button @click="reading = !reading">
        {{ reading ? '收起' : '旧图 · 查看对应源码' }}
      </button>
      <pre v-if="reading">{{ previous }}</pre>
    </div>
  </section>
</template>

<style scoped>
[data-statement] {
  margin-top: 6px;
  padding: 7px 10px;
  border-radius: 7px;
  font: 12px/1.5 var(--mono);
  background: var(--soft);
  overflow: auto;
  max-height: 75px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
[data-statement] b {
  color: var(--tone);
}
.experiment {
  padding: 8px 12px;
  min-width: 0;
}
.editbar {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-bottom: 8px;
}
.editbar strong {
  flex: 1;
  white-space: nowrap;
}
.editbar button {
  font-size: 12px;
  padding: 0 8px;
}
.editbar [data-run] {
  color: var(--bg);
  background: var(--tone);
  font-weight: 700;
}
textarea,
pre {
  display: block;
  width: 100%;
  resize: vertical;
  max-height: 60dvh;
  overflow: auto;
  min-height: 140px;
  height: 34dvh;
  border-radius: 10px;
  border: 1px solid var(--stroke);
  background: var(--bg);
  color: var(--text);
  padding: 12px;
  font: 13px/21px var(--mono);
  tab-size: 2;
}
textarea:focus {
  outline: 1px solid var(--tone);
}
small {
  color: var(--dim);
}
.previous button,
.diagnostic {
  font-size: 13px;
  color: var(--edge-constructor);
  overflow-wrap: anywhere;
}
</style>
