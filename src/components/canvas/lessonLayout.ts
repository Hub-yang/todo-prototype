import type { EdgeKind, GraphState, Point } from '~/core'
import { layout } from '~/core'

type Box = Point & { width: number, height: number }

export function metrics(compact: boolean, tight = false) {
  return compact
    ? { width: 162, height: tight ? 52 : 86, pitch: 198, row: tight ? 82 : 116, gap: 15 }
    : { width: 246, height: 120, pitch: 300, row: 166, gap: 23 }
}

// 复用 core 的原型深度。先把函数和原型配对，再将每层的空列收紧。
export function lessonLayout(graph: GraphState, compact: boolean, tight = false) {
  const { pitch, row } = metrics(compact, tight)
  const depth = layout(graph)
  const pairs = new Map(
    graph.edges.filter(e => e.kind === 'prototype').map(e => [e.target, e.source]),
  )
  const paired = new Set(pairs.values())
  const layers = new Map<number, string[][]>()
  for (const { id } of graph.nodes) {
    if (paired.has(id))
      continue
    const y = depth.get(id)!.y
    const layer = layers.get(y) ?? []
    const fn = pairs.get(id)
    if (fn)
      layer.push([fn, id])
    else layer.unshift([id])
    layers.set(y, layer)
  }

  const result = new Map<string, Point>()
  let y = 0
  for (const [, groups] of [...layers].sort(([a], [b]) => a - b)) {
    let col = pairs.size && groups.length === 1 && groups[0].length === 1 ? 1 : 0
    for (const group of groups) {
      if (compact && col + group.length > 2) {
        y += row
        col = 0
      }
      for (const id of group) result.set(id, { x: col++ * pitch, y })
    }
    y += row
  }
  return result
}

// 观察到的函数可以把 prototype 指向自身或另一函数，这类关系不能按构造器配对占位。
export function observedLayout(graph: GraphState, compact: boolean, horizontal: boolean) {
  const { pitch } = metrics(compact)
  if (horizontal && graph.nodes.length === 2) {
    const first = graph.edges.find(e => e.kind === 'proto')?.source ?? graph.nodes[0].id
    return new Map(graph.nodes.map(n => [n.id, { x: n.id === first ? 0 : pitch, y: 0 }]))
  }
  const functions = new Set(graph.nodes.filter(n => n.kind === 'function').map(n => n.id))
  const edges = graph.edges.filter(e => e.kind !== 'prototype' || !functions.has(e.target))
  const result = lessonLayout({ nodes: graph.nodes, edges }, compact)
  const columns = new Map<number, Map<number, string>>()
  for (const [id, p] of result) {
    const row = columns.get(p.y) ?? new Map<number, string>()
    row.set(p.x, id)
    columns.set(p.y, row)
  }
  // 同层的实例分别与其原型对齐。先验证目标列均可用，再整体移动，避免两条路径交叉。
  for (const row of columns.values()) {
    const next = new Map<string, number>()
    for (const id of row.values()) {
      const parent = edges.find(e => e.source === id && e.kind === 'proto')
      const target = parent && result.get(parent.target)
      if (target && !functions.has(id) && !edges.some(e => e.kind === 'prototype' && e.target === id))
        next.set(id, target.x)
    }
    if (next.size === row.size && new Set(next.values()).size === row.size) {
      for (const [id, x] of next) result.get(id)!.x = x
    }
  }
  return result
}

function rounded(points: Point[]) {
  const first = points[0]
  let d = `M${first.x},${first.y}`
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    const a = points[i - 1]
    const b = points[i + 1]
    const r = Math.min(9, Math.hypot(a.x - p.x, a.y - p.y) / 2, Math.hypot(b.x - p.x, b.y - p.y) / 2)
    const toward = (q: Point) => `${p.x + Math.sign(q.x - p.x) * r},${p.y + Math.sign(q.y - p.y) * r}`
    d += ` L${toward(a)} Q${p.x},${p.y} ${toward(b)}`
  }
  const last = points[points.length - 1]
  return `${d} L${last.x},${last.y}`
}

