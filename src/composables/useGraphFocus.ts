import type { Ref } from 'vue'
import type { GraphState } from '~/core'
import { computed } from 'vue'
import { protoChain } from '~/core'
import { useExplore } from './useExplore'

export function useGraphFocus(graph: Readonly<Ref<GraphState>>, selected: Ref<string>) {
  const explore = useExplore(graph)
  const node = computed(() => graph.value.nodes.find(n => n.id === selected.value))
  const related = computed(() => {
    if (!node.value)
      return []
    const id = node.value.id
    const ids = new Set(protoChain(graph.value, id))
    for (const e of graph.value.edges) {
      if (e.target === id)
        ids.add(e.source)
      if (e.source === id)
        ids.add(e.target)
    }
    return [...ids]
  })
  const relatedEdges = computed(() => {
    const id = node.value?.id
    if (!id)
      return []
    const chain = new Set(protoChain(graph.value, id))
    return graph.value.edges
      .filter(e => e.source === id || e.target === id || (e.kind === 'proto' && chain.has(e.source)))
      .map(e => e.id)
  })
  const dimmed = computed(() => node.value
    ? graph.value.nodes.map(n => n.id).filter(id => !related.value.includes(id))
    : explore.dimmedNodes.value)
  const description = computed(() => {
    if (!node.value)
      return ''
    const n = node.value
    if (n.kind === 'null')
      return '原型链在此结束。'
    if (n.kind === 'function')
      return `${n.id}.prototype 指向该构造函数的原型对象。`
    const base = graph.value.edges.find(e => e.source === n.id && e.kind === 'proto')
    if (base?.target === 'Person.prototype')
      return n.props.some(p => p.key === 'say') ? '自有 say 会屏蔽原型上的同名方法。' : '沿 [[Prototype]] 可以访问 Person.prototype。'
    return base ? `${n.id} 的原型是 ${base.target}。` : '此图中没有更上层的原型。'
  })
  return { explore, node, dimmed, description, relatedEdges }
}
