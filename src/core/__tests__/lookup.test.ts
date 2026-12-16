import { expect, it } from 'vitest'
import { trace } from '../../runtime/trace'
import { createHistory } from '../history'
import { lookup } from '../lookup'
import { decodeTrace } from '../observation'
import { project } from '../project'

it('查询区分同名键、未创建、未记录、缺失与自有 undefined', async () => {
  const r = await trace(
    'const k=Symbol("x"), l=Symbol("x");const a={[k]:1,[l]:2,"Symbol(x)#1":3,x:undefined}',
  )
  if ('error' in r)
    throw new Error(r.message)
  const h = createHistory(decodeTrace(r.value))
  const find = (key: string, i = 1) => lookup(h.at(i), { start: 'a', key })
  expect(find('x', 0).status).toBe('absent')
  expect(find('x').row?.value).toBe('undefined')
  expect(find('z').nodePath.at(-1)).toBe('null')
  expect(find('z').status).toBe('missing')
  expect(find('Symbol(x)#1').row?.value).toBe('3')
  expect(find('@symbol:Symbol(x)#1').row?.value).toBe('1')
  expect(find('@symbol:Symbol(x)#2').row?.value).toBe('2')
  expect(find('x').recorded).toBe('未记录')
})

it('查询名称按键类型显示，空实例优先查共享属性', async () => {
  const { queryLabel, defaultQuery } = await import('../lookup')
  expect(queryLabel({ start: 'a', key: '@symbol:Symbol(x)#1' })).toBe('a[Symbol(x)#1]')
  expect(queryLabel({ start: 'a', key: 'Symbol(x)#1' })).toBe('a["Symbol(x)#1"]')
  expect(queryLabel({ start: 'a', key: 'x' })).toBe('a.x')
  const r = await trace('const obj=Object.create({x:1})')
  if ('error' in r)
    throw new Error(r.message)
  expect(defaultQuery(createHistory(decodeTrace(r.value)).at(0))).toEqual({ start: 'obj', key: 'x' })
})

it('查找区分空值、原始值、绑定缺失与链尾', async () => {
  const r = await trace('const dict=Object.create(null);let item=null;item=undefined;item=3')
  if ('error' in r)
    throw new Error(r.message)
  const h = createHistory(decodeTrace(r.value))
  expect([0, 1, 2, 3].map(i => lookup(h.at(i), { start: 'item', key: 'x' }).status))
    .toEqual(['absent', 'null', 'undefined', 'primitive'])
  expect(lookup(h.at(0), { start: 'null', objectId: 'null', key: 'x' }).status).toBe('null')
  expect(lookup(h.at(0), { start: 'dict', key: 'x' }).nodePath.at(-1)).toBe('null')
})

it('空字符串、保留字面量和未选择互不混淆', async () => {
  const { stringKey } = await import('../observation')
  const { queryLabel } = await import('../lookup')
  const r = await trace('const a={"":7,"@empty":9}')
  if ('error' in r)
    throw new Error(r.message)
  const f = createHistory(decodeTrace(r.value)).at(0)
  const query = { start: 'a', key: stringKey('') }
  expect(queryLabel(query)).toBe('a[""]')
  expect(lookup(f, query).row?.value).toBe('7')
  expect(lookup(f, { start: 'a', key: stringKey('@empty') }).row?.value).toBe('9')
  expect(lookup(f, { start: 'a', key: '' }).status).toBe('waiting')
})

it('窄屏自有 prototype 引用保留三种关系，查找仍然是零跳', async () => {
  const r = await trace('const F=Function')
  if ('error' in r)
    throw new Error(r.message)
  const frame = createHistory(decodeTrace(r.value)).at(0)
  const answer = lookup(frame, { start: 'F', key: 'prototype' })
  const { graph } = project(frame, answer, answer.nodePath[0], 2, 'path')
  expect(graph.nodes).toHaveLength(2)
  expect(graph.edges.map(e => e.kind).sort()).toEqual(['constructor', 'proto', 'prototype'])
  expect(answer.edgePath).toHaveLength(0)
})
