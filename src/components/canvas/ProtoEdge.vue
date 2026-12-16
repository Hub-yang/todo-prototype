<script setup lang="ts">
import type { Position } from '@vue-flow/core'
import type { Card } from './studioLayout'
import type { EdgeKind } from '~/core'
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from '@vue-flow/core'
import { computed, inject, ref } from 'vue'
import { motionKey } from './flowMotion'
import { lessonWire } from './lessonLayout'
import { wire } from './studioLayout'

/** 只取判断行位置需要的字段；Vue Flow 传进来的是完整的 GraphNode */
interface EdgeNode {
  dimensions?: { width: number, height: number }
  data?: { card?: Card, lesson?: boolean, compact?: boolean, tight?: boolean }
  position: { x: number, y: number }
}

const props = defineProps<{
  id: string
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  sourcePosition: Position
  targetPosition: Position
  data: { kind: EdgeKind, shared?: boolean, flowing: boolean, dimmed: boolean, highlighted?: boolean, label?: string, particles?: boolean, index?: number }
  sourceNode?: EdgeNode
  targetNode?: EdgeNode
}>()

const progress = inject(motionKey, ref(0))
const line = computed(() => {
  const a = props.sourceNode
  const b = props.targetNode
  if (a?.data?.card && b?.data?.card)
    return wire({ ...a.data.card, ...a.position }, { ...b.data.card, ...b.position }, props.data.kind)
  if (a?.data?.lesson && a.dimensions?.width && b?.dimensions?.width)
    return lessonWire({ ...a.position, ...a.dimensions }, { ...b.position, ...b.dimensions }, props.data.kind, !!a.data.compact, a.data.tight, props.data.shared)
  return undefined
})
const path = computed(() => getSmoothStepPath({
  sourceX: props.sourceX,
  sourceY: props.sourceY,
  targetX: props.targetX,
  targetY: props.targetY,
  sourcePosition: props.sourcePosition,
  targetPosition: props.targetPosition,
  borderRadius: 12,
}))

/**
 * 标签抬离节点上边缘的距离，按边的语义分层。
 *
 * 同一对节点之间可能同时挂着两条边——d1 的 Function 既有 prototype 边指向
 * Function.prototype，又有 proto 边指向它（这正是那一场的教学点）。两条边的中点完全相同，
 * 抬升量再一样，两个标签就会严丝合缝地叠在一起。按 kind 分成两层，各占行间空隙的一半
 * （密集图改用图例）。
 * constructor 边不带标签，给它什么值都不影响画面。
 */
const LIFT_BY_KIND: Record<EdgeKind, number> = {
  proto: 16,
  prototype: 42,
  constructor: 16,
}

/**
 * 标签从路径中点往起点方向拉。中点往往正好贴着目标节点的边缘，
 * 直接用中点会把标签压在目标节点的属性行上。
 *
 * 两种边不走这个算法，都改放到「较低那一行的上方空隙」里：
 *
 * - 同层边：d1 那样每层只有两个节点时，列宽减去节点宽只剩几像素缝隙，
 *   而标签宽约 90px，横着塞进去必然压住相邻节点。
 * - 向下的边：d1 的 Object --proto--> Function.prototype 是条罕见的向下边，
 *   往起点拉的结果是标签整个落回 Object 节点内部。
 *
 * 同层判定看的是两个节点的行，不是两端 handle 的 y——handle 落在不同属性行上，
 * 高度本就会差几十像素。
 */
const labelPos = computed(() => {
  if (line.value)
    return line.value.label
  const source = props.sourceNode
  const target = props.targetNode
  const lift = LIFT_BY_KIND[props.data.kind]

  if (source && target) {
    if (source.position.y === target.position.y) {
      return {
        x: (props.sourceX + props.targetX) / 2,
        y: source.position.y - lift,
      }
    }

    if (target.position.y > source.position.y) {
      return {
        x: props.sourceX * 0.42 + path.value[1] * 0.58,
        y: target.position.y - lift,
      }
    }
  }

  // 端口可能在最后一行属性上。向上连线的标签不能低于卡片顶边。
  const y = props.sourceY * 0.42 + path.value[2] * 0.58
  return {
    x: props.sourceX * 0.42 + path.value[1] * 0.58,
    y: source ? Math.min(source.position.y - 17, y) : y,
  }
})
const route = computed(() => line.value?.d ?? path.value[0])
const tip = computed(() => {
  const angle = props.targetPosition === 'right' ? 180 : props.targetPosition === 'top' ? 90 : 0
  const end = line.value?.end ?? { x: props.targetX, y: props.targetY }
  return `translate(${end.x},${end.y}) rotate(${line.value?.rotation ?? angle})`
})
const fraction = computed(() => props.data.index == null ? 0 : Math.max(0, Math.min(1, progress.value - props.data.index)))
const head = computed(() => ({
  offsetPath: `path("${route.value}")`,
  offsetDistance: `${fraction.value * 100}%`,
}))
</script>

