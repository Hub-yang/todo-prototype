import { expect, it } from 'vitest'
import { graphBounds, replay } from '~/core'
import { getScene, scenes } from '~/scenes'
import { lessonLayout, lessonWire } from '../lessonLayout'

it('c3 的 Cat 和 Dog 分别与自己的原型相邻，窄屏只排两列', () => {
  const graph = getScene('c3')!.initial
  for (const compact of [true, false]) {
    const positions = lessonLayout(graph, compact)
    for (const name of ['Cat', 'Animal', 'Dog']) {
      const a = positions.get(name)!
      const b = positions.get(`${name}.prototype`)!
      expect(b.y).toBe(a.y)
      expect(b.x - a.x).toBe(compact ? 198 : 300)
    }
    if (compact)
      expect(graphBounds(positions, { width: 162, height: 90 }).width).toBeLessThanOrEqual(360)
  }
})

it('构造函数反向引用从左向右侧端口回指，和 prototype 连线错开', () => {
  const fn = { x: 0, y: 0, width: 246, height: 60 }
  const proto = { ...fn, x: 300, height: 100 }
  const back = lessonWire(proto, fn, 'constructor', false)
  const forward = lessonWire(fn, proto, 'prototype', false)
  expect(back.start.x).toBeLessThan(proto.x)
  expect(back.end.x).toBeGreaterThan(fn.width)
  expect(back.rotation).toBe(180)
  expect(back.end.y).toBeGreaterThan(forward.start.y)
})

it('所有课时的节点坐标唯一，跨层路径不穿入卡片内部', () => {
  for (const s of scenes.filter(s => s.id !== 'd2')) {
    for (let i = 0; i <= s.steps.length; i++) {
      const graph = replay(s, i)
      for (const compact of [true, false]) {
        const tight = compact && graph.nodes.every(n => n.props.length <= 1)
        const positions = lessonLayout(s.id === 'd1' ? replay(s, s.steps.length) : graph, compact, tight)
        const boxes = new Map(graph.nodes.map(n => [n.id, {
          ...positions.get(n.id)!,
          width: compact ? 162 : 246,
          height: compact ? 31 + 18 * n.props.length : 41 + 20 * n.props.length,
        }]))
        expect(new Set([...positions.values()].map(p => JSON.stringify(p))).size).toBe(graph.nodes.length)
        for (const edge of graph.edges) {
          const line = lessonWire(boxes.get(edge.source)!, boxes.get(edge.target)!, edge.kind, compact, tight)
          expect(line.d).not.toContain('NaN')
          for (const [a, b] of line.segments) {
            for (const [id, rect] of boxes) {
              const crosses = Math.max(a.x, b.x) > rect.x && Math.min(a.x, b.x) < rect.x + rect.width
                && Math.max(a.y, b.y) > rect.y && Math.min(a.y, b.y) < rect.y + rect.height
              expect(crosses, [s.id, i, edge.id, id, compact].join(' ')).toBe(false)
            }
          }
        }
      }
    }
  }
})

it('c3 窄屏跨层的两条线使用不同通道，避免误读继承关系', () => {
  const graph = getScene('c3')!.initial
  const positions = lessonLayout(graph, true, true)
  const box = (id: string) => ({ ...positions.get(id)!, width: 162, height: 50 })
  const lane = (a: string, b: string) => lessonWire(box(a), box(b), 'proto', true, true).segments[2][0].x
  expect(lane('d', 'Dog.prototype')).not.toBe(lane('Cat.prototype', 'Animal.prototype'))
})

it('课程 D1 第二步的向下引用标签与 Function.prototype 横边标签留出间隙', () => {
  const obj = { x: 0, y: 0, width: 246, height: 100 }
  const fn = { ...obj, y: 166, height: 60 }
  const proto = { ...fn, x: 300, height: 80 }
  const a = lessonWire(obj, proto, 'proto', false).label
  const b = lessonWire(fn, proto, 'prototype', false).label
  expect(Math.abs(a.x - b.x)).toBeGreaterThan(100)
})

it('轻微拖动卡片后转角依然正交', () => {
  const a = { x: 30, y: 179, width: 246, height: 80 }
  const b = { ...a, x: 300, y: 0 }
  const { segments } = lessonWire(a, b, 'proto', false)
  expect(segments.every(([a, b]) => a.x === b.x || a.y === b.y)).toBe(true)
  expect(segments).toHaveLength(3)
})

it('课程 A2 的原型下移 50 后两端仍从侧边连出，双向箭头都与末段一致', () => {
  const fn = { x: 0, y: 166, width: 246, height: 60 }
  const proto = { x: 300, y: 216, width: 246, height: 100 }
  const forward = lessonWire(fn, proto, 'prototype', false)
  const back = lessonWire(proto, fn, 'constructor', false)
  expect(forward.segments[1][0].x).toBeGreaterThan(back.segments[1][0].x)
  for (const line of [forward, back]) {
    const [a, b] = line.segments.at(-1)!
    expect(a.y).toBe(b.y)
    expect(line.rotation).toBe(b.x > a.x ? 0 : 180)
    for (const segment of line.segments) {
      for (const p of segment) {
        expect(p.x).toBeGreaterThan(fn.width)
        expect(p.x).toBeLessThan(proto.x)
      }
    }
  }
})

it('同行 prototype 标签位于两排卡片之间，给上排留出半个标签高度', () => {
  const fn = { x: 0, y: 166, width: 246, height: 120 }
  const edge = lessonWire(fn, { ...fn, x: 300 }, 'prototype', false)
  expect(edge.label!.y - 12).toBeGreaterThanOrEqual(120)
  expect(edge.label!.y + 12).toBeLessThan(166)
})

it('同一对端点的三种关系独立出入，横竖布局都能区分', () => {
  const a = { x: 0, y: 166, width: 246, height: 100 }
  for (const b of [{ ...a, y: 0 }, { ...a, x: 300 }]) {
    const targets = [
      lessonWire(a, b, 'proto', false, false, true).start,
      lessonWire(a, b, 'prototype', false, false, true).start,
      lessonWire(b, a, 'constructor', false, false, true).end,
    ]
    expect(new Set(targets.map(p => a.x === b.x ? p.x : p.y)).size).toBe(3)
  }
})
