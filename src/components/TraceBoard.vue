<script setup lang="ts">
import type { Query } from '../core/lookup'
import type { Trace } from '../core/observation'
import type { ExampleQuery, KeyStep } from '../examples/catalog'
import { useElementSize } from '@vueuse/core'
import { computed, defineAsyncComponent, nextTick, provide, ref, watch } from 'vue'
import { useTheme } from '../composables/useTheme'
import { useTracePlayer } from '../composables/useTracePlayer'
import { useDisplaySettings, usePanelBack, usePlayerKeys } from '../composables/useWorkbench'
import { graphBounds, protoChain } from '../core'
import { createHistory } from '../core/history'
import { queryLabel, startId } from '../core/lookup'
import { displayKey, stringKey } from '../core/observation'
import { project } from '../core/project'
import { motionKey } from './canvas/flowMotion'
import { metrics, observedLayout } from './canvas/lessonLayout'
import NodeSearch from './canvas/NodeSearch.vue'
import ProtoCanvas from './canvas/ProtoCanvas.vue'
import ExportButton from './ExportButton.vue'
import CodePanel from './panels/CodePanel.vue'
import StepPanel from './panels/StepPanel.vue'
import SharePanel from './SharePanel.vue'
import StudioDialog from './StudioDialog.vue'
import ThemeToggle from './ThemeToggle.vue'
import WorkbenchNav from './WorkbenchNav.vue'
import '../styles/trace.css'

const props = defineProps<{
  link?: string
  allowExport?: boolean
  lab?: boolean
  status?: string
  title: string
  shortTitle?: string
  record: Trace
  source: string
  steps?: KeyStep[]
  queries?: ExampleQuery[]
  pinned?: boolean
  query: Query
  step: number
  notice?: string
}>()
const emit = defineEmits<{ custom: [q: Query], step: [index: number, playing: boolean], dismiss: [], query: [id?: string] }>()
const CourseList = defineAsyncComponent(() => import('./CourseList.vue'))
const screen = ref<HTMLElement>()
usePanelBack(screen)
const { width, height } = useElementSize(screen)
const mobile = computed(() => width.value > 0 && width.value <= 710)
const focused = ref(false)
const expanded = ref(false)
const canvas = ref<InstanceType<typeof ProtoCanvas>>()
const zoom = ref(1)
const settings = useDisplaySettings()
const settingNames = { stars: '星轨与节点光环', particles: '流光粒子', labels: '原型链标签' }
const panels = {
  explain: '完整讲解',
  share: '分享案例',
  export: '导出画布',
  courses: '原型链课程',
  directory: '八个案例',
  code: '代码与路径',
  settings: '显示设置',
  search: '搜索节点',
  query: '选择起点和属性',
}
const panel = ref<keyof typeof panels>()
const custom = ref<Query>()
const currentQuery = computed(() => custom.value ?? props.query)
const history = computed(() => {
  const h = createHistory(props.record)
  const steps = props.steps
  return steps ? { length: steps.length, at: (i: number) => h.at(steps[i]?.index ?? -1) } : h
})
const player = useTracePlayer(history, currentQuery)
const {
  frameIndex,
  frame,
  answer,
  playing,
  reduced,
  probing,
  moving,
  progress,
  rate,
  loop,
  jump,
  toggleLookup,
  toggleSteps,
  pause,
} = player
provide(motionKey, progress)
watch(
  () => props.step,
  (i) => {
    if (i !== frameIndex.value)
      jump(i)
  },
  { immediate: true },
)
watch([frameIndex, playing], ([i, running]) => emit('step', i, running))
watch(
  () => props.query,
  () => {
    if (props.lab || props.pinned)
      custom.value = undefined
  },
)
const graph = computed(() => frame.value.graph)
const lines = computed(() => props.steps?.map(s => s.line) ?? props.record.events.map(f => f.line))
const hop = computed(() => Math.floor(progress.value))
const lit = computed(() => answer.value.nodePath.slice(0, hop.value + 1))
const target = ref<HTMLElement | null>(null)
const { theme } = useTheme()
const full = ref(false)
const segment = ref('')
const landscape = computed(() => height.value > 0 && height.value < 470)
const { width: graphWidth, height: graphHeight } = useElementSize(target)
const compact = computed(() => mobile.value || landscape.value || (graphWidth.value > 0 && graphWidth.value < 660))
const projection = computed(() => {
  const focus = segment.value || startId(frame.value, currentQuery.value) || ''
  if (full.value)
    return project(frame.value, answer.value, focus, 30, 'all')

  // 先尝试展示相关分支。预计标题不足 12px 时只保留当前路径。
  const size = metrics(compact.value)
  if (!compact.value) {
    const context = project(frame.value, answer.value, focus, 9, 'context')
    const box = graphBounds(observedLayout(context.graph, false, false), size)
    if (graphWidth.value >= (box.width + 56) * 0.82 && graphHeight.value >= (box.height + 66) * 0.82)
      return context
  }
  const rows = Math.floor(graphHeight.value / (size.row * (compact.value ? 0.92 : 0.8)))
  const limit = landscape.value ? 2 : Math.max(2, Math.min(4, rows))
  return project(frame.value, answer.value, focus, limit, 'path')
})
const segmentPosition = computed(() => {
  const ids = answer.value.nodePath
  const visible = new Set(projection.value.graph.nodes.map(n => n.id))
  const start = ids.findIndex(id => visible.has(id))
  const end = ids.findLastIndex(id => visible.has(id))
  return `${start + 1}–${end + 1}/${ids.length}`
})
function toggleView() {
  segment.value = ''
  full.value = !full.value
}
watch([frameIndex, currentQuery, theme, () => props.allowExport, () => props.record], () => {
  segment.value = ''
  if (panel.value === 'export' || panel.value === 'share')
    close()
})
watch(hop, (i) => {
  if (!probing.value && reduced.value !== 'reduce')
    return
  const id = answer.value.nodePath[i]
  if (id && (!projection.value.graph.nodes.some(n => n.id === id) || projection.value.next === id))
    segment.value = id
})
const drawer = ref<HTMLDialogElement>()
function captureDrawer(el: unknown) {
  drawer.value = el instanceof HTMLDialogElement ? el : undefined
}
watch(
  drawer,
  (d) => {
    if (d && !d.open)
      d.showModal()
  },
  { flush: 'post' },
)

