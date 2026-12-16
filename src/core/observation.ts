import type { ProtoEdge, ProtoNode } from './types'

export interface Binding {
  name: string
  value: string
  refTo?: string
}
export interface Frame {
  column: number
  startOffset: number
  endOffset: number
  unboundRead?: boolean
  line: number
  end: number
  nodes: number[]
  edges: number
  bindings: Binding[]
  logCount: number
}
export interface Trace {
  version: 1
  suggestion?: { start: string, key: string }
  pool: (ProtoNode | ProtoEdge[])[]
  events: Frame[]
  logs: string[][]
}
export function stringKey(name: string) {
  if (name === '')
    return '@empty'
  return name.startsWith('@') ? `@string:${name}` : name
}
export function displayKey(key: string) {
  if (key === '@empty')
    return '""'
  if (key.startsWith('@symbol:'))
    return `[${key.slice(8)}]`
  return key.replace(/^@string:/, '')
}

function assert(ok: unknown): asserts ok {
  if (!ok)
    throw new Error('观察记录无效')
}
function text(value: unknown) {
  return typeof value === 'string'
}
function validId(value: string) {
  return /^(?:null|n[1-9]\d{0,2})$/.test(value)
}
export function decodeTrace(raw: string): Trace {
  assert(raw.length <= 1800000)
  const data: Trace = JSON.parse(raw)
  assert(
    data.version === 1
    && Array.isArray(data.pool)
    && Array.isArray(data.events)
    && data.events.length <= 5000,
  )
  assert(
    Array.isArray(data.logs)
    && data.logs.length <= 200
    && data.logs.every(log => Array.isArray(log) && log.every(text)),
  )
  if (data.suggestion !== undefined) {
    const { start, key } = data.suggestion
    assert(text(start) && start.length > 0 && text(key) && key.length > 0 && !key.startsWith('@symbol:'))
  }
  const ids = new Set<string>()
  for (const item of data.pool) {
    if (Array.isArray(item)) {
      assert(
        item.every(
          e =>
            validId(e.source)
            && validId(e.target)
            && ['proto', 'prototype', 'constructor'].includes(e.kind)
            && e.id === `${e.source}-${e.kind}-${e.target}`,
        ),
      )
      continue
    }
    assert(
      validId(item.id)
      && text(item.label)
      && ['plain', 'prototype', 'function', 'null'].includes(item.kind),
    )
    ids.add(item.id)
    assert(
      Array.isArray(item.props)
      && item.props.every(p => text(p.key) && text(p.value) && ['accessor', 'data'].includes(p.kind)),
    )
  }
  ids.delete('null')
  assert(ids.size <= 500)
  let logged = 0
  for (const f of data.events) {
    assert(
      Number.isInteger(f.column)
      && f.column >= 1
      && Number.isInteger(f.startOffset)
      && f.startOffset >= 0
      && Number.isInteger(f.endOffset)
      && f.endOffset > f.startOffset
      && (f.unboundRead === undefined || typeof f.unboundRead === 'boolean'),
    )
    assert(Number.isInteger(f.line) && f.line > 0 && Number.isInteger(f.end) && f.end >= f.line)
    assert(Number.isInteger(f.logCount) && f.logCount >= logged && f.logCount <= data.logs.length)
    logged = f.logCount
    assert(Array.isArray(f.nodes) && f.nodes.length <= 501 && Number.isInteger(f.edges))
    const nodes = f.nodes.map((i) => {
      const n = data.pool[i]
      assert(Number.isInteger(i) && n && !Array.isArray(n))
      return n
    })
    const visible = new Set(nodes.map(n => n.id))
    const edges = data.pool[f.edges]
    assert(
      visible.size === nodes.length
      && Array.isArray(edges)
      && edges.every(e => visible.has(e.source) && visible.has(e.target)),
    )
    assert(
      Array.isArray(f.bindings)
      && f.bindings.every(
        b => text(b.name) && text(b.value) && (b.refTo === undefined || visible.has(b.refTo)),
      ),
    )
    assert(nodes.every(n => n.props.every(p => p.refTo === undefined || visible.has(p.refTo))))
  }
  return data
}
