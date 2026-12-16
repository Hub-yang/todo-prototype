<script setup lang="ts">
import type { ProtoNode } from '~/core'
import { Handle, Position } from '@vue-flow/core'
import { computed } from 'vue'
import { displayKey } from '../../core/observation'
import { metrics } from './lessonLayout'
import '~/styles/cards.css'

const props = defineProps<{
  node: ProtoNode
  compact?: boolean
  simplified?: boolean
  highlighted: boolean
  hit?: string
  keyName?: string
  stars?: boolean
}>()
defineEmits<{ inspect: [string], property: [string, string], focusRef: [string] }>()
const size = computed(() => metrics(!!props.compact))
const rows = computed(() => {
  const all = props.node.props
  const first
    = all.find(p => p.key === props.keyName)
      ?? all.find(p => !['length', 'name', 'constructor', 'prototype'].includes(p.key))
      ?? all.find(p => p.key === 'prototype')
      ?? all[0]
  return first ? [first, ...all.filter(p => p !== first)].slice(0, props.compact ? 1 : 2) : []
})
const role = computed(() =>
  props.node.kind === 'function'
    ? '函数'
    : props.node.kind === 'prototype'
      ? '原型对象'
      : props.node.kind === 'null'
        ? '链尾'
        : '对象',
)
</script>

<template>
  <div
    data-node
    class="obj lab-card"
    :class="{ compact, simplified, orbit: stars && highlighted }"
    :data-kind="node.kind === 'function' ? 'ctor' : node.kind === 'prototype' ? 'proto' : 'instance'"
    :data-status="hit ? 'hit' : highlighted ? 'passed' : 'idle'"
    :style="{ width: `${size.width}px`, height: `${size.height}px` }"
  >
    <Handle id="in" type="target" :position="Position.Left" /><Handle
      id="out"
      type="source"
      :position="Position.Right"
    />
    <button
      class="card-title"
      :aria-label="`选择 ${node.label}`"
      :title="node.label"
      @click="$emit('inspect', node.id)"
    >
      <small v-if="!simplified">{{ role }}</small><strong>{{ node.label }}</strong>
    </button>
    <div
      v-for="row in simplified ? [] : rows"
      :key="row.key"
      :data-prop="row.key"
      :class="{ found: row.key === hit }"
      class="nodrag"
    >
      <button
        :title="`${displayKey(row.key)} = ${row.value}`"
        @click="$emit('property', node.id, row.key)"
      >
        <span>{{ displayKey(row.key) }}</span><em>{{ row.value }}</em>
      </button>
      <button
        v-if="row.refTo"
        title="跳转引用"
        aria-label="跳转引用"
        @click="$emit('focusRef', row.refTo)"
      >
        <i class="i-ph-caret-right-bold" />
      </button>
    </div>
    <span v-if="!simplified && !rows.length" class="no-own">{{ node.kind === 'null' ? '查找终止' : '无自有属性' }}</span>
  </div>
</template>

<style scoped>
.px-screen .obj.lab-card {
  overflow: hidden;
  font-family: var(--mono);
}
.px-screen .lab-card button {
  height: auto;
  min-height: 0;
  min-width: 0;
  padding: 0;
  justify-content: space-between;
  cursor: pointer;
}
.lab-card .card-title {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  text-align: left;
}
.lab-card .card-title small {
  padding: 9px 12px 0;
}
.lab-card .card-title strong {
  font-size: 15px;
  padding: 4px 12px 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lab-card [data-prop] {
  height: 24px;
  margin: 3px 4px 0;
  padding: 0 7px;
}
.px-screen .lab-card [data-prop] button { height: 100%; }
/* 命中底色瞬时切换，文字也需同步反色，避免悬停时沿用主题亮色。 */
.px-screen .lab-card .found button {
  transition: none;
}
.px-screen .lab-card .found button:hover {
  color: inherit;
  background-color: color-mix(in srgb, currentColor 10%, transparent);
}
.lab-card [data-prop] button:first-child {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  display: flex;
  font-size: 12px;
}
.lab-card [data-prop] button span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.lab-card [data-prop] em {
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lab-card.compact strong {
  font-size: 13px;
}
.lab-card.compact .card-title small { padding-top: 7px; }
.lab-card.compact .card-title strong { padding-block: 3px 5px; line-height: 17px; }
.lab-card .no-own {
  margin: 3px 10px;
  font-size: 12px;
}
.lab-card.simplified .card-title {
  height: 100%;
  justify-content: center;
}
.lab-card.simplified .card-title strong {
  border: 0;
  font-size: 22px;
  line-height: 1.3;
}
</style>
