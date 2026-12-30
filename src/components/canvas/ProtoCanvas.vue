<script setup lang="ts">
import type { Edge, Node, ViewportTransform, VueFlowStore } from '@vue-flow/core'
import type { Ref } from 'vue'
import type { GraphState } from '~/core'
import type { Mode } from '~/scenes/studio'
import { VueFlow } from '@vue-flow/core'
import { useElementSize } from '@vueuse/core'
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import { graphBounds, layout, NODE_CELL } from '~/core'
import { lessonLayout, metrics, observedLayout } from './lessonLayout'
import ProtoEdgeComp from './ProtoEdge.vue'
import ProtoNodeComp from './ProtoNode.vue'
import StarField from './StarField.vue'
import { studioLayout } from './studioLayout'
import TraceCard from './TraceCard.vue'
import '@vue-flow/core/dist/style.css'

const props = withDefaults(defineProps<{
  observed?: boolean
  overview?: boolean
  simplified?: boolean
  horizontal?: boolean
  keyName?: string
  graph: GraphState
  layoutGraph?: GraphState
  mode?: Mode
  lesson?: boolean
  mobile?: boolean
  stars?: boolean
  labels?: boolean
  particles?: boolean
  path?: string[]
  trace?: string[]
  active?: string
  selected?: string
  hit?: string
  dimmedNodes?: string[]
  highlightedNodes?: string[]
  highlightedEdges?: string[]
  flowingEdges?: string[]
  enableVisibilityCulling?: boolean
}>(), {
  labels: true,
  particles: true,
  dimmedNodes: () => [],
  highlightedNodes: () => [],
  highlightedEdges: () => [],
  flowingEdges: () => [],
  enableVisibilityCulling: false,
})

const emit = defineEmits<{
  property: [id: string, key: string]
  inspect: [nodeId: string]
  zoom: [value: number]
  nodeHover: [nodeId: string | null]
  focusRef: [nodeId: string]
}>()

/** 坐标由 core 的 layout 算出，不使用 Vue Flow 的自动布局 */
const root = ref<HTMLElement>()
const { width, height } = useElementSize(root)
const compact = computed(() => !!props.lesson && !props.mode && (props.mobile || (width.value > 0 && width.value < 660 && height.value > width.value)))
const tight = computed(() => !props.observed && compact.value && props.graph.nodes.every(n => n.props.length <= 1))
const shortBasic = computed(() => props.mode === 'basic' && props.mobile && width.value >= 490 && height.value < 260)
const stage = computed(() => ({
  width: Math.max(width.value, shortBasic.value ? 568 : props.mobile ? 318 : 475),
  height: Math.max(height.value, shortBasic.value ? 132 : props.mobile ? 425 : 417),
}))
const cards = computed(() => props.mode ? studioLayout(props.mode, props.graph, stage.value.width, stage.value.height, !!props.mobile) : undefined)
const positions = computed(() => props.observed
  ? observedLayout(props.graph, compact.value, !!props.horizontal)
  : cards.value ?? (props.lesson
    ? lessonLayout(props.layoutGraph ?? props.graph, compact.value, tight.value)
    : layout(props.layoutGraph ?? props.graph)))
const flow = ref<VueFlowStore | null>(null)

/*
 * 视口实例只能取自 pane-ready 事件，不能用 useVueFlow() 自行创建：
 * 后者会新建一个独立 store，而 <VueFlow> 内部用的是另一个，于是 fitView、
 * 聚焦、重置布局全部静默失效——不报错，只是什么都不发生。
 */

/*
 * 可见性裁剪只能在节点测量完成之后开启。
 * 提前开启会形成死结：它要靠节点尺寸判断可见性，而尺寸尚未测出，
 * 节点会一直停在 0×0 未初始化，导致自动适配、聚焦、重置布局全部静默失效。
 */
const nodesReady = ref(false)
const firstFit = ref(false)
const reflowing = ref(false)
const cullingActive = computed(() => props.enableVisibilityCulling && nodesReady.value && !reflowing.value)

// Vue Flow 只在节点挂载时同步裁剪所用的坐标。重排时让屏外节点也更新一次，
// 否则它们可能一直按旧坐标被裁掉，重置和导出时也会缺失。
function refreshCulledNodes() {
  if (!cullingActive.value)
    return
  reflowing.value = true
  nextTick(() => {
    reflowing.value = false
  })
}

function onNodesReady() {
  nodesReady.value = true
}

