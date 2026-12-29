import assert from 'node:assert/strict'
import { init, p, go, test, finish, settle, click, txt } from './browser.mjs'
await init()
await go('/lab')
await click('nav button:has-text("八个案例")', 350)
await test('back-during-step-burst', async () => {
  const detail = await p.evaluate(async () => {
    const btn = (s) => document.querySelector(s)
    const tick = () => new Promise((r) => setTimeout(r, 0))
    for (let i = 0; i < 60; i++) {
      btn(i % 2 ? '[data-next]' : '[data-prev]').click()
      await tick()
    }
    const old = location.hash
    const step = () => +btn('[data-progress]').innerText.split('/')[0]
    const ids = [1, 2, 3, 4, 6, 7, 5]
    for (let i = 0; i < 3 && old.includes('step=' + ids[step() - 1]); i++) {
      btn('[data-prev]').click()
      await tick()
    }
    const expected = ids[step() - 1]
    btn('[aria-label=显示设置]').click()
    await tick()
    if (!btn('dialog[open]')) throw Error('设置未打开')
    history.back()
    return { old, expected }
  })
  await settle(860)
  console.log(detail, p.url(), await txt('[data-progress]'))
  assert.equal(await p.locator('dialog[open]').count(), 0)
  assert.equal(new URLSearchParams(p.url().split('?')[1]).get('step'), String(detail.expected))
})
await test('round-trip', async () => {
  await go('/lab')
  await click('nav button:has-text("八个案例")', 300)
  const state = await p.evaluate(async () => {
    const tick = () => new Promise((r) => setTimeout(r, 0))
    const choose = async (id) => {
      document.querySelector('[data-do=choose]').click()
      await tick()
      document.querySelector('[data-example="' + id + '"]').click()
      await tick()
    }
    for (let i = 0; i < 31; i++) await choose(i % 2 ? '01' : '04')
    let id = location.hash.split('/').at(-1).split('?')[0]
    if (!['01', '04'].includes(id)) throw Error(location.hash)
    if (document.querySelector('[data-do=choose]').innerText.includes(id))
      await choose(id === '01' ? '04' : '01')
    await choose(id)
    return { id, prior: location.hash }
  })
  await settle(680)
  const url = p.url()
  console.log(state, url)
  assert.ok(url.endsWith('/' + state.id))
  await p.goBack()
  await settle(760)
  console.log('back', p.url())
  assert.notEqual(p.url(), url)
})
await finish()