const path = computed(() =>
  answer.value.nodePath.map(id => graph.value.nodes.find(n => n.id === id)!),
)
const outcome = computed(() => {
  const { status, row } = answer.value
  if (status === 'null' || status === 'undefined')
    return `当前值为 ${status}，直接读取属性会抛出 TypeError`
  if (status === 'primitive')
    return '当前值为原始值，未追踪装箱后的原型链'
  if (status === 'absent')
    return currentQuery.value.start ? '尚未创建' : '等待选择对象'
  if (status === 'waiting')
    return '请选择属性'
  if (moving.value) {
    const here = path.value[hop.value]?.label
    if (reduced.value === 'reduce')
      return `第 ${hop.value + 1} 层 · ${here}`
    return probing.value
      ? `${here} 到 ${path.value[hop.value + 1]?.label} · ${hop.value + 1}/${answer.value.edgePath.length}`
      : `已暂停 · ${here} · 第 ${hop.value + 1} 跳`
  }
  if (status === 'missing')
    return '未命中 · 到达 null'
  if (row?.key === 'constructor' && row.value === 'ƒ' && row.refTo) {
    const target = graph.value.nodes.find(n => n.id === row.refTo)
    if (target)
      return `命中 · ƒ ${target.label}`
  }
  if (row?.kind === 'accessor') {
    const read = row.value.startsWith('get') ? '' : ' · 读取为 undefined'
    return `访问器 · ${row.value}${read}`
  }
  return `命中 · ${row?.value}`
})
const hasProbed = ref(false)
watch([frameIndex, currentQuery], () => (hasProbed.value = false))
function probePath() {
  if (!moving.value) {
    segment.value = ''
    hasProbed.value = true
    canvas.value?.fitAll?.()
  }
  toggleLookup()
}
const probeLabel = computed(() => {
  if (reduced.value === 'reduce')
    return moving.value ? '下一跳' : '逐层查看'
  if (moving.value)
    return probing.value ? '暂停查找' : '继续查找'
  return hasProbed.value ? '再次查找' : '演示查找'
})
const result = computed(() => {
  const end = path.value.at(-1)
  if (moving.value || !end || answer.value.status !== 'hit')
    return outcome.value
  return [answer.value.edgePath.length ? end.label : '自有属性', outcome.value].join(' · ')
})
const queryText = computed(() => {
  const label = queryLabel(currentQuery.value)
  return label.length > 24 ? `${label.slice(0, 8)}…${label.slice(-10)}` : label
})
const tabs = ref<HTMLElement>()
const { width: tabsWidth } = useElementSize(tabs)
watch([currentQuery, tabsWidth], () => {
  const bar = tabs.value
  const active = bar?.querySelector<HTMLElement>('[aria-pressed=true]')
  if (bar && active)
    bar.scrollLeft = active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2
}, { flush: 'post' })