let stopReady: (() => void) | undefined
onScopeDispose(() => {
  stopReady?.()
  flow.value?.d3Selection?.interrupt()
  flow.value = null
})
function onPaneReady(instance: VueFlowStore) {
  stopReady?.()
  flow.value = instance
  /*
   * 不能靠 onNodesInitialized 事件来解锁裁剪：实测 Vue Flow 1.48 里节点尺寸
   * 已经测出、store 的 areNodesInitialized 也已为 true，该事件却始终不触发，
   * 裁剪会永远停在关闭状态。直接观察 store 上的状态才靠得住。
   */
  stopReady = watch(() => flow.value?.areNodesInitialized, (ok) => {
    if (ok)
      onNodesReady()
  }, { immediate: true })
  nextTick(() => {
    if (!flow.value)
      return
    fitAll()
    firstFit.value = true
  })
}

// 工具与侧栏在画布外。用恒定的屏幕留白保护箭头和标签。
let manual = false
let previous: { manual: boolean, view: ViewportTransform } | undefined

function duration() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 240
}

function fitAll(padding = 0.04, ms = 0) {
  manual = false
  if (props.mode) {
    const w = width.value || stage.value.width
    const h = height.value || stage.value.height
    const zoom = Math.min(1, w / stage.value.width, h / stage.value.height)
    flow.value?.setViewport({ zoom, x: (w - stage.value.width * zoom) / 2, y: (h - stage.value.height * zoom) / 2 }, { duration: ms })
    return
  }
  if (props.lesson) {
    const size = metrics(compact.value, tight.value)
    const bounds = graphBounds(positions.value, size)
    const top = compact.value ? 8 : 56
    const margin = compact.value ? 30 : 28
    flow.value?.fitBounds({
      x: bounds.x - margin,
      y: bounds.y - top,
      width: bounds.width + margin * 2,
      height: bounds.height + top + 10,
    }, { padding: 0.01, duration: ms })
    return
  }
  const bounds = graphBounds(positions.value, { width: 246, height: 170 })
  if (bounds.width <= 0)
    return
  const margin = Math.max(3, bounds.width * 24 / (flow.value?.dimensions?.width || 1024))
  flow.value?.fitBounds({
    x: bounds.x - margin,
    y: bounds.y - 52,
    width: bounds.width + margin * 2,
    height: bounds.height + 64,
  }, { padding })
}

function cardFor(id: string) {
  const box = cards.value?.get(id)
  if (!box)
    return
  const order = props.path?.indexOf(id) ?? -1
  return { ...box, active: id === props.active, selected: id === props.selected, order: order + 1, hit: id === props.active ? props.hit : undefined }
}

/** 由 GraphState 推导出的「应有」节点列表，位置来自布局算法 */
const targetNodes = computed<Node[]>(() => props.graph.nodes.map(node => ({
  id: node.id,
  type: 'proto',
  position: { x: positions.value.get(node.id)?.x ?? 0, y: positions.value.get(node.id)?.y ?? 0 },
  data: {
    node,
    lesson: props.lesson,
    compact: compact.value,
    tight: tight.value,
    card: cardFor(node.id),
    stars: props.stars,
    dimmed: props.dimmedNodes.includes(node.id),
    selected: node.id === props.selected,
    highlighted: props.highlightedNodes.includes(node.id),
  },
})))

/**
 * 实际渲染的节点必须是可写 ref 并用 v-model 绑定，
 * 否则用户拖动产生的位置变化没有地方落地，会被下一次重算覆盖。
 */
// 断言到 Ref<Node[]> 是必要的：Vue Flow 的 Node 类型嵌套极深，
// 交给 ref 自行推导会触发 UnwrapRef 的无限递归（TS2589）。
const nodes = ref<Node[]>([]) as Ref<Node[]>

/**
 * 只有被用户真正拖动过的节点才锁定位置。
 * 不能一律保留已有坐标：节点的原型链深度会随步骤变化（例如实例接上 [[Prototype]]
 * 之后深度从 0 变成 2），一律保留会把它钉死在过时的层级上。
 */
const draggedIds = new Set<string>()

function markDragged(id: string) {
  draggedIds.add(id)
}

watch(targetNodes, (next, last) => {
  const original = new Map(last?.map(n => [n.id, n.position]))
  const kept = new Map(nodes.value.map(n => [n.id, n.position]))

  // 必须拷贝节点与 position：Vue Flow 拖动时会原地修改 node.position，
  // 直接复用 targetNodes 的对象会把计算属性的缓存一并改掉。
  nodes.value = next.map((n) => {
    const position = { ...n.position }
    const old = original.get(n.id)
    const current = kept.get(n.id)
    if (draggedIds.has(n.id) && old && current) {
      position.x += current.x - old.x
      position.y += current.y - old.y
    }
    return { ...n, position }
  })
  const idsChanged = next.length !== kept.size || next.some(n => !kept.has(n.id))
  const changed = next.some(n => original.get(n.id)?.x !== n.position.x || original.get(n.id)?.y !== n.position.y)
  if (changed)
    refreshCulledNodes()
  if (idsChanged || (!props.mode && changed && !manual && !props.selected)) {
    nextTick(() => {
      if (!props.selected)
        fitAll()
    })
  }
}, { immediate: true })

