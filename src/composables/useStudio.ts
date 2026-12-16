import type { Ref } from 'vue'
import type { Scene, Step } from '~/core'
import type { Mode } from '~/scenes/studio'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createDemo, modes } from '~/scenes/studio'
import { useDeepLink } from './useDeepLink'
import { usePlayer } from './usePlayer'
import { parseShareQuery } from './useShareLink'
import { useTheme } from './useTheme'

export function useStudio(lesson: Readonly<Ref<Scene | undefined>>) {
  const route = useRoute()
  const router = useRouter()
  const { setTheme, theme } = useTheme()
  const mode = computed(() => modes.find(m => m.id === route.query.mode) ?? modes[0])
  const own = computed(() => mode.value.id !== 'map' && route.query.own === '1')
  const demo = computed(() => createDemo(mode.value.id, own.value))
  const q = computed(() => {
    const value = Number(route.query.q)
    return demo.value.examples[value] ? value : mode.value.initial
  })
  const example = computed(() => demo.value.examples[q.value])
  const scene = computed<Scene>(() => {
    if (lesson.value)
      return lesson.value
    const e = example.value
    return {
      id: [mode.value.id, q.value, own.value].join('-'),
      title: mode.value.title,
      code: demo.value.code.join('\n'),
      initial: demo.value.graph,
      steps: e.edges.map(id => ({ title: e.title, narration: e.detail, patch: [], traverse: [id] })),
    }
  })
  function readStep() {
    return route.query.step == null && !lesson.value ? scene.value.steps.length : parseShareQuery(route.query).step
  }
  const initialTheme = parseShareQuery(route.query).theme
  if (initialTheme)
    setTheme(initialTheme)
  const player = usePlayer(scene, { initialStep: readStep(), readingMs: lesson.value ? 2200 : 0 })
  const { step, total, moving, current } = player
  const selected = ref('')
  const sceneId = computed(() => scene.value.id)
  useDeepLink({
    sceneId,
    query: () => route.query,
    step,
    goto: player.goto,
    setTheme,
    readStep,
    replaceQuery: query => router.replace({ query: { ...query, theme: theme.value } }),
  })
  watch(theme, (value) => {
    if (value !== route.query.theme)
      router.replace({ query: { ...route.query, step: String(step.value), theme: value } })
  }, { flush: 'post' })
  watch([sceneId, step], () => {
    selected.value = ''
  })

  function selectMode(id: Mode) {
    return router.push({ path: '/', query: { mode: id } })
  }
  async function choose(index: number, shadow = own.value) {
    player.pause()
    const query = { mode: mode.value.id, q: String(index), own: shadow ? '1' : '0', step: '0', theme: theme.value }
    await router.replace({ path: '/', query })
    if (lesson.value || q.value !== index || own.value !== shadow)
      return
    selected.value = ''
    player.jump(0)
    player.toggle()
  }
  const details = computed<Step | null>(() => {
    if (lesson.value)
      return current.value
    const e = example.value
    const node = e.nodes[step.value]
    const next = e.nodes[step.value + 1]
    if (moving.value) {
      return { title: (e.direct ? '追踪引用 ' : '沿原型链查找 ') + e.key, narration: `从 ${e.nodes[step.value - 1]} 前往 ${node}。`, patch: [] }
    }
    if (step.value === total.value)
      return { title: e.title, narration: e.detail, patch: [] }
    return {
      title: e.direct ? `读取 ${e.text}` : `检查 ${node} 自身的属性`,
      narration: e.direct
        ? `该属性指向 ${next}。`
        : next === 'null' ? `未找到 ${e.key}。原型是 null，查找到此结束。` : `没有找到 ${e.key}，继续检查 ${next}。`,
      patch: [],
    }
  })
  const trail = computed(() => {
    if (lesson.value)
      return ['初始状态', ...lesson.value.steps.map(s => s.title)].map(title => ({ title, note: '' }))
    const e = example.value
    return e.nodes.map((title, i) => {
      let note = '待检查'
      if (i === step.value && moving.value) {
        note = '沿连线查找中'
      }
      else if (i <= step.value) {
        if (e.direct)
          note = i ? '引用目标' : `读取 ${e.key}`
        else if (title === 'null')
          note = '返回 undefined'
        else
          note = (title === e.hit ? '命中 ' : '未找到 ') + e.key
      }
      return { title, note }
    })
  })
  return { mode, own, q, demo, example, scene, selected, player, details, trail, selectMode, choose }
}