const recorded = computed(() => {
  const names = props.steps?.[frameIndex.value]?.results
  return frame.value.bindings
    .filter(b => names?.includes(b.name))
    .map(b => `${b.name} = ${b.value}`)
    .join(' · ')
})
const values = computed(() =>
  frame.value.bindings
    .filter(b => !b.refTo)
    .map(b => `${b.name} = ${b.value}`)
    .join(' · '),
)
const details = computed(() => {
  const s = props.steps?.[frameIndex.value]
  const unbound = props.lab && props.record.events[frameIndex.value]?.unboundRead
  return {
    title: !frame.value.line
      ? '自由实验'
      : (s?.name ?? `运行记录 · 第 ${frame.value.line} 行 ${frame.value.column} 列`),
    narration: !frame.value.line
      ? '粘贴代码后运行，或从八个案例带入完整示例。'
      : (s?.explain
        ?? ((unbound && '本次读取结果未记录。将结果赋给变量即可观察。')
          || values.value
          || (graph.value.nodes.length
            ? `${queryLabel(currentQuery.value)} · ${outcome.value}`
            : frame.value.logs.length
              ? `日志 · ${frame.value.logs.at(-1)?.join(' ')}`
              : '表达式结果未记录。将结果赋给变量即可观察。'))),
    patch: [],
  }
})
watch(
  () => props.status,
  (status) => {
    if (status === 'success' && panel.value === 'code')
      close()
  },
)
function close() {
  drawer.value?.close()
  panel.value = undefined
}
function open(id: keyof typeof panels) {
  pause()
  panel.value = id
  if (id === 'code')
    nextTick(() => drawer.value?.querySelector('button')?.focus())
}
async function editCode() {
  if (mobile.value || focused.value)
    open('code')
  else
    expanded.value = false
  await nextTick()
  screen.value?.querySelector('textarea')?.focus()
}
function choose(q?: ExampleQuery) {
  pause()
  custom.value = undefined
  emit('query', q?.id)
}
async function locate(id: string) {
  pause()
  full.value = false
  segment.value = id
  close()
  await nextTick()
  canvas.value?.focusNode?.(id)
}
function inspect(id: string, key = currentQuery.value.key) {
  const binding = frame.value.bindings.find(b => b.refTo === id)
  const node = graph.value.nodes.find(n => n.id === id)
  if (!node)
    return
  if (node.kind === 'null')
    return locate(id)
  pause()
  full.value = false
  const preset = props.queries?.find(q => q.key === key && startId(frame.value, q) === id)
  if (preset) {
    choose(preset)
  }
  else {
    custom.value = { start: binding?.name ?? node.label, objectId: binding ? undefined : id, key }
    emit('custom', custom.value)
  }
  close()
  nextTick(() => locate(id))
}
const origin = ref('')
// 文本输入不能表示 Symbol 身份。沿链保留最近的同一键，点击时仍从原对象查找。
const queryOptions = computed(() => {
  const nodes = new Map(graph.value.nodes.map(n => [n.id, n]))
  const seen = new Set<string>()
  return protoChain(graph.value, origin.value).flatMap((id, i) => {
    const node = nodes.get(id)!
    return node.props.flatMap((row) => {
      if (seen.has(row.key))
        return []
      seen.add(row.key)
      if (i && !row.key.startsWith('@symbol:') && row.key !== '@empty')
        return []
      return [{ ...row, owner: i ? node.label : '' }]
    })
  })
})
const field = ref('')
function select() {
  origin.value = startId(frame.value, currentQuery.value) ?? ''
  field.value = displayKey(currentQuery.value.key)
  open('query')
}
function seek(line: number) {
  const i = lines.value.indexOf(line, frameIndex.value + 1)
  const next = i < 0 ? lines.value.indexOf(line) : i
  if (next >= 0) {
    jump(next)
    close()
  }
}
function cycle() {
  const options = [1, 1.5, 2, 0.5]
  rate.value = options[(options.indexOf(rate.value) + 1) % 4]
}
usePlayerKeys((key) => {
  if (panel.value)
    return
  if (key === 'Escape') {
    focused.value = false
  }
  else if (history.value.length > 1) {
    if (key === ' ')
      toggleSteps()
    else jump(frameIndex.value + (key === 'ArrowLeft' ? -1 : 1))
  }
})
</script>

