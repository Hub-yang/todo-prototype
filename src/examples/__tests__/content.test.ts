import { expect, it } from 'vitest'
import { createHistory } from '../../core/history'
import { lookup } from '../../core/lookup'
import { decodeTrace } from '../../core/observation'
import { resolveLookup } from '../../core/traverse'
import { definitions } from '../catalog'
import raw from '../generated.json'

const cases: Record<string, string> = raw
function fixture(key: string) {
  const h = createHistory(decodeTrace(cases[key]))
  const frame = (line = h.length) => h.at(line - 1)
  const val = (name: string, line?: number) => frame(line).bindings.find(b => b.name === name)?.value
  const query = (start: string, key: string, line?: number) => lookup(frame(line), { start, key })
  const target = (start: string, line?: number) =>
    frame(line).graph.edges.find(
      e => e.kind === 'proto' && e.source === frame(line).bindings.find(b => b.name === start)?.refTo,
    )?.target
  return { frame, val, query, target }
}
it('01 自有、继承与链尾', () => {
  const { query, target } = fixture('01-base')
  expect(query('obj', 'y').edgePath).toHaveLength(0)
  expect(query('obj', 'x').edgePath).toHaveLength(1)
  expect(query('obj', 'missing').nodePath.at(-1)).toBe('null')
  expect(target('dict')).toBe('null')
})
it('02 箭头构造失败', () => {
  expect(fixture('02-base').query('arrow', 'prototype').found).toBe(false)
  expect(fixture('02-error').val('reason')).toBe('"TypeError"')
})
it('03 访问器回放无副作用', () => {
  const { query, val } = fixture('03-base')
  expect([4, 6, 8, 4].map(i => val('reads', i))).toEqual(['1', '1', '2', '1'])
  expect(query('obj', 'x', 6).row?.value).toBe('undefined')
  expect(query('obj', 'x').row?.kind).toBe('accessor')
})
it('04 两代原型', () => {
  const { target, query, val } = fixture('04-base')
  expect(target('before', 3)).toBe(target('before'))
  expect(target('before')).not.toBe(target('after'))
  expect(query('after', 'constructor').edgePath).toHaveLength(2)
  expect([val('oldMatch'), val('newMatch')]).toEqual(['false', 'true'])
})
it('05 继承与遮蔽', () => {
  const { target, query } = fixture('05-base')
  expect(fixture('05-call').query('kid', 'greet').found).toBe(false)
  expect(target('kid', 5)).toBe(target('kid', 6))
  expect(query('kid', 'greet', 7).edgePath).toHaveLength(0)
  expect(query('kid', 'greet').edgePath).toHaveLength(2)
})
it('06 双链命中不同对象', () => {
  const { query, val } = fixture('06-base')
  expect(query('B', 'kind').hitNodeId).not.toBe(query('obj', 'read').hitNodeId)
  expect(val('value')).toBe('8')
})
it('07 内置方向', () => {
  const { target, query, frame } = fixture('07-base')
  expect(target('F')).toBe(query('F', 'prototype').row?.refTo)
  expect(query('items', 'map').hitNodeId).toBe(target('items'))
  expect(frame().graph.edges.some(e => e.kind === 'constructor' && e.source === target('F'))).toBe(true)
  expect(query('O', 'xxx').nodePath.at(-1)).toBe('null')
})
it('08 自有与存在、定制判定', () => {
  const { val } = fixture('08-base')
  expect(['own', 'exists', 'ordinary', 'custom'].map(k => val(k))).toEqual([
    'false',
    'true',
    'true',
    'false',
  ])
})
it('逐帧查询往返后跟求解一致', () => {
  expect(definitions).toHaveLength(8)
  for (const item of definitions) {
    for (const v of item.variants) {
      const { frame } = fixture(`${item.id}-${v.id}`)
      for (const s of [...v.steps, ...v.steps.toReversed()]) {
        const f = frame(s.index + 1)
        for (const q of v.queries) {
          const id = f.bindings.find(b => b.name === q.start)?.refTo
          const a = lookup(f, q)
          expect(a.edgePath).toEqual(resolveLookup(f.graph, id ?? '', q.key).edgePath)
        }
      }
    }
  }
})

it('新增关键帧保留旧链接对应的教学语句，查询和结果绑定存在', () => {
  const legacy = [
    [1, 2, 3, 4, 7],
    [1, 3, 7],
    [1, 3],
    [3, 4, 6, 7, 8],
    [2, 3, 4, 5, 9],
    [3, 5, 6, 7, 9],
    [3, 5],
    [2, 4, 5, 6],
    [1, 3, 4, 6],
    [3, 5, 7, 9],
  ]
  for (const item of definitions) {
    for (const v of item.variants) {
      const ids = v.steps.map((s, i) => s.linkStep ?? i + 1)
      const { frame } = fixture(`${item.id}-${v.id}`)
      expect(new Set(ids).size).toBe(ids.length)
      legacy.shift()!.forEach((line, i) => expect(v.steps[ids.indexOf(i + 1)].line).toBe(line))
      for (const step of v.steps) {
        const f = frame(step.index + 1)
        const query = v.queries.find(q => q.id === step.query)
        expect(query, item.id + step.name).toBeDefined()
        expect(lookup(f, query!).status, item.id + step.name).not.toBe('absent')
        for (const name of step.results ?? [])
          expect(f.bindings.some(b => b.name === name), name).toBe(true)
      }
    }
  }
  expect(legacy).toHaveLength(0)
})

it('读取、遮蔽与删除各自落到发生的语句', () => {
  const steps = (id: string) => definitions.find(c => c.id === id)!.variants[0].steps
  expect(steps('01').slice(-3).map(s => s.query)).toEqual(['x', 'y', 'missing'])
  expect(steps('03')[2].results).toContain('second')
  expect(steps('04')[3].query).toBe('after')
  expect(steps('05').map(s => s.line)).toContain(8)
  expect(steps('07')[2].query).toBe('fp')
  expect(steps('08')[1].results).toEqual(['own', 'exists'])
  expect(steps('08')[2].results).toEqual(['ordinary', 'bare'])
  expect(fixture('08-base').val('bare')).toBe('false')
})
