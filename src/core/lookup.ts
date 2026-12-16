import type { FrameView } from './history'
import type { LookupResult } from './traverse'
import type { PropRow } from './types'
import { displayKey } from './observation'
import { protoChain, resolveLookup } from './traverse'

export interface Query {
  start: string
  key: string
  objectId?: string
  result?: string
}
export interface Answer extends LookupResult {
  status: 'absent' | 'null' | 'undefined' | 'primitive' | 'hit' | 'missing' | 'waiting'
  row?: PropRow
  recorded: string
}
export function startId(frame: FrameView, q: Query) {
  return q.objectId ?? frame.bindings.find(b => b.name === q.start)?.refTo
}
export function lookup(frame: FrameView, q: Query): Answer {
  const id = startId(frame, q)
  const { graph, bindings } = frame
  const exists = id && id !== 'null' && graph.nodes.some(n => n.id === id)
  const binding = !q.objectId && bindings.find(b => b.name === q.start)
  function unavailable(): Answer['status'] {
    if (id === 'null')
      return 'null'
    if (!binding || binding.refTo)
      return 'absent'
    if (binding.value === 'null' || binding.value === 'undefined')
      return binding.value
    return 'primitive'
  }
  const path = resolveLookup(graph, exists && q.key ? id : '', q.key)
  const row = graph.nodes.find(n => n.id === path.hitNodeId)?.props.find(p => p.key === q.key)
  const recorded = bindings.find(b => b.name === q.result)?.value ?? '未记录'
  return {
    ...path,
    row,
    recorded,
    status: !exists ? unavailable() : !q.key ? 'waiting' : path.found ? 'hit' : 'missing',
  }
}
export function queryLabel(q: Query) {
  const name = q.start || '选择起点'
  const key = displayKey(q.key)
  if (q.key === '@empty')
    return `${name}[""]`
  if (!key)
    return `${name}.属性`
  if (q.key.startsWith('@symbol:'))
    return name + key
  return /^[$_\p{ID_Start}][$\p{ID_Continue}]*$/u.test(key)
    ? `${name}.${key}`
    : `${name}[${JSON.stringify(key)}]`
}
export function defaultQuery(frame: FrameView): Query {
  const { graph, bindings } = frame
  const first = bindings.find(b => b.refTo)
  const start = first?.name ?? ''
  if (first?.refTo) {
    for (const id of protoChain(graph, first.refTo)) {
      const node = graph.nodes.find(n => n.id === id)!
      if (node.meta?.builtin && id !== first.refTo)
        break
      const row
        = node.props.find(p => !['name', 'length', 'constructor'].includes(p.key)) ?? node.props[0]
      if (row)
        return { start, key: row.key }
    }
  }
  return { start, key: '' }
}
