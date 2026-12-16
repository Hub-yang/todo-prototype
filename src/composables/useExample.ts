import type { LocationQuery } from 'vue-router'
import type { Variant } from '../examples/catalog'
import { computed, inject, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { definitions } from '../examples/catalog'

export interface ExampleSelection {
  id: string
  variant: string
  q: string
  pinned: boolean
  step: number
  notice?: string
}

function stepId(variant: Variant, index: number) {
  return variant.steps[index].linkStep ?? index + 1
}

function stepIndex(variant: Variant, step: string | undefined) {
  const i = variant.steps.findIndex((_, index) => String(stepId(variant, index)) === step)
  return i < 0 ? variant.steps.length - 1 : i
}

export function parseExample(id: string, query: LocationQuery): ExampleSelection {
  const item = definitions.find(d => d.id === id) ?? definitions[0]
  const variant = item.variants.find(v => v.id === query.variant) ?? item.variants[0]
  const index = stepIndex(variant, typeof query.step === 'string' ? query.step : undefined)
  const step = stepId(variant, index)
  const explicit = variant.queries.find(v => v.id === query.q)
  const q = explicit ?? variant.queries.find(v => v.id === variant.steps[index].query) ?? variant.queries[0]
  const allowed: Record<string, string> = { variant: variant.id, q: q.id, step: String(step) }
  const bad
    = id !== item.id
      || Object.entries(query).some(([k, v]) => !Object.hasOwn(allowed, k) || v !== allowed[k])
  return {
    id: item.id,
    variant: variant.id,
    q: q.id,
    pinned: !!explicit,
    step,
    notice: bad ? '链接含无效参数，已恢复可用选项' : undefined,
  }
}

export function useExample() {
  const route = useRoute()
  const router = useRouter()
  const last = inject('lastExample', ref(''))
  const running = ref(false)
  const selection = ref(parseExample('01', {}))
  const item = computed(() => definitions.find(d => d.id === selection.value.id)!)
  const variant = computed(() => item.value.variants.find(v => v.id === selection.value.variant)!)
  const index = computed(() => stepIndex(variant.value, String(selection.value.step)))
  const query = computed(() => variant.value.queries.find(q => q.id === selection.value.q)!)
  watch(
    () => route.fullPath,
    () => {
      if (route.params.id && route.path.startsWith('/examples/')) {
        running.value = false
        selection.value = parseExample(String(route.params.id), route.query)
      }
    },
    { immediate: true },
  )
  function syncStep(index: number, playing: boolean) {
    running.value = playing
    selection.value.step = stepId(variant.value, index)
    if (!selection.value.pinned)
      selectQuery()
  }
  function selectQuery(id?: string) {
    selection.value.pinned = !!id
    selection.value.q = id ?? variant.value.steps[index.value].query ?? variant.value.queries[0].id
  }
  watch(
    [selection, running],
    ([s, playing]) => {
      // 无 q 时刷新仍跟随讲解。显式分享链接始终带上当前预设。
      last.value = `/examples/${s.id}?variant=${s.variant}&step=${s.step}${s.pinned ? `&q=${s.q}` : ''}`
      // 对照版本和返回案例始终使用实时帧，地址只在停下后更新。
      if (playing || !route.path.startsWith('/examples/'))
        return
      const current = parseExample(String(route.params.id), route.query)
      if (s.step !== current.step || s.q !== current.q || s.pinned !== current.pinned || (current.notice && !s.notice))
        void router.replace(last.value)
    },
    { immediate: true, deep: true },
  )
  function changeVariant(id: string) {
    const name = variant.value.steps[index.value]?.name
    const next = item.value.variants.find(v => v.id === id)!
    const match = next.steps.findIndex(s => s.name === name)
    const step = stepId(next, match < 0 ? next.steps.length - 1 : match)
    const q = selection.value.pinned ? next.queries.find(q => q.id === selection.value.q)?.id : undefined
    return router.push({
      path: `/examples/${item.value.id}`,
      query: { variant: id, step: String(step), q },
    })
  }
  return { selection, item, variant, query, index, sessionPath: last, changeVariant, syncStep, selectQuery }
}
