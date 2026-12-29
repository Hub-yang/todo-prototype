import assert from 'node:assert/strict'
import { p, go, l, txt, run, click, test, init, finish, sleep } from './browser.mjs'
await init()
let count = 0,
  closed = 0
p.on('worker', (w) => {
  count++
  w.on('close', () => closed++)
})
const small = 'const a={x:9};const v=a.x'
for (const mode of ['success', 'stop', 'editing', 'leaving', 'reload', 'replace', 'twice']) {
  await test(mode, async () => {
    await go('/lab')
    await run(small)
    if (mode !== 'success') {
      await p.fill('textarea', 'while(true){}')
      await click('[data-run]', 60)
      if (mode === 'stop') await click('[data-run]')
      if (mode === 'editing') await p.fill('textarea', small)
      if (mode === 'replace') {
        await click('.editbar button')
        await click('dialog button:has-text("替换并载入")')
      }
      if (mode === 'reload') {
        await run(small)
        assert.ok((await txt('[data-result]')).includes('9'))
      }
      if (mode === 'twice') {
        await p.locator('textarea').press('Control+Enter')
        await sleep(80)
        await click('[data-run]')
      }
    }
    const draft = await l('textarea').inputValue()
    const result = await txt('[data-result]')
    const t = Date.now()
    await click('nav button:has-text("八个案例")')
    await l('[data-query]').waitFor()
    const first = p.workers().length
    for (let i = 0; i < 35 && p.workers().length; i++) await sleep(100)
    console.log(mode, { first, count, closed, live: p.workers().length, time: Date.now() - t })
    assert.equal(p.workers().length, 0)
    await click('nav button:has-text("自由实验")')
    await l('textarea').waitFor()
    assert.equal(await l('textarea').inputValue(), draft)
    assert.equal(await txt('[data-result]'), result)
    const cancelled = ['stop', 'leaving', 'twice'].includes(mode)
    const stale = cancelled || mode === 'editing'
    assert.equal(await l('[aria-label=导出图片]').isDisabled(), stale)
    assert.equal(await p.locator('.diagnostic').count(), Number(cancelled))
    if (cancelled) assert.match(await txt('.diagnostic'), /已停止/)
    if (stale) assert.match(await txt('.notice'), /旧图/)
    await run(small)
    assert.match(await txt('[data-result]'), /9/)
  })
}
await finish()