const anchor = computed(() => {
  const id = props.selected
  const point = id && positions.value.get(id)
  if (!point)
    return
  const box = cards.value?.get(id) ?? metrics(compact.value, tight.value)
  return { x: point.x + box.width / 2, y: point.y + box.height / 2 }
})

// 保留手动平移量。跨布局断点时选中节点会换行或换列，需补偿其中心位移。
watch([width, height, stage, anchor], ([w, h, next, center], [oldW, oldH, old, prior]) => {
  const store = flow.value
  if (!w || !h || !store || (w === oldW && h === oldH && next === old))
    return
  if (!oldW || !oldH) {
    fitAll()
    return
  }
  const adapt = (view: ViewportTransform) => ({
    zoom: view.zoom,
    x: w / 2 + (view.x - oldW / 2) * (props.mode ? next.width / old.width : 1),
    y: h / 2 + (view.y - oldH / 2) * (props.mode ? next.height / old.height : 1),
  })
  if (previous)
    previous.view = adapt(previous.view)
  if (manual && center && prior) {
    const { x, y, zoom } = store.viewport
    store.setViewport({
      zoom,
      x: x + (w - oldW) / 2 + (prior.x - center.x) * zoom,
      y: y + (h - oldH) / 2 + (prior.y - center.y) * zoom,
    })
  }
  else if (manual) {
    store.setViewport(adapt(store.viewport))
  }
  else if (props.selected) {
    focusNode(props.selected, 0)
  }
  else {
    fitAll()
  }
}, { flush: 'post' })

/**
 * 同层的边按左右关系就近进入，跨层的边从顶部进入。
 *
 * 这条规则对 proto 边同样适用：d1 里 Function 与 Function.prototype 处于同一层，
 * 若强制从顶部进入，连线会折回目标上方，[[Prototype]] 标签正好压住它的标题行。
 */
function targetHandleOf(source: string, target: string) {
  const s = positions.value.get(source)
  const t = positions.value.get(target)
  if (s && t && s.y === t.y)
    return s.x > t.x ? 't-right' : 't-left'

  return 't-top'
}

function pairKey({ source, target }: GraphState['edges'][number]) {
  return source < target ? `${source}:${target}` : `${target}:${source}`
}
const sharedPairs = computed(() => {
  const seen = new Set<string>()
  const shared = new Set<string>()
  if (props.observed) {
    for (const edge of props.graph.edges) {
      const key = pairKey(edge)
      if (seen.has(key))
        shared.add(key)
      seen.add(key)
    }
  }
  return shared
})
const edges = computed<Edge[]>(() => props.graph.edges.map((edge) => {
  const label = edge.kind === 'proto'
    ? '[[Prototype]]'
    : edge.kind === 'prototype' ? 'prototype' : undefined

  return {
    id: edge.id,
    type: 'proto',
    source: edge.source,
    target: edge.target,
    sourceHandle: props.mode || props.observed ? 'out' : edge.sourceHandle,
    targetHandle: props.mode || props.observed ? 'in' : targetHandleOf(edge.source, edge.target),
    data: {
      kind: edge.kind,
      shared: sharedPairs.value.has(pairKey(edge)),
      flowing: props.flowingEdges.includes(edge.id),
      highlighted: props.highlightedEdges.includes(edge.id),
      dimmed: props.dimmedNodes.includes(edge.source) || props.dimmedNodes.includes(edge.target),
      label: props.labels && !compact.value && props.mode !== 'map' && (props.mode || props.graph.edges.length < 4) ? label : undefined,
      index: props.trace?.includes(edge.id) ? props.trace.indexOf(edge.id) : undefined,
      particles: props.particles,
    },
  }
}))

/** 用户拖乱之后，一键回到布局算法给出的构图，并解除全部位置锁定 */
function resetLayout() {
  previous = undefined
  if (draggedIds.size)
    refreshCulledNodes()
  draggedIds.clear()
  nodes.value = targetNodes.value.map(n => ({ ...n, position: { ...n.position } }))
  fitAll()
}

