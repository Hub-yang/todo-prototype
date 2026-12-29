import assert from 'node:assert/strict'
import { p, go, run, click, txt, l, sleep, settle, init, test, finish } from './browser.mjs'
await init()
await go('/lab')
const small = 'const base={x:42};const obj=Object.create(base);const v=obj.x'
const large = 'let obj=Object.create(null);obj.x=42;for(let i=0;i<499;i++)obj=Object.create(obj);const v=obj.x'
await run(small)
const start = Date.now(),
  times = []
let actions = 0
async function sample(i) {
  await settle(180)
  const data = await p.evaluate(() => ({
    dom: document.querySelectorAll('*').length,
    cards: document.querySelectorAll('[data-node]').length,
    heap: performance.memory?.usedJSHeapSize ?? null,
  }))
  if (data.heap && (i === 0 || i === 60)) {
    await p.requestGC()
    await settle(240)
    data.afterGC = await p.evaluate(() => performance.memory.usedJSHeapSize)
  }
  const block = times.splice(0).sort((a, b) => a - b)
  console.log(
    JSON.stringify({
      i,
      ms: Date.now() - start,
      actions,
      workers: p.workers().length,
      p95: block[Math.ceil(block.length * 0.95) - 1],
      ...data,
    }),
  )
  assert.equal(p.workers().length, 1)
  assert.ok(data.cards > 0)
}
await test('sample0', () => sample(0))
for (let i = 1; i <= 60; i++) {
  await test('cycle' + i, async () => {
    if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape')
    if (!p.url().endsWith('#/lab')) await go('/lab')
    await run(i % 3 === 0 ? large : small)
    actions++
    assert.match(await txt('[data-result]'), /42/)
    await click('[data-prev]')
    await click('[data-next]')
    actions += 2
    await run('let bad=;', true)
    actions++
    assert.ok(await l('[aria-label=导出图片]').isDisabled())
    await p.fill('textarea', 'while(true){}')
    await click('[data-run]', 90)
    await click('[data-run]')
    actions += 2
    assert.match(await txt('.diagnostic'), /停止/)
    if (i % 2 === 0) {
      await click('nav button:has-text("八个案例")')
      await l('[data-query]').waitFor()
      await settle(140)
      const pending = p.workers().length
      for (let j = 0; j < 35 && p.workers().length; j++) await sleep(100)
      if (pending) console.log('退出观察', i, pending, p.workers().length)
      assert.equal(p.workers().length, 0)
      await click('nav button:has-text("自由实验")')
      await l('textarea').waitFor()
      actions += 2
    }
    const t = Date.now()
    await run(small)
    times.push(Date.now() - t)
    actions++
    assert.match(await txt('[data-result]'), /42/)
    if (i % 5 === 0) {
      await click('[aria-label=导出图片]')
      await l('a[download]').waitFor({ timeout: 12000 })
      await p.keyboard.press('Escape')
      await settle(250)
      actions += 2
    }
  })
  if (i % 5 === 0) console.log('cycle', i, actions)
  await sleep(Math.max(0, start + i * 30000 - Date.now()))
  if (i % 10 === 0) await test('sample' + i, () => sample(i))
}
await test('duration', () => {
  assert.ok(Date.now() - start >= 1800000)
  assert.ok(actions >= 300)
  return actions
})
await finish()
