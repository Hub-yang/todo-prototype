import type { Frame, Trace } from './observation'
import type { GraphState, ProtoEdge, ProtoNode } from './types'
import { applyPatch } from './patch'

export interface FrameView extends Pick<
  Frame,
  'column' | 'startOffset' | 'endOffset' | 'line' | 'end' | 'bindings'
> {
  graph: GraphState
  logs: string[][]
}
export interface History {
  length: number
  at: (index: number) => FrameView
}

export function createHistory(trace: Trace, interval = 25): History {
  const { events, pool, logs } = trace
  const empty: GraphState = { nodes: [], edges: [] }
  const checkpoints = new Map<number, GraphState>()
  // 观察记录本身共享未改动的行。整节点替换保留描述符，避免拆分成按键更新时丢失别名或顺序。
  function advance(graph: GraphState, f: Frame) {
    const nodes = f.nodes.map(i => pool[i] as ProtoNode)
    const edges = pool[f.edges] as ProtoEdge[]
    if (
      nodes.length === graph.nodes.length
      && nodes.every((n, i) => n === graph.nodes[i])
      && edges === graph.edges
    ) {
      return graph
    }
    if (nodes.length === graph.nodes.length + 1 && graph.nodes.every((n, i) => n === nodes[i])) {
      return { ...applyPatch(graph, { op: 'addNode', node: nodes.at(-1)! }), edges }
    }
    return { nodes, edges }
  }
  const stride = Math.max(1, Math.floor(interval) || 1)
  for (let i = 0; i < events.length; i += stride) checkpoints.set(i, advance(empty, events[i]))
  function at(index: number): FrameView {
    const f = events[index]
    if (!f) {
      return {
        graph: empty,
        bindings: [],
        line: 0,
        column: 0,
        startOffset: 0,
        endOffset: 0,
        end: 0,
        logs: [],
      }
    }
    const base = index - (index % stride)
    let graph = checkpoints.get(base)!
    for (let i = base + 1; i <= index; i++) graph = advance(graph, events[i])
    return {
      graph,
      line: f.line,
      column: f.column,
      startOffset: f.startOffset,
      endOffset: f.endOffset,
      end: f.end,
      bindings: f.bindings,
      logs: logs.slice(0, f.logCount),
    }
  }
  return { length: events.length, at }
}
