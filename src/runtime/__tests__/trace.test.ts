// @vitest-environment node
import { expect, it } from 'vitest'
import { decodeTrace } from '../../core/observation'
import { runGuest } from '../engine'
import { trace } from '../trace'
import { examples, expected, probes } from './vectors'

async function record(code: string) {
  const r = await trace(code)
  if ('error' in r)
    throw new Error(JSON.stringify(r))
  return decodeTrace(r.value)
}
for (const [i, [name, source]] of [...probes, ...examples].entries()) {
  it(name, async () => {
    const plain = await runGuest(`${source};result`)
    if (name === 'throw') {
      expect(plain).toHaveProperty('error', 'runtime')
      expect(await trace(source)).toMatchObject({ error: 'runtime' })
      return
    }
    expect(plain).toEqual({ value: expected[i] })
    const last = (await record(source)).events.at(-1)!
    expect(last.bindings.find(b => b.name === 'result')?.value).toBe(JSON.stringify(expected[i]))
  })
}
it('别名与日志安全，不补读属性', async () => {
  const data = await record(
    'let n=0;const a={get x(){return ++n},toJSON(){n++}},b=a;a.self=b;console.log(a,2n);const v=a.x',
  )
  const vars = data.events.at(-1)!.bindings
  expect(vars[1].refTo).toBe(vars[2].refTo)
  expect(vars[0].value).toBe('1')
  expect(data.logs).toEqual([['{…}', '2n']])
  expect(() =>
    decodeTrace(JSON.stringify({ ...data, events: [{ ...data.events[0], nodes: [987] }] })),
  ).toThrow()
})
it('限额和错误恢复', async () => {
  const t = await record(`let a={};${'a.x=1;'.repeat(4999)}`)
  expect(t.events).toHaveLength(5000)
  for (const src of [
    '0;'.repeat(5001),
    'const a=Array.from({length:501},()=>({}))',
    'for(let i=0;i<201;i++)console.log(i)',
  ]) {
    expect(await trace(src)).toHaveProperty('error', 'capacity')
  }
  expect(await trace(`const a={y:1,z:2,x:0};${'a.x++;'.repeat(4890)}`)).toHaveProperty(
    'error',
    'capacity',
  )
  expect(await trace('let x=y;let y=1')).toHaveProperty('error', 'runtime')
  expect(await trace('const F=Function;F("return 1")()')).toHaveProperty('error')
  expect(await trace('const a=1;throw new Error("fail")')).toMatchObject({ error: 'runtime', line: 1 })
}, 10000)

it('同一行的多个语句可区分，作用域外的 var 变量可见', async () => {
  const data = await record('let a=1; a++; if (a) { var o={a} }')
  expect(data.events.map(f => f.column)).toEqual([1, 10, 15])
  expect(data.events.at(-1)?.bindings.find(b => b.name === 'o')?.refTo).toBeTruthy()
})
it('symbol 属性显示名不同于同名字符串', async () => {
  const { displayKey } = await import('../../core/observation')
  expect(displayKey('@symbol:Symbol(x)#1')).not.toBe(displayKey('Symbol(x)#1'))
})
it('首个绑定仅含 name 或 length 也能直接查询', async () => {
  const { defaultQuery } = await import('../../core/lookup')
  const { createHistory } = await import('../../core/history')
  const h = createHistory(await record('const p={name:"A"}'))
  expect(defaultQuery(h.at(0)).key).toBe('name')
})

it('观察器不触发被重新定义的内建访问器', async () => {
  const code
    = 'let n=0; const orig=Array.prototype.push; Object.defineProperty(Array.prototype,"push",{get(){n++;return orig}});const answer=n'
  const result = await trace(code)
  if ('error' in result)
    expect(result.error).toBe('unsupported')
  else expect(decodeTrace(result.value).events.at(-1)?.bindings.at(-1)?.value).toBe('0')
})

it('分支 var 进入顶层，嵌套函数和块级 let 保持局部', async () => {
  const data = await record(
    'if(true){var obj={x:1};let local={};function f(){var ignored={}}}const value=obj.x',
  )
  expect(data.events[0].bindings.map(b => b.name)).toEqual(['obj'])
})

it('验证 Function 的长度、原型描述符和构造器身份与原生一致', async () => {
  const data = await record(`const F = Function
    const orig = F.prototype
    F.prototype = {}
    const result = [F.length, Object.getOwnPropertyDescriptor(F, 'prototype').writable,
      F.prototype === orig, Object.getPrototypeOf(F) === orig, orig.constructor === F].join(',')`)
  expect(data.events.at(-1)?.bindings.at(-1)?.value).toBe('"1,false,true,true,true"')
  expect(await trace('"use strict";const F=Function;F.prototype={}')).toMatchObject({ error: 'runtime' })
  expect(await trace('const F=Function;F("return 42")')).toHaveProperty('error')
})

it('传递查询建议不重复调用 getter，拒绝非法记录', async () => {
  const data = await record('let n=0;const p={get x(){return ++n}};const obj=Object.create(p);const v=obj.x')
  expect(data.suggestion).toEqual({ start: 'obj', key: 'x' })
  expect(data.events.at(-1)?.bindings[0].value).toBe('1')
  expect(() => decodeTrace(JSON.stringify({ ...data, suggestion: { start: 'obj', key: 1 } }))).toThrow()
})
it('截断字符串有长度提示，缺少 getter 的属性也有读值说明', async () => {
  const t = await record('const a={set x(v){},s:"x".repeat(94)};Object.defineProperty(a,"y",{get:undefined})')
  const node = t.pool[t.events.at(-1)!.nodes[0]]
  if (Array.isArray(node))
    throw new TypeError('预期节点记录，实际为边列表')
  expect(node.props.find(p => p.key === 's')?.value).toContain('94')
  expect(node.props.find(p => p.key === 'y')?.value).toContain('无 getter')
})
