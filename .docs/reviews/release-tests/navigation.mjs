import assert from 'node:assert/strict'
import { init, p, go, test, finish, settle, click, txt, size } from './browser.mjs'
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

// 同一标签直接粘贴步骤链接会生成浏览器原生的 Hash 历史项，和 router.push 不同。
const b1 = '/s/b1?step=2&theme=aurora'
const d2 = '/s/d2?step=3&theme=aurora'
const cat = '/examples/04?variant=base&step=3&q=before'
const settings = '[aria-label=显示设置]'
async function directLinks() {
  await go(b1)
  await go(d2)
  await go(cat)
  assert.equal(await p.evaluate(() => document.visibilityState), 'visible')
}
async function dismissByHistory(delta) {
  const url = p.url()
  assert.equal(await p.locator('dialog[open]').count(), 1)
  await p.evaluate(n => history.go(n), delta)
  await p.locator('dialog[open]').waitFor({ state: 'detached' })
  await settle(460)
  assert.equal(p.url(), url, '关面板后仍须停在当前深链')
  assert.equal(await p.evaluate(() => location.href), url)
}
await test('direct-hash-back', async () => {
  await directLinks()
  await click('[data-next]')
  await click(settings)
  await dismissByHistory(-1)
  assert.match(await txt('[data-progress]'), /^4\s*\//)
  await p.goBack()
  await settle(440)
  assert.match(p.url(), /#\/s\/d2\?step=3/)
})
await test('direct-hash-forward', async () => {
  await directLinks()
  await p.goBack()
  await settle(440)
  assert.match(p.url(), /#\/s\/d2\?step=3/)
  await click(settings)
  await dismissByHistory(1)
  await p.goForward()
  await settle(440)
  assert.match(p.url(), /#\/examples\/04/)
})
await test('direct-hash-jump', async () => {
  await directLinks()
  await click(settings)
  await dismissByHistory(-2)
  assert.match(await txt('[data-progress]'), /^3\s*\//)
})
await test('mixed-hash-jump', async () => {
  await directLinks()
  await click('nav button:has-text("自由实验")', 340)
  await click(settings)
  await dismissByHistory(-2)
  assert.match(p.url(), /#\/lab$/)
  assert.equal(await p.locator('nav [aria-pressed=true]').innerText(), '自由实验')
})
await test('direct-hash-draft', async () => {
  await size(390, 844)
  await directLinks()
  await go('/lab')
  const side = '[aria-label=切换侧栏]'
  const draft = 'const draft = { answer: 42 }'
  await click(side)
  await p.fill('textarea', draft)
  await dismissByHistory(-1)
  await click(side)
  assert.equal(await p.inputValue('textarea'), draft)
  await click('[aria-label=关闭代码]')
  await p.goBack()
  await settle(440)
  assert.match(p.url(), /#\/examples\/04/)
})
await finish()
