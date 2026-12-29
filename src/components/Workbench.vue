<script setup lang="ts">
import type { Scene } from '~/core'
import { useElementSize, useEventListener } from '@vueuse/core'
import { computed, defineAsyncComponent, provide, ref, toRef, watch } from 'vue'
import { useGraphFocus } from '~/composables/useGraphFocus'
import { buildShareUrl } from '~/composables/useShareLink'
import { useStudio } from '~/composables/useStudio'
import { useTheme } from '~/composables/useTheme'
import { replay } from '~/core'
import { modes } from '~/scenes/studio'
import { useDisplaySettings, usePanelBack, usePlayerKeys } from '../composables/useWorkbench'
import { motionKey } from './canvas/flowMotion'
import NodeSearch from './canvas/NodeSearch.vue'
import ProtoCanvas from './canvas/ProtoCanvas.vue'
import ExportButton from './ExportButton.vue'
import CodePanel from './panels/CodePanel.vue'
import StepPanel from './panels/StepPanel.vue'
import TracePanel from './panels/TracePanel.vue'
import SharePanel from './SharePanel.vue'
import StudioDialog from './StudioDialog.vue'
import ThemeToggle from './ThemeToggle.vue'
import WorkbenchNav from './WorkbenchNav.vue'

const props = defineProps<{ lesson?: Scene }>()
const CourseList = defineAsyncComponent(() => import('./CourseList.vue'))
const { mode, own, q, demo, example, scene, selected, player, details, trail, selectMode, choose } = useStudio(toRef(props, 'lesson'))
const { playing, step, total, moving, graph, current, progress, loop, rate } = player
provide(motionKey, progress)
const { explore, node, dimmed, description, relatedEdges } = useGraphFocus(graph, selected)
const screen = ref<HTMLElement>()
usePanelBack(screen)
const { width } = useElementSize(screen, undefined, { box: 'border-box' })
const mobile = computed(() => width.value > 0 && width.value <= 710)
const expanded = ref(false)
const focused = ref(false)
const canvas = ref<InstanceType<typeof ProtoCanvas>>()
const target = ref<HTMLElement | null>(null)
const zoom = ref(1)
const settings = useDisplaySettings()
const settingNames = { stars: '星轨与节点光环', particles: '流光粒子', labels: '原型链标签' }
const panels = { explain: '完整讲解', courses: '原型链课程', select: '切换表达式', code: '代码与路径', settings: '显示设置', search: '搜索节点', share: '分享当前步骤', export: '导出当前视图' }
const panel = ref<keyof typeof panels>()
const choices = computed(() => demo.value.examples.map(e => e.text))
const visited = computed(() => example.value.nodes.slice(0, step.value + Number(!moving.value)))
const display = computed(() => {
  if (node.value)
    return { path: [], trace: [], lit: [node.value.id], edges: relatedEdges.value }
  if (props.lesson) {
    if (explore.hoverId.value && !playing.value)
      return { path: [], trace: [], lit: explore.highlightedNodes.value, edges: explore.highlightedEdges.value }
    const focus = current.value?.focus
    const trace = current.value?.traverse ?? []
    return { path: [], trace, lit: focus?.nodes ?? [], edges: (focus?.edges ?? []).filter(id => !trace.includes(id)) }
  }
  const e = example.value
  const path = visited.value
  return {
    path,
    lit: path,
    edges: e.edges.slice(0, Math.max(0, step.value - 1)),
    trace: step.value ? [e.edges[step.value - 1]] : [],
    active: moving.value ? undefined : path.at(-1),
    hit: step.value === total.value && !moving.value && e.hit ? e.key : undefined,
  }
})
const flowing = computed(() => playing.value && moving.value ? display.value.trace : [])
const graphMode = computed(() => props.lesson?.id === 'd2' ? 'map' : props.lesson ? undefined : mode.value.id)
// d1 只补充引用，沿用完整图的两行坐标，避免同层长边穿过另一组构造函数。
const layoutGraph = computed(() => props.lesson?.id === 'd1' ? replay(props.lesson, props.lesson.steps.length) : undefined)
const canvasId = computed(() => props.lesson?.id ?? mode.value.id)
const { theme } = useTheme()
const url = computed(() => {
  const base = window.location.origin + window.location.pathname
  if (props.lesson)
    return buildShareUrl(base, scene.value.id, step.value, theme.value)
  const query = new URLSearchParams({ mode: mode.value.id, q: String(q.value), own: own.value ? '1' : '0', step: String(step.value), theme: theme.value })
  return `${base}#/?${query.toString()}`
})
const caption = computed(() => ({
  title: props.lesson?.title ?? example.value.text,
  conclusion: details.value ? `第 ${step.value + Number(!props.lesson)} 步 · ${details.value.title}` : '初始状态',
}))
const summary = computed(() => [scene.value.title, props.lesson ? current.value?.title : example.value.text, props.lesson ? '' : visited.value.join(' / '), details.value?.narration].filter(Boolean).join('\n'))

