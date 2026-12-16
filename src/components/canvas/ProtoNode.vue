<script setup lang="ts">
import type { Card } from './studioLayout'
import type { ProtoNode } from '~/core'
import { Handle, Position } from '@vue-flow/core'
import { computed, ref } from 'vue'

import StudioCard from './StudioCard.vue'

const props = defineProps<{
  id: string
  data: { node: ProtoNode, dimmed: boolean, highlighted: boolean, card?: Card, stars?: boolean, compact?: boolean, selected?: boolean }
}>()

const emit = defineEmits<{ focusRef: [nodeId: string], inspect: [nodeId: string] }>()

const collapsed = ref(props.data.node.meta?.collapsed ?? false)
const node = computed(() => props.data.node)

/** 不同 kind 用不同的标题图标，一眼区分函数与对象 */
const sigil = computed(() => {
  switch (node.value.kind) {
    case 'function': return 'i-ph-function-bold'
    case 'prototype': return 'i-ph-cube-bold'
    case 'instance': return 'i-ph-dot-outline-fill'
    case 'null': return 'i-ph-prohibit-bold'
    default: return 'i-ph-brackets-curly-bold'
  }
})

function onRowClick(refTo?: string) {
  if (refTo)
    emit('focusRef', refTo)
}
</script>

<template>
  <StudioCard v-if="data.card" :card="data.card" :node="node" :stars="data.stars" :faded="data.dimmed" :passed="data.highlighted" @inspect="emit('inspect', $event)" />
  <div
    v-else
    data-node
    :data-dimmed="String(data.dimmed)"
    :data-highlighted="String(data.highlighted)"
    :data-kind="node.kind"
    class="proto-node"
    :class="{ compact: data.compact, chosen: data.selected }"
  >
    <!--
      两个目标锚点：纵向的原型链从顶部进入，同层的横向引用从左侧进入。
      只留顶部锚点会让横向连线绕一大圈才能回到顶上。
    -->
    <Handle id="t-top" type="target" :position="Position.Top" />
    <Handle id="t-left" type="target" :position="Position.Left" />
    <Handle id="t-right" type="target" :position="Position.Right" />

    <button data-node-header type="button" :aria-expanded="!collapsed" class="header" @click="collapsed = !collapsed">
      <span data-sigil class="sigil" :class="sigil" />
      <span class="label">{{ node.label }}</span>
      <span
        data-chevron
        class="chevron"
        :class="collapsed ? 'i-ph-caret-right-bold' : 'i-ph-caret-down-bold'"
      />
    </button>

    <template v-if="collapsed">
      <Handle v-for="row in node.props.filter(p => p.refTo)" :id="row.key" :key="row.key" type="source" :position="Position.Right" />
    </template>
    <div v-if="!collapsed" class="rows">
      <component
        :is="row.refTo ? 'button' : 'div'"
        v-for="row in node.props"
        :key="row.key"
        data-prop-row
        class="row"
        :type="row.refTo ? 'button' : undefined"
        :aria-label="row.refTo ? `${row.key} 指向 ${row.refTo}` : undefined"
        :title="row.refTo ? `${row.key} 指向 ${row.refTo}` : undefined"
        :class="{ nodrag: row.refTo, linked: row.refTo && row.kind === 'internal' }"
        :data-internal="String(row.kind === 'internal')"
        @keydown.enter.stop @keydown.space.stop
        @click="onRowClick(row.refTo)"
      >
        <span class="key">{{ row.key }}</span>
        <span class="value">{{ row.value }}</span>
        <Handle v-if="row.refTo" :id="row.key" type="source" :position="Position.Right" />
      </component>
    </div>
  </div>
</template>

<style scoped>
/* 颜色一律走 token，禁止字面量；节点不使用 backdrop-filter */
.proto-node {
  width: 246px;
  overflow: hidden;
  box-shadow: inset 0 1px var(--line), 0 4px var(--line);
  border: 1px solid var(--node-border);
  border-radius: 14px;
  background: var(--node-surface);
  color: var(--text-primary);
  font-family: ui-monospace, Menlo, monospace;
  font-size: 13px;
  line-height: 1.3;
  transition: opacity 0.25s, filter 0.25s;
}

.proto-node[data-dimmed='true'] {
  opacity: var(--focus-dim);
}

.proto-node[data-highlighted='true'] {
  border-color: var(--tone);
  filter: drop-shadow(0 0 var(--glow-size) var(--glow-color));
}

.proto-node .header {
  width: 100%;
  min-height: 30px;
  justify-content: start;
  border-radius: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  background: var(--node-header);
  cursor: pointer;
  user-select: none;
}

.sigil {
  flex: none;
  color: var(--text-muted);
}

.label {
  font-weight: 600;
}

.chevron {
  flex: none;
  margin-left: auto;
  color: var(--text-muted);
}

.rows {
  padding: 4px 0;
}

.proto-node .row {
  position: relative;
  display: flex;
  gap: 6px;
  font-size: 12px;
  letter-spacing: -.18px;
  padding: 2px 7px;
  cursor: default;
}

.proto-node button.row {
  width: 100%;
  min-height: 0;
  justify-content: start;
  font-family: inherit;
  font-weight: inherit;
  line-height: inherit;
  border-radius: 4px;
  cursor: pointer;
}

.row[data-internal='true'] .key {
  color: var(--edge-proto);
}

.key {
  color: var(--text-primary);
}

.value {
  margin-left: auto;
  color: var(--text-muted);
  overflow-wrap: anywhere;
  text-align: right;
}

.proto-node.compact { width: 162px; border-radius: 10px; }
.compact .header { min-height: 26px; font-size: 12px; padding: 4px 6px; gap: 2px; }
.compact .sigil { display: none; }
.compact .rows { padding: 2px 0; }
.proto-node.compact .row { font-size: 11px; padding: 2px 5px; gap: 3px; }
.compact .linked .key { display: none; }
.compact .linked .value { color: var(--edge-proto); }
</style>