<template>
  <g
    data-edge :data-kind="data.kind" :data-flowing="String(!!data.flowing)"
    :data-dimmed="String(!!data.dimmed)" :data-highlighted="String(!!data.highlighted)"
    class="proto-edge" :class="{ shared: data.shared, reached: data.highlighted, traced: fraction > 0, dense: sourceNode?.data?.card?.mode === 'map' }"
  >
    <BaseEdge :id="id" :path="route" />
    <path v-if="fraction > 0" class="beam" :d="route" pathLength="1" :stroke-dasharray="`${fraction} 1`" />
    <path v-if="fraction > 0" class="beam core" :d="route" pathLength="1" :stroke-dasharray="`${fraction} 1`" />
    <path data-tip :transform="tip" :d="line && sourceNode?.data?.card?.mode === 'map' ? 'M-7 -4 L1 0 L-7 4 L-5 0 Z' : 'M-9 -5 L1 0 L-9 5 L-7 0 Z'" />
    <circle v-if="line && sourceNode?.data?.card?.mode !== 'map'" :cx="line.start.x" :cy="line.start.y" r="4.3" class="port" />
    <g v-if="data.flowing && fraction > 0 && fraction < 1" data-pulse :style="head">
      <circle r="3.5" />
      <template v-if="data.particles">
        <path v-if="fraction > .11" d="M-11 -5 L-3 0 L-11 5 M-23 -4 L-16 0 L-23 4" />
        <circle v-for="n in 10" v-show="fraction > .2" :key="n" :cx="-20 - 3.7 * n" :cy="Math.sin(n * 4) * n * .65" :r="2 - n * .14" :opacity="1 - n * .08" />
      </template>
    </g>
    <EdgeLabelRenderer v-if="data.label && labelPos">
      <div
        class="edge-label" :data-kind="data.kind" :class="{ lit: data.highlighted || fraction > 0 }"
        :style="{ transform: `translate(-50%, -50%) translate(${labelPos.x}px, ${labelPos.y}px)` }"
      >
        {{ data.label }}
      </div>
    </EdgeLabelRenderer>
  </g>
</template>

<style scoped>
.proto-edge { --color: var(--edge-proto); color: var(--color); transition: opacity .22s; }
[data-kind=prototype] { --color: var(--edge-prototype); }
[data-kind=constructor] { --color: var(--edge-constructor); }
.proto-edge[data-dimmed=true] { opacity: var(--focus-dim); }
.proto-edge:not(.dense,.shared)[data-kind=proto]:not(.reached,.traced) { color: var(--wire); }
.proto-edge :deep(.vue-flow__edge-path) { stroke: currentColor; stroke-width: 1.5; opacity: .68; }
.proto-edge.dense :deep(.vue-flow__edge-path) { stroke-width: 1.3; opacity: .55; }
[data-tip] { fill: currentColor; }
.port { stroke: currentColor; fill: var(--bg); stroke-width: 1.4; }
.reached :deep(.vue-flow__edge-path),.beam {
  stroke: var(--color);
  stroke-width: 3;
  opacity: 1;
  fill: none;
  filter: drop-shadow(0 0 var(--glow-size) var(--color));
}
.beam.core { stroke: var(--bright); stroke-width: 1; filter: none; }
[data-pulse] { fill: var(--bright); filter: drop-shadow(0 0 var(--glow-size) var(--color)); }
[data-pulse] path { fill: none; stroke-width: 2.5; stroke: var(--bright); }
.edge-label {
  position: absolute;
  padding: 3px 6px;
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--bg);
  color: var(--dim);
  font: 11px/1.2 var(--mono);
  white-space: nowrap;
  pointer-events: none;
}
.lit { color: var(--color, var(--edge-proto)); border-color: color-mix(in srgb, currentColor 40%, transparent); }
@media(prefers-reduced-motion:reduce) {
  [data-pulse], .beam:not([stroke-dasharray="1 1"]) { display: none; }
}
</style>