function edit(key: keyof typeof panels) {
  player.pause()
  panel.value = key
}
function inspect(id: string, fromSearch = false) {
  panel.value = undefined
  player.pause()
  explore.setHover(null)
  if (fromSearch && selected.value === id)
    canvas.value?.focusNode(id)
  else
    selected.value = !fromSearch && id === selected.value ? '' : id
}
function jump(i: number) {
  panel.value = undefined
  selected.value = ''
  player.jump(i)
}
function run() {
  explore.setHover(null)
  selected.value = ''
  player.toggle()
}
function runExample(i: number) {
  panel.value = undefined
  choose(i)
}
function cycleSpeed() {
  const rates = [1, 1.5, 2, 0.5]
  rate.value = rates[(rates.indexOf(rate.value) + 1) % rates.length]
}
watch([() => scene.value.id, step, theme], () => {
  if (panel.value === 'export' || panel.value === 'share')
    panel.value = undefined
})
watch(canvasId, () => {
  explore.setHover(null)
  panel.value = undefined
  zoom.value = 1
})
usePlayerKeys((key) => {
  if (panel.value)
    return
  if (key === 'Escape') {
    if (selected.value)
      selected.value = ''
    else
      focused.value = false
  }
  else if (key === ' ') {
    run()
  }
  else {
    jump(step.value + (key === 'ArrowLeft' ? -1 : 1))
  }
})
useEventListener(document, 'visibilitychange', () => {
  if (document.hidden)
    player.pause()
})
</script>

