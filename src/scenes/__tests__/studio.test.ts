import { describe, expect, it } from 'vitest'
import { resolveLookup } from '~/core'
import { createDemo, modes } from '../studio'

describe('工作台实例', () => {
  for (const mode of modes) {
    it.each([true, false])(`%s 屏蔽时的全部路径来自真实图 ${mode.id}`, (own) => {
      const { graph, examples } = createDemo(mode.id, own)
      expect(examples).toHaveLength(mode.id === 'map' ? 5 : 4)
      for (const e of examples) {
        if (!e.direct) {
          const path = resolveLookup(graph, e.start, e.key)
          expect(e.nodes).toEqual(path.nodePath)
          expect(e.edges).toEqual(path.edgePath)
          expect(e.hit).toEqual(path.hitNodeId)
          if (e.key === 'fly')
            expect(e.nodes.at(-1)).toBe('null')
        }
      }
    })
  }
  it('仅屏蔽 p1 的 say', () => {
    const { examples } = createDemo('shared', true)
    expect(examples[0].nodes).toEqual(['p1'])
    expect(examples[1].nodes).toEqual(['p2', 'Person.prototype'])
    expect(createDemo('shared', false).examples[0].hit).toBe('Person.prototype')
    expect(createDemo('basic', false).examples[2].nodes).toEqual(['p1', 'Person.prototype', 'Object.prototype'])
  })
  it('内置全景的两个属性引用相反', () => {
    const { examples, graph } = createDemo('map', false)
    expect(graph.nodes).toHaveLength(17)
    expect(examples[3].nodes).toEqual(['Array', 'Array.prototype'])
    expect(examples[4].nodes).toEqual(['Array.prototype', 'Array'])
    expect(examples.slice(3).map(e => graph.edges.find(l => l.id === e.edges[0])?.kind)).toEqual(['prototype', 'constructor'])
  })
})
