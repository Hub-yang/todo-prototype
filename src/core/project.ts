import type { FrameView } from './history'
import type { Answer } from './lookup'
import type { GraphState } from './types'

export interface Projection {
  graph: GraphState
  hidden: number
  previous?: string
  next?: string
}

// 先保留完整求解路径的一段，段间共用一个端点。剩余位置按相邻关系扩展。
export function project(
  frame: FrameView,
  answer: Answer,
  focusId: string,
  limit = 30,
  mode: 'all' | 'context' | 'path' = 'all',
): Projection {
  const { nodes, edges } = frame.graph
  const path = answer.nodePath
  const capacity = Math.max(2, limit)
  const stride = capacity - 1
  const cursor = path.indexOf(focusId)
  const start = Math.max(0, Math.floor(Math.min(cursor, path.length - 2) / stride) * stride)
  const visible = new Set(path.slice(start, start + capacity))
  const index = new Map(nodes.map(n => [n.id, n]))
  function add(id: string) {
    if (visible.size < capacity && index.has(id))
      visible.add(id)
  }
  if (focusId && !visible.has(focusId) && visible.size === capacity) {
    visible.clear()
  }
  add(focusId)
  // 自有 prototype 的引用是讲解对象，但不算一次沿原型链的查找。
  if (mode === 'path' && path.length === 1 && answer.row?.key === 'prototype' && answer.row.refTo)
    add(answer.row.refTo)
  if (mode === 'context') {
    for (const b of frame.bindings) {
      if (b.refTo)
        add(b.refTo)
    }
  }
  if (!visible.size && nodes.length)
    add(nodes[0].id)
  if (mode !== 'path') {
    for (const id of visible) {
      if (visible.size === capacity)
        break
      for (const e of edges) {
        if (e.source !== id)
          continue
        const target = index.get(e.target)
        if (
          mode === 'all'
          || (target
            && target.kind !== 'null'
            && (!target.meta?.builtin
              || target.label === 'Object.prototype'
              || (index.get(id)?.meta?.builtin && frame.bindings.some(b => b.refTo === id))))
        ) {
          add(e.target)
        }
      }
    }
    if (mode === 'all') {
      for (const n of nodes) add(n.id)
    }
  }
  const graph = {
    nodes: nodes.filter(n => visible.has(n.id)),
    edges: edges.filter(e => visible.has(e.source) && visible.has(e.target)),
  }
  return {
    graph,
    hidden: nodes.length - graph.nodes.length,
    previous: start ? path[start - stride] : undefined,
    next: path.length > start + capacity ? path[start + stride] : undefined,
  }
}