<template>
  <main ref="screen" class="px-screen observed" :class="{ focused, expanded }">
    <header>
      <h2>
        <button aria-haspopup="dialog" aria-label="原型链课程目录" title="原型链课程目录" @click="open('courses')">
          <i class="i-ph-stack-fill" />Proto
        </button>
      </h2>
      <WorkbenchNav :mode="lab ? 'lab' : 'examples'" />
      <div class="tools">
        <button
          v-if="link"
          :disabled="!!custom"
          :title="custom ? '选择预设查询后可分享' : '分享当前案例查询'"
          aria-haspopup="dialog" aria-label="分享当前步骤"
          @click="open('share')"
        >
          <i class="i-ph-share-network-bold" /><em>分享</em>
        </button>
        <button
          :disabled="!graph.nodes.length || (lab && !allowExport)"
          title="导出图片"
          aria-haspopup="dialog" aria-label="导出图片"
          @click="open('export')"
        >
          <i class="i-ph-download-simple-bold" /><em>导出</em>
        </button>
        <button title="显示设置" aria-haspopup="dialog" aria-label="显示设置" @click="open('settings')">
          <i class="i-ph-gear-bold" />
        </button>
      </div>
    </header>

    <component
      :is="panel === 'code' ? 'dialog' : 'aside'"
      v-if="(!mobile && !focused && !expanded) || panel === 'code'"
      :ref="captureDrawer"
      :class="{ drawer: panel === 'code' }"
      @cancel.prevent="close"
    >
      <button
        v-if="panel === 'code'"
        class="close-code"
        aria-label="关闭代码"
        title="关闭代码"
        @click="close"
      >
        <i class="i-ph-x-bold" />
      </button>
      <slot
        name="editor"
        :line="frame.line"
        :column="frame.column"
        :statement="source.slice(frame.startOffset, frame.endOffset)"
      >
        <CodePanel :code="source" :steps="lines" :highlight="[frame.line, frame.end]" @seek="seek" />
      </slot>
      <slot name="fork" :close="close" :active-query="currentQuery" />
      <section v-if="graph.nodes.length" class="lookup">
        <h3><i class="i-ph-path-bold" />查找路径<small>路径推演</small></h3>
        <div v-for="(n, i) in path" :key="n.id" class="path-step">
          <button :class="{ visited: lit.includes(n.id) }" :title="`定位 ${n.label}`" @click="locate(n.id)">
            <b>{{ String(i + 1).padStart(2, '0') }}</b><code>{{ n.label }}</code><small>{{
              !lit.includes(n.id)
                ? '等待'
                : n.id === answer.hitNodeId
                  ? '命中'
                  : n.id === 'null'
                    ? '链尾'
                    : '继续'
            }}</small>
          </button>
          <button v-if="i && n.kind !== 'null'" class="path-origin" :aria-label="`从 ${n.label} 查找`" @click="inspect(n.id)">
            从此查找
          </button>
        </div>
        <p data-result>
          {{ outcome }}
        </p>
        <details v-if="values || frame.logs.length">
          <summary>{{ recorded ? `本步记录 · ${recorded}` : '查看运行记录' }}</summary>
          <p>{{ values }}</p>
          <p v-for="(log, i) in frame.logs" :key="i">
            {{ log.join(' ') }}
          </p>
        </details>
      </section>
    </component>
    <section class="stage" :class="{ empty: !graph.nodes.length }">
      <div class="bar">
        <button
          title="切换侧栏"
          aria-label="切换侧栏"
          :aria-haspopup="mobile || focused ? 'dialog' : undefined" :aria-expanded="mobile || focused ? panel === 'code' : !expanded"
          @click="mobile || focused ? open('code') : (expanded = !expanded)"
        >
          <i class="i-ph-sidebar-bold" />
        </button>
        <button aria-haspopup="dialog" data-do="choose" :title="title" :aria-label="title" @click="open('directory')">
          <code>{{ graphWidth < 520 && shortTitle ? shortTitle : title }}</code><i class="i-ph-caret-down-bold" />
        </button>
        <slot name="variant" :narrow="graphWidth < 520" />
        <button v-if="graph.nodes.length" class="view-mode" :aria-pressed="full" @click="toggleView">
          {{ full ? '路径' : '全图' }}
        </button>
        <button v-if="graph.nodes.length" data-do="search" :title="projection.hidden ? `搜索节点，另有 ${projection.hidden} 个隐藏` : '搜索节点'" aria-haspopup="dialog" aria-label="搜索节点" @click="open('search')">
          <i class="i-ph-magnifying-glass-bold" />
          <small v-if="projection.hidden" class="hidden-count">+{{ projection.hidden }}</small>
        </button>
        <button
          data-do="focus"
          :aria-pressed="focused"
          :title="focused ? '退出专注' : '专注模式'"
          :aria-label="focused ? '退出专注' : '专注模式'"
          @click="focused = !focused"
        >
          <i :class="focused ? 'i-ph-corners-in-bold' : 'i-ph-corners-out-bold'" />
        </button>
      </div>
      <div v-if="graph.nodes.length" class="queries">
        <div v-if="queries?.length" ref="tabs">
          <button
            v-for="q in queries"
            :key="q.id"
            :data-query="q.id"
            :title="queryLabel(q)"
            :aria-pressed="!custom && q === query"
            @click="choose(q)"
          >
            <span>{{ mobile && q.label ? q.label : queryLabel(q) }}</span>
          </button>
        </div>
        <button aria-haspopup="dialog" data-custom :title="`${queryLabel(currentQuery)} · 选择起点和属性`" :aria-pressed="!!custom || lab" @click="select">
          <code>{{ custom || lab ? queryText : '自选' }}</code>
        </button>
        <button
          data-probe
          :disabled="!answer.edgePath.length"
          :title="answer.status === 'hit' && !answer.edgePath.length ? '自有属性，原地命中' : outcome"
          @click="probePath"
        >
          <i class="i-ph-path-bold" />{{ probeLabel }}
        </button>
      </div>
      <div v-if="graph.nodes.length" class="status" role="status">
        <span v-if="notice" class="notice">
          {{ notice }}
          <button v-if="!lab" aria-label="关闭恢复提示" title="关闭恢复提示" @click="emit('dismiss')">
            <i class="i-ph-x-bold" />
          </button>
        </span>
        <span v-else-if="custom && link" class="notice">自选不可分享</span>
        <span>{{ result }}</span>
        <button v-if="!lab && (pinned || custom)" data-follow title="恢复本步推荐查询" @click="choose()">
          跟随讲解
        </button>
        <small v-if="full && zoom < 0.55">点节点查看局部</small>
      </div>
      <div ref="target" class="px-graph">
        <ProtoCanvas
          v-if="graph.nodes.length"
          ref="canvas"
          lesson
          :horizontal="landscape && !full"
          observed
          :graph="projection.graph"
          :enable-visibility-culling="projection.graph.nodes.length >= 12 && zoom >= 0.5"
          :mobile="compact"
          :overview="full"
          :simplified="full && zoom < 0.55"
          v-bind="settings"
          :trace="answer.edgePath"
          :flowing-edges="probing && moving ? answer.edgePath : []"
          :active="answer.hitNodeId ?? undefined"
          :hit="moving ? undefined : answer.row?.key"
          :key-name="currentQuery.key"
          :highlighted-nodes="lit"
          @zoom="zoom = $event"
          @inspect="inspect"
          @property="inspect"
          @focus-ref="inspect"
        />
        <div v-if="!graph.nodes.length && lab" class="empty-lab">
          <strong>{{
            notice
              || (!record.events.length
                ? status === 'success'
                  ? '空程序 · 没有语句'
                  : '从一段 JavaScript 开始'
                : values
                  ? `只有原始值 · ${values}`
                  : '没有可见对象')
          }}</strong>
          <div v-if="frame.logs.length" class="lab-logs">
            <b>运行日志</b>
            <div v-for="(log, i) in frame.logs" :key="i">
              {{ log.join(' ') }}
            </div>
          </div>
          <p>把对象或函数赋给顶层变量，运行后即可查看原型链。</p>
          <button :aria-haspopup="mobile || focused ? 'dialog' : undefined" @click="editCode">
            编辑代码
          </button>
        </div>
      </div>
      <div v-if="graph.nodes.length" class="graphfoot">
        <div class="legend">
          <span>[[Prototype]]</span><span>prototype</span><span>constructor</span>
        </div>
        <div v-if="projection.previous || projection.next" class="segments">
          <button v-if="projection.previous" @click="segment = projection.previous">
            上段
          </button>
          <span>{{ segmentPosition }}</span>
          <button v-if="projection.next" @click="segment = projection.next">
            下段
          </button>
        </div>
        <div class="px-zoom">
          <button title="缩小" aria-label="缩小" @click="canvas?.zoomBy(-0.18)">
            <i class="i-ph-minus-bold" />
          </button>
          <button title="重置布局" aria-label="重置布局" @click="canvas?.resetLayout()">
            <span>{{ Math.round(zoom * 100) }}%</span><i class="i-ph-arrow-counter-clockwise-bold" />
          </button>
          <button title="放大" aria-label="放大" @click="canvas?.zoomBy(0.18)">
            <i class="i-ph-plus-bold" />
          </button>
        </div>
      </div>
    </section>
    <StepPanel
      demo
      timeline
      :current="details"
      :step="frameIndex"
      :total="Math.max(0, history.length - 1)"
      :playing="playing"
      :rate="rate"
      :loop="loop"
      @explain="open('explain')"
      @jump="jump"
      @next="jump(frameIndex + 1)"
      @prev="jump(frameIndex - 1)"
      @toggle-play="toggleSteps"
      @speed="cycle"
      @cycle="loop = !loop"
    />
    <StudioDialog v-if="panel && panel !== 'code'" :title="panels[panel]" @close="close">
      <template v-if="panel === 'explain'">
        <strong>{{ details.title }}</strong>
        <p class="explanation">
          {{ details.narration }}
        </p>
      </template>
      <SharePanel
        v-if="panel === 'share' && link"
        :url="link"
        :summary="`${title} · ${queryLabel(currentQuery)} · ${outcome}`"
        hint="链接会还原案例、版本、关键帧和查询。"
      />
      <ExportButton
        v-if="panel === 'export' && (!lab || allowExport)"
        :target="target"
        :filename="lab ? 'prototype.png' : 'example.png'"
      />
      <CourseList v-if="panel === 'courses'" @close="close" />
      <slot v-if="panel === 'directory'" name="directory" :close="close" />
      <template v-if="panel === 'settings'">
        <ThemeToggle /><button
          v-for="(text, id) in settingNames"
          :key="id"
          :aria-pressed="settings[id]"
          @click="settings[id] = !settings[id]"
        >
          {{ text }} · {{ settings[id] ? '开启' : '关闭' }}
        </button>
      </template>
      <NodeSearch v-if="panel === 'search'" browse :nodes="graph.nodes" @pick="inspect" />
      <form
        v-if="panel === 'query'"
        class="query-form"
        @submit.prevent="
          inspect(origin, field === displayKey(currentQuery.key) ? currentQuery.key : stringKey(field))
        "
      >
        <select v-model="origin" aria-label="起点">
          <option v-for="n in graph.nodes" :key="n.id" :value="n.id" :disabled="n.kind === 'null'">
            {{ n.label }}
          </option>
        </select>
        <input v-model="field" aria-label="属性名" placeholder="输入属性名">
        <button :disabled="!origin || !field">
          查找
        </button>
        <button v-for="p in queryOptions" :key="p.key" type="button" @click="inspect(origin, p.key)">
          {{ displayKey(p.key) }} · {{ p.value }}{{ p.owner ? ` · 来自 ${p.owner}` : '' }}
        </button>
      </form>
    </StudioDialog>
    <slot name="dialogs" />
  </main>
</template>
