import { expect, it } from 'vitest'
import { trace } from '../../runtime/trace'
import { createHistory } from '../history'
import { lookup } from '../lookup'
import { decodeTrace } from '../observation'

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
