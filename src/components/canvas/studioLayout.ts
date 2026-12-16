import type { EdgeKind, GraphState } from '~/core'
import type { Mode } from '~/scenes/studio'

import { BUILTINS } from '~/scenes/d2-builtins'

// d2 的数组在第二步才出现，不能把数据插入顺序当成全景行号。
const mapOrder = ['arr', ...BUILTINS.flatMap(b => [b.name, `${b.name}.prototype`]), 'Object.prototype', 'null']

export interface Card {
  mode: Mode
  width: number
  height: number
  index?: number
  hit?: string
  active?: boolean
  selected?: boolean
  order?: number
  mobile?: boolean
  right?: number
}

type Box = Card & { x: number, y: number }

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max))
}

/** 画布尺寸不含工具栏和图例，节点与边共用同一套实际卡片尺寸。 */
export function studioLayout(mode: Mode, graph: GraphState, w: number, h: number, mobile: boolean) {
  const result = new Map<string, Box>()
  const size = (x: number, y: number, width: number, height: number) => ({
    x: Math.round(x - width / 2),
    y: Math.round(y - height / 2),
    width: Math.round(width),
    height,
  })
  const protoWidth = clamp(w * 0.343, 190, 260)
  const baseWidth = clamp(w * 0.205, 135, 205)
  for (const [index, node] of graph.nodes.entries()) {
    const i = mode === 'map' ? mapOrder.indexOf(node.id) : index
    const end = node.kind === 'null'
    const base = node.id === 'Object.prototype'
    const props = node.props.filter(p => !p.refTo).length
    const height = end ? 32 : (mobile ? 79 : 105) + (props > 1 ? (mobile ? 28 : 36) : 0)
    let box
    if (mode === 'map') {
      const ctor = node.kind === 'function' || i === 0
      const row = Math.floor((i - 1) / 2)
      if (mobile) {
        const width = end ? 62 : base ? 149 : ctor ? clamp(w * 0.216, 70, 113) : clamp(w * 0.4, 127, 171)
        const y = base || end ? h - 33 : i === 0 ? 19 : 59 + row * (h - 159) / 6
        box = size(w * (end ? 0.155 : base ? 0.594 : ctor ? 0.158 : 0.586), y, width, base ? 55 : 34)
      }
      else {
        const width = end ? 68 : base ? baseWidth : ctor ? clamp(w * 0.146, 76, 136) : clamp(w * 0.254, 143, 212)
        const x = base || end ? w - baseWidth / 2 - 17 : w * (ctor ? 0.116 : 0.434)
        const y = i === 0 ? 21 : base ? h * 0.477 : end ? h * 0.838 : 63 + row * (h - 95) / 6
        box = size(x, y, width, base ? 88 : ctor || end ? 33 : 46)
      }
    }
    else if (mode === 'shared') {
      const width = end ? 74 : i < 2 ? clamp(w * 0.309, 129, 196) : clamp(w * 0.344, 185, 262)
      const x = [0.24 * w, 0.76 * w, w / 2, Math.max(w * 0.29, width / 2 + 16), 0.812 * w][i]
      box = size(x, i < 2 ? (mobile ? 60 : 69) : h * (i === 2 ? 0.502 : 0.835), width, height)
    }
    else if (mobile && w >= 568 && h < 260) {
      const widths = [104, 152, 152, 52]
      const gap = (w - 480) / 3
      const left = widths.slice(0, i).reduce((x, item) => x + item + gap, 10)
      box = size(left + widths[i] / 2, h / 2, widths[i], height)
    }
    else if (mobile) {
      const width = [137, 188, 188, 68][i]
      const x = w / 2 + (i % 2 ? 1 : -1) * Math.min(w * 0.16, (w - width) / 2 - 19)
      box = size(x, h * [0.144, 0.419, 0.704, 0.938][i], width, height)
    }
    else {
      const width = end ? 76 : i === 0 ? clamp(w * 0.29, 159, 219) : protoWidth
      const x = i % 2 ? w * 0.91 - protoWidth / 2 : w * 0.081 + width / 2
      box = size(x, i === 0 ? Math.max(80, h * 0.169) : h * (i === 1 ? 0.488 : 0.805), width, height)
    }
    result.set(node.id, { ...box, index: i, mode, mobile, right: w })
  }
  return result
}

export function wire(a: Box, b: Box, kind: EdgeKind) {
  const map = a.mode === 'map'
  const shared = a.mode === 'shared'
  const i = a.index ?? 0
  const cx = a.x + a.width / 2
  const cy = a.y + a.height / 2
  const tx = b.x + b.width / 2
  const ty = b.y + b.height / 2
  const sx = Math.sign(tx - cx) || 1
  const sy = Math.sign(ty - cy) || 1
  const bus = map && a.mobile && b.index === 15
  const angle = !map && !shared && !a.mobile && i < 2 && Math.abs(tx - cx) > a.width * 0.61 && Math.abs(ty - cy) > b.height * 0.75
  const vertical = map ? i === 15 && !a.mobile : shared ? i < 3 : !angle && Math.abs(ty - cy) > Math.abs(tx - cx) * (a.mobile ? 0.4 : 1.16)
  const lane = kind === 'prototype' ? -6 : kind === 'constructor' ? 6 : 0
  const spread = shared && b.index === 2 ? (i ? 1 : -1) * b.width * 0.255 : 0
  const x = cx + (vertical ? 0 : (bus ? 1 : sx) * (a.width / 2 + 1))
  const y = cy + (vertical ? sy * (a.height / 2 + (map ? 3 : 10)) : lane)
  const X = tx + (vertical || angle ? spread : (bus ? 1 : -sx) * (b.width / 2 + 3))
  let Y = ty + (vertical || angle ? -sy * (b.height / 2 + 3) : lane)
  if (b.index === 15 && !bus)
    Y += (i / 2 - 4) * 10
  if (map && !i)
    Y -= b.height * 0.39
  let d = `M${x},${y}`
  let label
  if (bus) {
    const turn = Math.max(x + 5, X + 5, a.right! - 10 - (i / 2 - 1) * 4)
    d += ` H${turn - 5} Q${turn} ${y} ${turn} ${y + 5
    } V${Y - 5} Q${turn} ${Y} ${turn - 5} ${Y} H${X}`
  }
  else if (angle) {
    const r = Math.min(Math.abs(X - x), Math.abs(Y - y), 39)
    d += ` H${X - sx * r} Q${X} ${y} ${X} ${y + sy * r} V${Y}`
    if (Math.abs(X - x) > 106)
      label = { x: (x + X) / 2, y: y - 22 }
  }
  else {
    const dx = vertical ? 0 : (X - x) * 0.54
    const dy = vertical ? (Y - y) * 0.54 : 0
    d += ` C${[x + dx, y + dy, X - dx, Y - dy, X, Y].join(' ')}`
    if (!map) {
      if (shared && b.index === 2) {
        if (!i)
          label = { x: tx, y: b.y - (a.mobile ? 39 : 29) }
      }
      else if (vertical && Math.abs(Y - y) >= 24) {
        label = { x: Math.min(a.right! - 54, Math.max(x, X) + 65), y: (y + Y) / 2 + 3 }
      }
      else if (!vertical && Math.abs(X - x) > 75) {
        label = Math.abs(X - x) < 110 ? { x: X - 9, y: y - 40 } : { x: (x + X) / 2, y: y - 22 }
      }
    }
  }
  return { d, label, start: { x, y }, end: { x: X, y: Y }, rotation: angle || vertical ? 90 * sy : bus || sx < 0 ? 180 : 0 }
}
