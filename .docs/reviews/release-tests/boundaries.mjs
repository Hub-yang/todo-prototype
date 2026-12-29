import assert from 'node:assert/strict'
import { p, go, l, click, test, init, run, finish, settle, size } from './browser.mjs'
await init()
const settings = '[aria-label=显示设置]',
  side = '[aria-label=切换侧栏]',
  lab = 'nav button:has-text("自由实验")',
  home = 'nav button:has-text("快速演示")',
  cases = 'nav button:has-text("八个案例")'
const active = 'dialog[open]'
async function clear() {
  for (let i = 0; i < 3 && (await p.locator(active).count()); i++) {
    await p.keyboard.press('Escape')
    await settle(100)
  }
}
async function back() {
  const url = p.url(),
    n = await p.locator(active).count()
  assert.ok(n)
  await p.goBack()
  await settle(460)
  assert.equal(p.url(), url)
  assert.equal(await p.locator(active).count(), n - 1)
}
await go('/lab')
for (const message of ['普通异常', 'LogLimit', 'DynamicCode', '甲|乙', '|two|', 'a\nb | c', '长'.repeat(1200)])
  await test('error-' + message.length + '-' + message.slice(0, 4), async () => {
    await run('const a={};\nthrow new Error(' + JSON.stringify(message) + ')', true)
    const diagnostic = await l('.diagnostic').textContent()
    assert.ok(diagnostic.includes(message.slice(0, 40)), diagnostic.slice(0, 80))
    assert.equal(await p.locator('.diagnostic button').count(), 1)
    await click('.diagnostic button')
    assert.ok(await l('textarea').evaluate((t) => t.selectionStart >= 12))
  })
await run('const draft={x:42};const v=draft.x')
for (const [key, prepare] of Object.entries({
  home: async () => {
    await go('/examples/01')
    await click(home, 350)
    await click(settings)
  },
  course: async () => {
    await go('/')
    await click('[aria-label=原型链课程目录]')
    await click('dialog a[href*="/s/a1"]', 320)
    await click(settings)
  },
  intoLab: async () => {
    await go('/examples/01')
    await click(lab, 300)
    await click('.editbar button')
  },
  fork: async () => {
    await go('/lab')
    await click(cases, 300)
    await click('[data-fork]')
  },
  drawer: async () => {
    await size(390, 844)
    await go('/examples/01')
    await click(lab, 300)
    await click(side)
  },
  nested: async () => {
    await go('/examples/01')
    await click(lab, 300)
    await click(side)
    await click('.editbar button')
  },
})) {
  await clear()
  await test('back-' + key, async () => {
    await prepare()
    await back()
    if (key === 'nested') {
      assert.ok(await l('.drawer').isVisible())
      assert.equal(await l('textarea').inputValue(), 'const draft={x:42};const v=draft.x')
      await back()
    }
  })
}
await clear()
for (const [key, selector] of Object.entries({
  choose: '[data-do=choose]',
  side,
  dialog: '[data-do=search]',
  query: '[data-custom]',
  explain: '[data-explain]',
  course: '[aria-label=原型链课程目录]',
  share: '[aria-label=分享当前步骤]',
})) {
  await test('close-' + key, async () => {
    if (key === 'explain') await size(568, 320)
    await go('/examples/04?step=3')
    await l(selector).tap()
    await settle(200)
    assert.equal(await p.locator(active).count(), 1)
    await click(key === 'side' ? '.close-code' : 'dialog [aria-label=关闭]', 200)
    assert.ok(
      await l(selector).evaluate((el) => document.activeElement === el),
      await p.evaluate(() => document.activeElement.tagName),
    )
  })
  await clear()
}
await finish()
