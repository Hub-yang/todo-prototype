import { expect, it } from 'vitest'
import { createDemo, modes } from '~/scenes/studio'
import { studioLayout, wire } from '../studioLayout'

for (const { id } of modes) {
  it.each([[320, 435], [390, 435], [498, 430], [734, 450], [1191, 470]])(`场景 ${id} 在 %i 宽度不相交或越界`, (w, h) => {
    const demo = createDemo(id, true)
    const layout = studioLayout(id, demo.graph, w, h, w < 450)
    const rects = [...layout.values()]
    expect(rects).toHaveLength(demo.graph.nodes.length)
    for (const a of rects) {
      expect(Math.min(a.x, a.y, w - a.x - a.width, h - a.y - a.height)).toBeGreaterThanOrEqual(0)
      for (const b of rects) {
        if (a === b)
          continue
        expect(a.x + a.width <= b.x || a.y + a.height <= b.y || b.x + b.width <= a.x || b.y + b.height <= a.y).toBe(true)
      }
    }
    for (const edge of demo.graph.edges) {
      const a = layout.get(edge.source)!
      const b = layout.get(edge.target)!
      const line = wire(a, b, edge.kind)
      expect(line.d).not.toContain('NaN')
      expect(line.end.x).toBeGreaterThanOrEqual(b.x - 4)
      expect(line.end.x).toBeLessThanOrEqual(b.x + b.width + 4)
      expect(line.end.y).toBeGreaterThanOrEqual(b.y - 4)
      expect(line.end.y).toBeLessThanOrEqual(b.y + b.height + 4)
    }
  })
}

it('课程全景以节点身份定位，新增 arr 不改变七对内置对象的位置', async () => {
  const { d2Builtins } = await import('~/scenes/d2-builtins')
  const { replay } = await import('~/core')
  const initial = studioLayout('map', d2Builtins.initial, 900, 471, false)
  const full = studioLayout('map', replay(d2Builtins, 3), 900, 471, false)
  expect(initial.get('Object.prototype')!.x).toBeGreaterThan(initial.get('Date.prototype')!.x)
  const center = (id: string) => initial.get(id)!.y + initial.get(id)!.height / 2
  expect(Math.abs(center('Date') - center('Date.prototype'))).toBeLessThan(1)
  expect(initial.get('Object.prototype')!.index).toBe(15)
  expect(full.get('Date')).toEqual(initial.get('Date'))
  expect(full.get('arr')!.y).toBeLessThan(full.get('Array')!.y)
})

it('横屏基础查找按原型链顺序从左向右', () => {
  const cards = [...studioLayout('basic', createDemo('basic', true).graph, 568, 132, true).values()]
  expect(cards.every(c => c.y + c.height / 2 === 66 || c.y + c.height / 2 === 66.5)).toBe(true)
  for (const [i, box] of cards.slice(1).entries())
    expect(box.x - cards[i].x - cards[i].width).toBeGreaterThan(16)
})
