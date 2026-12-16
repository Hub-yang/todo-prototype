import { expect, it } from 'vitest'
import { instrument } from '../instrument'

it('保留严格模式、注释和跨行表达式', () => {
  const input = '"use strict"\r\n// 中文\r\nconst a = {}\r\na.x =\r\n 1\nvar b=2;var b=3'
  const result = instrument(input)
  if ('error' in result)
    throw new Error(result.message)
  expect(result.code.startsWith('"use strict"\r\n// 中文')).toBe(true)
  expect(result.ranges.map(r => [r.line, r.end])).toEqual([
    [3, 3],
    [4, 5],
    [6, 6],
    [6, 6],
  ])
})
it.each([
  'const {x}=a',
  'let [x]=b',
  'with(a){}',
  'import("a")',
  'import x from "x"',
  'async function f(){}',
  'function* f(){}',
  'const P=Proxy',
  '(0,eval)("x")',
  'new Function("x")',
  'const F=globalThis["Function"]',
])('拒绝 %s', (source) => {
  expect(instrument(`\n${source}`)).toMatchObject({ line: 2, error: expect.any(String) })
})
it('定位语法错误', () =>
  expect(instrument('const 中文=1\r\nlet x=;')).toMatchObject({ error: 'syntax', line: 2, column: 7 }))

it('只建议可静态确定的顶层读取，跳过动态键、赋值和函数体', () => {
  expect(instrument('const v = obj.x')).toMatchObject({ suggestion: { start: 'obj', key: 'x' } })
  expect(instrument('obj[""]')).toMatchObject({ suggestion: { start: 'obj', key: '@empty' } })
  for (const text of ['let v=obj[key()]', 'child.x=2', 'function read(){return obj.x}', 'fn(obj.x)'])
    expect(instrument(text)).not.toHaveProperty('suggestion.start')
})
