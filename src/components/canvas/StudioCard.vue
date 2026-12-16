<script setup lang="ts">
import type { Card } from './studioLayout'
import type { ProtoNode } from '~/core'
import { Handle, Position } from '@vue-flow/core'
import { computed } from 'vue'
import '~/styles/cards.css'

const props = defineProps<{ node: ProtoNode, card: Card, faded: boolean, passed: boolean, stars?: boolean }>()
const emit = defineEmits<{ inspect: [id: string] }>()
const end = computed(() => props.node.kind === 'null')
const base = computed(() => props.node.id === 'Object.prototype')
const map = computed(() => props.card.mode === 'map')
const rows = computed(() => props.node.props.filter(p => !p.refTo && !(map.value && (p.key === 'length' || p.kind === 'internal'))).slice(0, map.value && !base.value ? 1 : 2))
const kind = computed(() => base.value ? 'base' : props.node.kind === 'function' ? 'ctor' : props.node.kind === 'prototype' ? 'proto' : 'instance')
const title = computed(() => base.value ? '内置原型' : kind.value === 'instance' ? '实例' : props.card.mode === 'shared' ? '共享原型' : '原型对象')
</script>

<template>
  <button
    data-node class="obj" :class="{ end, faded, chosen: card.selected, orbit: stars && !map && !end }"
    :style="{ width: `${card.width}px`, height: `${card.height}px` }"
    :data-kind="kind" :data-status="card.hit ? 'hit' : card.active ? 'current' : passed ? 'passed' : 'idle'"
    :aria-label="`聚焦 ${node.label}`" :aria-pressed="card.selected"
    @click="emit('inspect', node.id)"
  >
    <Handle id="in" type="target" :position="Position.Left" />
    <Handle id="out" type="source" :position="Position.Right" />
    <template v-if="end">
      null
    </template>
    <template v-else>
      <small>{{ title }}</small>
      <strong>{{ node.label }}</strong>
      <span v-for="row in rows" :key="row.key" :data-prop="row.key" :class="{ found: row.key === card.hit }">
        {{ row.key }}<em>{{ row.value }}</em>
      </span>
      <span v-if="!rows.length && !map" class="no-own">无自有属性</span>
      <span v-if="card.order" class="count">{{ String(card.order).padStart(2, '0') }}</span>
    </template>
  </button>
</template>
