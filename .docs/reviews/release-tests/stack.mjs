import assert from 'node:assert/strict'
import { init, run, test, go, finish, txt } from './browser.mjs'
await init()
await go('/lab')
const code = 'function f(){return 1+f()} f()'
for (let i = 0; i < 15; i++) {
  await test('stack-' + i, async () => {
    if (i % 3 === 0) {
      await go('/examples/04')
      await go('/lab')
    }
    if (i % 3 === 1) await run('new ArrayBuffer(40*1024*1024)', true)
    if (i % 3 !== 0) await run('const a={x:42};const v=a.x')
    const message = await run(code, true)
    console.log(i, message)
    assert.match(message, /stack overflow/)
    await run('const a={x:9};const v=a.x')
    assert.match(await txt('[data-result]'), /9/)
  })
}
await finish()