/** 把视口聚焦到某个节点，供「点击引用型属性行」使用 */
function focusNode(nodeId: string, ms = duration()) {
  const store = flow.value
  const p = nodes.value.find(n => n.id === nodeId)?.position
  if (!store || !p)
    return
  const box = cards.value?.get(nodeId)
  const size = box ?? (props.lesson ? metrics(compact.value, tight.value) : NODE_CELL)
  if (props.observed) {
    const pathEdge = props.graph.edges.find(e => e.target === nodeId && props.trace?.includes(e.id))
    const neighbor = pathEdge?.source ?? props.graph.edges.find(e => e.source === nodeId && e.kind === 'proto')?.target
    const parent = nodes.value.find(n => n.id === neighbor)?.position ?? p
    store.fitBounds({
      x: Math.min(p.x, parent.x) - 10,
      y: Math.min(p.y, parent.y) - 6,
      width: Math.abs(p.x - parent.x) + size.width + 20,
      height: Math.abs(p.y - parent.y) + size.height + 12,
    }, { padding: 0.01, duration: ms })
    return
  }
  if (!box) {
    store.fitBounds({ x: p.x, y: p.y, width: size.width, height: size.height }, { padding: 0.65, duration: ms })
    return
  }
  const { width, height } = store.dimensions
  const inside = p.x >= 0 && p.y >= 0 && p.x + box.width <= width && p.y + box.height <= height
  const whole = inside && width >= stage.value.width && height >= stage.value.height
  const zoom = whole ? 1 : Math.min(1.4, width / (box.width + 30), height / (box.height + 30))
  store.setViewport({
    zoom,
    x: whole ? 0 : width / 2 - (p.x + box.width / 2) * zoom,
    y: whole ? 0 : height / 2 - (p.y + box.height / 2) * zoom,
  }, { duration: ms })
}

watch(() => props.selected, (id) => {
  const store = flow.value
  if (!store)
    return
  if (id) {
    previous ??= { manual, view: { ...store.viewport } }
    manual = false
    focusNode(id)
  }
  else if (previous) {
    manual = previous.manual
    if (manual)
      store.setViewport(previous.view, { duration: duration() })
    else
      fitAll(0.04, duration())
    previous = undefined
  }
}, { flush: 'post' })

function markManual() {
  manual = true
}

function zoomBy(delta: number) {
  const store = flow.value
  if (store) {
    manual = true
    store.zoomTo(Math.min(2, Math.max(0.2, store.viewport.zoom + delta)), { duration: duration() })
  }
}

defineExpose({ zoomBy, nodes, edges, targetNodes, resetLayout, focusNode, markDragged, fitAll, onPaneReady, onNodesReady })
</script>

<template>
  <div ref="root" class="canvas-wrap">
    <StarField v-if="stars && mode !== 'map'" />
    <VueFlow
      v-model:nodes="nodes"
      :class="{ measuring: !nodesReady || !firstFit }"
      :edges="edges"
      :only-render-visible-elements="cullingActive"
      :min-zoom="overview ? 0.04 : 0.2"
      :max-zoom="2"
      :nodes-connectable="false" :elements-selectable="false"
      :node-drag-threshold="4"
      @move-start="markManual"
      @viewport-change="e => emit('zoom', e.zoom)"
      @pane-ready="onPaneReady"
      @node-drag-stop="e => markDragged(e.node.id)"
      @node-mouse-enter="e => emit('nodeHover', e.node.id)"
      @node-mouse-leave="() => emit('nodeHover', null)"
    >
      <template #node-proto="nodeProps">
        <TraceCard v-if="observed" :simplified="simplified" :node="nodeProps.data.node" :compact="compact" :stars="stars" :highlighted="nodeProps.data.highlighted" :hit="nodeProps.id === active ? hit : undefined" :key-name="keyName" @property="(id, key) => emit('property', id, key)" @inspect="id => emit('inspect', id)" @focus-ref="id => emit('focusRef', id)" />
        <ProtoNodeComp v-else v-bind="nodeProps" @inspect="id => emit('inspect', id)" @focus-ref="id => emit('focusRef', id)" />
      </template>
      <template #edge-proto="edgeProps">
        <ProtoEdgeComp v-bind="edgeProps" />
      </template>
    </VueFlow>
  </div>
</template>

<style scoped>
.canvas-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  background: radial-gradient(circle at 1px 1px, var(--canvas-grid) .75px, transparent 1px) 0 0 / 24px 24px;
}
.canvas-wrap :deep(.vue-flow__handle) { opacity: 0; pointer-events: none; }
/* 保持挂载供尺寸测量，避免连线先在默认视口单独闪现。 */
.canvas-wrap :deep(.vue-flow.measuring) { opacity: 0; pointer-events: none; }
.canvas-wrap :deep(.vue-flow__node) { animation: appear .29s ease-out; }
@keyframes appear { from { opacity: .15; } }
</style>
