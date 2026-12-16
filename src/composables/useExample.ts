import type { LocationQuery } from 'vue-router'
import { computed, inject, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { definitions } from '../examples/catalog'

export interface ExampleSelection {
  id: string
  variant: string
  q: string
  step: number
  notice?: string
}

export function parseExample(id: string, query: LocationQuery): ExampleSelection {
  const item = definitions.find(d => d.id === id) ?? definitions[0]
  const variant = item.variants.find(v => v.id === query.variant) ?? item.variants[0]
  const q = variant.queries.find(v => v.id === query.q) ?? variant.queries[0]
  const step = variant.steps.findIndex((_, i) => String(i + 1) === query.step) + 1 || variant.steps.length
  const allowed: Record<string, string> = { variant: variant.id, q: q.id, step: String(step) }
  const bad
    = id !== item.id
      || Object.entries(query).some(([k, v]) => !Object.hasOwn(allowed, k) || v !== allowed[k])
  return {
    id: item.id,
    variant: variant.id,
    q: q.id,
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
    selection.value.step = index + 1
  }
  watch(
    [selection, running],
    ([s, playing]) => {
      last.value = `/examples/${s.id}?variant=${s.variant}&step=${s.step}&q=${s.q}`
      // 对照版本和返回案例始终使用实时帧，地址只在停下后更新。
      if (playing || !route.path.startsWith('/examples/'))
        return
      const current = parseExample(String(route.params.id), route.query)
      if (s.step !== current.step || s.q !== current.q || (current.notice && !s.notice))
        void router.replace(last.value)
    },
    { immediate: true, deep: true },
  )
  function changeVariant(id: string) {
    const name = variant.value.steps[selection.value.step - 1]?.name
    const next = item.value.variants.find(v => v.id === id)!
    const step = next.steps.findIndex(s => s.name === name) + 1 || next.steps.length
    const q = next.queries.find(q => q.id === selection.value.q) ?? next.queries[0]
    return router.push({
      path: `/examples/${item.value.id}`,
      query: { variant: id, step: String(step), q: q.id },
    })
  }
  return { selection, item, variant, query, changeVariant, syncStep }
}
