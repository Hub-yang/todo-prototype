import type { FrameView } from '../history'
import { expect, it } from 'vitest'
import { lookup } from '../lookup'
import { project } from '../project'

it('第 31 个节点命中，跨段保留重叠对象和完整解', () => {
  const graph = {
    nodes: Array.from({ length: 500 }, (_, i) => ({
      id: `n${i}`,
      label: `n${i}`,
      kind: 'plain' as const,
      props: i === 30 ? [{ key: 'x', value: '1', kind: 'data' as const }] : [],
    })),
    edges: Array.from({ length: 499 }, (_, i) => ({
      id: `e${i}`,
      source: `n${i}`,
      target: `n${i + 1}`,
      kind: 'proto' as const,
    })),
  }
  const frame: FrameView = {
    graph,
    column: 1,
    startOffset: 0,
    endOffset: 1,
    line: 1,
    end: 1,
    bindings: [],
    logs: [],
  }
  const a = lookup(frame, { objectId: 'n0', start: 'root', key: 'x' })
  const first = project(frame, a, 'n0')
  expect(first.hidden).toBe(470)
  expect(first.next).toBe('n29')
  const last = project(frame, a, first.next!)
  expect(last.graph.nodes.some(n => n.id === 'n30')).toBe(true)
  expect(last.previous).toBe('n0')
  expect(project(frame, a, 'n499').graph.nodes.some(n => n.id === 'n499')).toBe(true)
  expect(a.edgePath).toHaveLength(30)
})
