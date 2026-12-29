import assert from 'node:assert/strict'
import { p, l, txt, click, test, init, settle, go, finish } from './browser.mjs'
await init()
await go('/lab')
const draft = 'const stay={v:6}'
await p.fill('textarea', draft)
await click('nav button:has-text("八个案例")', 400)
await click('[data-do=choose]')
await click('[data-example="01"]', 400)
await test('keyboard-steps', async () => {
  const start = Date.now(),
    n = await p.evaluate(() => history.length)
  for (let i = 0; i < 121; i++) await p.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowLeft')
  const ms = Date.now() - start
  await settle(480)
  console.log('keys', ms, p.url(), await txt('[data-progress]'))
  assert.match(await txt('[data-progress]'), /^6\s*\//)
  assert.ok(p.url().includes('step=7'))
  assert.equal(await p.evaluate(() => history.length), n)
  return ms
})
await test('pointer-burst', async () => {
  const start = Date.now()
  for (let i = 0; i < 51; i++) {
    await l('[data-do=choose]').click()
    const id = i % 2 ? '01' : '04'
    await l('[data-example="' + id + '"]').click()
    await l('[data-do=choose]:has-text("' + id + '")').waitFor()
  }
  const ms = Date.now() - start
  await settle(480)
  assert.ok(p.url().includes('examples/04'))
  await click('nav button:has-text("自由实验")', 540)
  assert.equal(await l('textarea').inputValue(), draft)
  await p.goBack()
  await settle(640)
  assert.match(await txt('[data-do=choose]'), /04/)
  return ms
})
await finish()
