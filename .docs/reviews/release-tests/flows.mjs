import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { p, go, txt, click, l, settle, init, test, finish, run, out } from './browser.mjs'
await init()
const esc = async () => {
  await p.keyboard.press('Escape')
  await settle(160)
}
const share = '[aria-label=分享当前步骤]',
  settings = '[aria-label=显示设置]',
  choose = '[data-do=choose]',
  search = '[data-do=search]',
  open = 'dialog[open]'
const guard = async () => assert.equal(await p.locator(open).count(), 0)
const progress = async () => Number((await txt('[data-progress]')).split('/')[0])
// 剪贴板用内存替身，保留系统剪贴板。
await p.addInitScript(() => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (value) => {
        if (window.deny) throw new Error('拒绝')
        window.copyResult = value
      },
    },
  })
})
await p.reload()
await settle(400)
const demos = {
  basic: ['p1.name', 'p1.say()', 'p1.toString()', 'p1.fly'],
  shared: ['p1.say()', 'p2.say()', 'p1.toString()', 'p1.fly'],
  map: ['arr.map', 'arr.hasOwnProperty', 'arr.fly', 'Array.prototype', 'ap.constructor'],
}
for (const [mode, list] of Object.entries(demos)) {
  for (const own of mode === 'map' ? [0] : [0, 1]) {
    for (const [q, expr] of list.entries())
      await test('demo-' + mode + own + q, async () => {
        if (!q) {
          await go('/?mode=' + mode)
          if (own) await click('[data-do=own]')
        }
        await click(choose)
        await click('dialog button:text-is("' + expr + '")', 200)
        assert.ok((await txt(choose)).includes(expr))
        if (mode !== 'map') assert.equal(await l('[data-do=own]').getAttribute('aria-checked'), String(!!own))
        if ((await l('[data-play]').getAttribute('title')) === '暂停') await click('[data-play]')
        if (!(await l('[data-next]').isDisabled())) await click('[data-next]')
        if (!(await l('[data-prev]').isDisabled())) await click('[data-prev]')
        assert.ok(await p.locator('[data-node]').count())
      })
    if (own)
      await test('restore-' + mode, async () => {
        await click('[data-do=own]')
        assert.equal(await l('[data-do=own]').getAttribute('aria-checked'), 'false')
      })
  }
}
await test('mode-selector', async () => {
  await go('/')
  for (const mode of ['shared', 'map', 'basic']) {
    await p.selectOption('.quick-scenes', mode)
    await settle(200)
    assert.equal(await l('.quick-scenes').inputValue(), mode)
  }
})
for (const id of 'a1 a2 a3 b1 b2 b3 b4 c1 c2 c3 d1 d2 d3'.split(' ')) {
  await test('course-' + id, async () => {
    await go('/')
    await click('[aria-label=原型链课程目录]')
    await l('dialog a').waitFor()
    assert.equal(await p.locator('dialog a').count(), 13)
    await click('dialog a[href*="/s/' + id + '"]', 240)
    assert.ok(p.url().includes('/s/' + id))
    const n = Number((await txt('[data-progress]')).split('/')[1]) + 1
    for (let j = 0; j < n; j++) {
      if (j) await click('[data-next]', 110)
      assert.equal(await progress(), j)
      assert.ok((await p.locator('[data-node]').count()) > 0)
    }
    assert.ok(await l('[data-next]').isDisabled())
    await click('[data-prev]')
    assert.equal(await progress(), n - 2)
    await click('nav button:has-text("快速演示")')
    assert.ok(!p.url().includes('/s/'))
    return n
  })
}
for (const [id, route] of Object.entries({
  home: '/',
  old: '/s/d2?step=3',
  example: '/examples/04',
  lab: '/lab',
})) {
  const start = async () => {
    await go(route)
    if (id === 'lab') await run('const a={x:17};const v=a.x')
  }
  await test(id + '-settings', async () => {
    await start()
    await click(settings)
    const theme = await txt('[data-theme-toggle]')
    await click('[data-theme-toggle]')
    assert.notEqual(await txt('[data-theme-toggle]'), theme)
    const toggles = p.locator('dialog button[aria-pressed]')
    assert.equal(await toggles.count(), 3)
    for (const b of await toggles.all()) {
      const value = await b.getAttribute('aria-pressed')
      await b.click()
      assert.notEqual(await b.getAttribute('aria-pressed'), value)
      await b.click()
    }
    await click('[data-theme-toggle]')
    await esc()
    await guard()
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), '显示设置')
  })
  await test(id + '-tools', async () => {
    await start()
    const node = l('[data-node]')
    const w = async () => (await node.boundingBox()).width
    const before = await w()
    await click('[aria-label=放大]', 400)
    const after = await w()
    await click('[aria-label=缩小]', 400)
    assert.ok((await w()) < after)
    await click('[aria-label=重置布局]', 420)
    assert.ok(Math.abs((await w()) - before) < 2)
    await click('[data-do=focus]')
    assert.equal(await l('[data-do=focus]').getAttribute('aria-pressed'), 'true')
    await esc()
    assert.equal(await l('[data-do=focus]').getAttribute('aria-pressed'), 'false')
    await click('[aria-label=切换侧栏]')
    await click('[aria-label=切换侧栏]')
    await click(search)
    await p.fill('dialog input', 'noSuchNodeForQa')
    assert.equal(await p.locator('dialog [data-hit]').count(), 0)
    await p.fill('dialog input', '')
    await p.keyboard.press('Enter')
    await settle()
    await guard()
  })
  if (id !== 'lab')
    await test(id + '-share', async () => {
      await start()
      if (id === 'example' && (await l(share).isDisabled())) {
        assert.match(await txt('.status'), /自选不可分享/)
        await click('[data-follow]')
      }
      await p.evaluate(() => (window.deny = false))
      await click(share)
      await click('[data-share]')
      const link = await p.evaluate(() => window.copyResult)
      assert.ok(link.includes('/#'))
      assert.match(await txt('dialog'), /已复制/)
      await click('[data-summary]')
      assert.notEqual(await p.evaluate(() => window.copyResult), link)
      await p.evaluate(() => (window.deny = true))
      await click('[data-share]')
      assert.equal(await l('dialog textarea').inputValue(), link)
      await esc()
      await p.goto(link)
      await settle(380)
      assert.equal(new URL(p.url()).hash, new URL(link).hash)
    })
  await test(id + '-export', async () => {
    await start()
    await click('[aria-label=导出图片]')
    let previous
    for (const variant of ['dark', 'paper']) {
      if (variant === 'paper') await click('.formats button:last-child', 150)
      const a = l('dialog a[download]')
      await a.waitFor({ timeout: 15000 })
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 6500 }), a.click()])
      const file = out + '/' + id + '-' + variant + '.png'
      await dl.saveAs(file)
      const bytes = readFileSync(file)
      assert.equal(bytes.toString('ascii', 1, 4), 'PNG')
      assert.ok(bytes.readUInt32BE(16) > 100 && bytes.readUInt32BE(20) > 100)
      assert.ok(
        await l('dialog img').evaluate(async (img) => {
          await img.decode()
          return img.naturalWidth > 100
        }),
      )
      assert.ok(!previous?.equals(bytes))
      previous = bytes
    }
    await esc()
    await guard()
  })
  console.log(id, 'done')
}
await finish()