<template>
  <main ref="screen" class="px-screen" :class="{ 'wide-map': graphMode === 'map', expanded, focused, 'course': lesson }">
    <header>
      <h2>
        <button aria-haspopup="dialog" aria-label="原型链课程目录" title="原型链课程目录" @click="edit('courses')">
          <i class="i-ph-stack-fill" />Proto
        </button>
      </h2>
      <WorkbenchNav :mode="lesson ? 'course' : 'fast'" />
      <div class="tools">
        <button title="分享当前步骤" aria-haspopup="dialog" aria-label="分享当前步骤" @click="edit('share')">
          <i class="i-ph-share-network-bold" /><em>分享</em>
        </button>
        <button title="导出图片" aria-haspopup="dialog" aria-label="导出图片" @click="edit('export')">
          <i class="i-ph-download-simple-bold" /><em>导出</em>
        </button>
        <button title="显示设置" aria-haspopup="dialog" aria-label="显示设置" @click="edit('settings')">
          <i class="i-ph-gear-bold" />
        </button>
      </div>
    </header>
    <aside>
      <CodePanel :code="scene.code" :highlight="current?.codeRange" :choices="lesson ? undefined : choices" :selected="q" @choose="runExample" />
      <TracePanel :items="trail" :step="step" :demo="!lesson" @jump="jump" />
    </aside>
    <section class="stage">
      <div class="bar">
        <button title="切换侧栏" aria-label="切换侧栏" :aria-haspopup="mobile || focused ? 'dialog' : undefined" :aria-expanded="mobile || focused ? panel === 'code' : !expanded" @click="mobile || focused ? edit('code') : expanded = !expanded">
          <i class="i-ph-sidebar-bold" />
        </button>
        <select class="quick-scenes" aria-label="原型链场景" :value="lesson ? '' : mode.id" @change="selectMode(modes.find(m => m.id === ($event.target as HTMLSelectElement).value)!.id)">
          <option v-if="lesson" disabled value="">
            返回演示
          </option>
          <option v-for="m in modes" :key="m.id" :value="m.id">
            {{ m.title }}
          </option>
        </select>
        <button aria-haspopup="dialog" data-do="choose" :title="lesson ? '切换课程' : '切换表达式'" @click="edit(lesson ? 'courses' : 'select')">
          <code>{{ lesson ? `${lesson.id.toUpperCase()} · ${lesson.title}` : example.text }}</code><i class="i-ph-caret-down-bold" />
        </button>
        <button v-if="!lesson && mode.id !== 'map'" data-do="own" role="switch" :aria-checked="own" title="给 p1 添加同名方法" @click="choose(mode.id === 'shared' ? 0 : 1, !own)">
          <b />屏蔽 say
        </button>
        <button data-do="search" title="搜索节点" aria-haspopup="dialog" aria-label="搜索节点" @click="edit('search')">
          <i class="i-ph-magnifying-glass-bold" />
        </button>
        <button data-do="focus" :aria-pressed="focused" :title="focused ? '退出专注' : '专注模式'" :aria-label="focused ? '退出专注' : '专注模式'" @click="focused = !focused">
          <i :class="focused ? 'i-ph-corners-in-bold' : 'i-ph-corners-out-bold'" />
        </button>
      </div>
      <div ref="target" class="px-graph">
        <ProtoCanvas
          :key="canvasId" ref="canvas" :mode="graphMode" :lesson="!!lesson" :graph="graph" :layout-graph="layoutGraph" :mobile="mobile"
          v-bind="settings" :trace="display.trace" :flowing-edges="flowing" :path="display.path" :active="display.active"
          :selected="selected" :hit="display.hit" :highlighted-nodes="display.lit" :highlighted-edges="display.edges"
          :dimmed-nodes="dimmed" :enable-visibility-culling="graph.nodes.length >= 12"
          @zoom="zoom = $event" @inspect="inspect" @focus-ref="inspect"
          @node-hover="id => lesson && !selected && !playing && explore.setHover(id)"
        />
      </div>
      <div class="graphfoot">
        <div class="legend">
          <span>[[Prototype]]</span><span>prototype</span><span>constructor</span>
        </div>
        <div class="px-zoom">
          <button title="缩小" aria-label="缩小" @click="canvas?.zoomBy(-0.18)">
            <i class="i-ph-minus-bold" />
          </button>
          <button title="重置布局" aria-label="重置布局" @click="selected = ''; canvas?.resetLayout()">
            <span>{{ Math.round(zoom * 100) }}%</span><i class="i-ph-arrow-counter-clockwise-bold" />
          </button>
          <button title="放大" aria-label="放大" @click="canvas?.zoomBy(0.18)">
            <i class="i-ph-plus-bold" />
          </button>
        </div>
      </div>
    </section>
    <div v-if="node" class="inspect" aria-live="polite">
      <div>
        <b>{{ node.label }}</b><small v-if="lesson">{{ node.props.map(p => `${p.key} = ${p.value}`).join(' · ') }}</small>
        <small v-else>{{ description }}</small>
      </div>
      <button title="取消聚焦" aria-label="取消聚焦" @click="selected = ''">
        <i class="i-ph-x-bold" />
      </button>
    </div>
    <StepPanel
      :current="details"
      :step="step" :total="total" :playing="playing" :moving="moving" :demo="!lesson" :rate="rate" :loop="loop" @explain="edit('explain')"
      @jump="jump" @next="jump(step + 1)" @prev="jump(step - 1)" @toggle-play="run" @speed="cycleSpeed"
      @cycle="loop = !loop; if (loop && !playing) run()"
    />
    <StudioDialog v-if="panel" :title="panels[panel]" @close="panel = undefined">
      <template v-if="panel === 'explain'">
        <strong>{{ details?.title ?? '初始状态' }}</strong>
        <p class="explanation">
          {{ details?.narration ?? '点击播放，或用左右方向键逐步查看。' }}
        </p>
      </template>
      <CourseList v-if="panel === 'courses'" :active="lesson?.id" @close="panel = undefined" />
      <template v-if="panel === 'settings'">
        <ThemeToggle />
        <button v-for="(text, id) in settingNames" :key="id" :aria-pressed="settings[id]" @click="settings[id] = !settings[id]">
          {{ text }}&emsp;{{ settings[id] ? '开启' : '关闭' }}
        </button>
      </template>
      <NodeSearch v-if="panel === 'search'" browse :nodes="graph.nodes" @pick="id => inspect(id, true)" />
      <template v-if="panel === 'code'">
        <CodePanel :code="scene.code" :highlight="current?.codeRange" :choices="lesson ? undefined : choices" :selected="q" @choose="runExample" />
        <TracePanel :items="trail" :step="step" :demo="!lesson" @jump="jump" />
      </template>
      <template v-if="panel === 'select'">
        <button v-for="(text, i) in choices" :key="text" :aria-pressed="q === i" @click="runExample(i)">
          {{ text }}
        </button>
      </template>
      <SharePanel v-if="panel === 'share'" :summary="summary" :url="url" />
      <ExportButton v-if="panel === 'export'" :target="target" :caption="caption" :filename="`${scene.id}-step${step}.png`" />
    </StudioDialog>
  </main>
</template>
