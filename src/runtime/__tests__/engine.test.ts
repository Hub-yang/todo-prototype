// @vitest-environment node
import { expect, it } from 'vitest'
import { runGuest } from '../engine'

it('新运行不继承原型污染或宿主 API', async () => {
  await runGuest('Object.prototype.x=1')
  expect(
    await runGuest('[typeof ({}).x,typeof fetch,typeof document,typeof postMessage].join()'),
  ).toMatchObject({ value: 'undefined,undefined,undefined,undefined' })
})
it('限制内存、递归、抛出对象和执行时间，错误后恢复', async () => {
  for (const code of [
    'new ArrayBuffer(41943040)',
    'function f(){return 1+f()} f()',
    'throw {get message(){while(true){}}}',
  ])
    expect(await runGuest(code)).toHaveProperty('error')
  expect(await runGuest('while(true){}')).toMatchObject({ error: 'timeout' })
  for (let i = 0; i < 100; i++) expect(await runGuest('6*7')).toMatchObject({ value: '42' })
}, 10000)