/** 端口以实际卡片边界为准。跨行时走预留通道，双向引用错开出入点。 */
export function lessonWire(a: Box, b: Box, kind: EdgeKind, compact: boolean, tight = false, shared = false) {
  const { row, pitch, gap } = metrics(compact, tight)
  const right = a.x < b.x
  const down = a.y < b.y
  const gapY = down ? b.y - a.y - a.height : a.y - b.y - b.height
  const gapX = right ? b.x - a.x - a.width : a.x - b.x - b.width
  // 两张卡片仍有纵向重叠时，上下端口会折回卡片内部。
  // 同对端点可同时有内部原型、prototype 和反向 constructor 三条关系。
  const offset = shared ? { proto: 0, prototype: -16, constructor: 16 }[kind] : 0
  const horizontal = gapX > 5 && gapY < 20
  let points: Point[]
  let label: Point | undefined
  if (horizontal) {
    const lane = shared ? offset : kind === 'prototype' ? -8 : 8
    const offsetY = Math.min(a.height, b.height) / 2 + lane
    const start = { x: right ? a.x + a.width + 2 : a.x - 2, y: a.y + offsetY }
    const end = { x: right ? b.x - 3 : b.x + b.width + 3, y: b.y + offsetY }
    const top = Math.min(a.y, b.y)
    label = { x: (start.x + end.x) / 2, y: top - (kind === 'prototype' ? gap : 16) }
    const detour = top - gap
    const dir = right ? 1 : -1
    if (Math.abs(a.x - b.x) > pitch * 1.5) {
      const x1 = start.x + dir * 12
      const x2 = end.x - dir * 12
      points = [
        start,
        { x: x1, y: start.y },
        { x: x1, y: detour },
        { x: x2, y: detour },
        { x: x2, y: end.y },
        end,
      ]
    }
    else if (start.y !== end.y) {
      // 上方的边在下折时多走一段，避免双向引用在折角处交叉。
      const bend = 0.5 - (Math.sign(end.y - start.y) * lane) / 64
      const x = start.x + (end.x - start.x) * bend
      points = [start, { x, y: start.y }, { x, y: end.y }, end]
    }
    else {
      points = [start, end]
    }
  }
  else {
    const start = { x: a.x + a.width / 2 + offset, y: down ? a.y + a.height + 5 : a.y - 2 }
    const skip = Math.abs(a.y - b.y) > row * 1.5
    const side = Math.sign(a.x - b.x) || (skip ? 1 : 0)
    const end = { x: b.x + b.width * (0.5 + side * 0.24) + offset, y: down ? b.y - 3 : b.y + b.height + 7 }
    // 相邻两行都要绕过中间层时，错开外侧纵向通道和横向回折点。
    const stagger = tight && skip ? (Math.round(a.y / row) % 2 ? -6 : 6) : 0
    const mid = down ? Math.max(start.y + 1, end.y - gap + 3) : (start.y + end.y) / 2
    const from = skip ? (down ? a.y + row - gap : a.y - gap + stagger / 2) : mid
    const to = skip ? (down ? b.y - gap : b.y + row - gap + stagger / 2) : mid
    const inset = (pitch - a.width) / 2 + stagger
    const via = a.x + (a.x <= b.x ? a.width + inset : -inset)
    points
      = !skip && start.x === end.x
        ? [start, end]
        : [
            start,
            { x: start.x, y: from },
            ...(skip
              ? [
                  { x: via, y: from },
                  { x: via, y: to },
                ]
              : []),
            { x: end.x, y: to },
            end,
          ]
    label = { x: start.x + (down ? -66 : 66), y: from }
  }
  const segments = points.slice(1).map((p, i) => [points[i], p])
  const rotation = horizontal ? (right ? 0 : 180) : down ? 90 : -90
  return {
    d: rounded(points),
    start: points[0],
    end: points[points.length - 1],
    rotation,
    label,
    segments,
  }
}
