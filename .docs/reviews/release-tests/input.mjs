import assert from 'node:assert/strict'
import { p, l, txt, init, go, click, settle, finish, test, size, base, out } from './browser.mjs'
await init()
await go('/lab')
const code = 'const 原型={消息:"你好"};\nconst 对象=Object.create(原型);\nconst 结果=对象.消息'
await test('text-insertion', async () => {
  await l('textarea').focus()
  await p.keyboard.insertText(code)
  await settle(240)
  assert.equal(await l('textarea').inputValue(), code)
  assert.equal(await p.locator('[data-node]').count(), 0)
  await p.keyboard.press('Control+Enter')
  await l('[data-result]').waitFor()
  assert.match(await txt('[data-result]'), /你好/)
  await p.keyboard.press('Enter')
  await p.keyboard.insertText('// 说明')
  assert.equal(await l('textarea').inputValue(), code + '\n// 说明')
  assert.ok(await l('[aria-label=导出图片]').isDisabled())
})
await test('rotate', async () => {
  await size(390, 844)
  await click('[aria-label=切换侧栏]')
  await l('textarea').focus()
  await p.keyboard.press('End')
  await p.keyboard.insertText('A')
  await size(844, 390)
  const editor = l('textarea')
  assert.equal(await editor.inputValue(), code + '\n// 说明A')
  await size(390, 844)
  if (!(await editor.isVisible())) await click('[aria-label=切换侧栏]')
  await click('[data-run]')
  await l('dialog').waitFor({ state: 'hidden' })
  await settle(280)
  assert.match(await txt('.status'), /你好/)
})
await test('touch-menu', async () => {
  await go('/examples/01')
  await l('[data-do=search]').tap()
  await settle(140)
  await p.fill('dialog input', 'base')
  await l('dialog [data-hit]').tap()
  await settle(350)
  assert.equal(await p.locator('dialog').count(), 0)
  await l('[data-do=choose]').tap()
  await l('[data-example="08"]').tap()
  await settle(350)
  assert.match(await txt('[data-do=choose]'), /08/)
  await l('[data-do=choose]').tap()
  await settle(140)
  await p.touchscreen.tap(2, 2)
  await settle(180)
  assert.equal(await p.locator('dialog').count(), 0)
})
for (const zoom of [1.25, 2])
  await test('zoom-' + zoom, async () => {
    // 同一物理窗口缩小 CSS 视口并同步提高 DPR，避免 CSS zoom 与 dvh 叠加导致误判。
    const viewport = { width: Math.round(1366 / zoom), height: Math.round(820 / zoom) }
    const tab = await p.context().browser().newPage({ viewport, deviceScaleFactor: zoom })
    const errors = []
    tab.on('pageerror', (e) => errors.push(e.message))
    tab.setDefaultTimeout(5000)
    try {
      await tab.goto(base + '#/examples/04')
      await tab.locator('[data-query=after]').click()
      await tab.waitForTimeout(600)
      await tab.screenshot({ path: out + '/zoom' + zoom + '.png' })
      assert.match(await tab.locator('.status').innerText(), /new/)
      for (const s of ['[data-play]', '[data-do=search]', '[data-custom]', '[aria-label=显示设置]']) {
        const r = await tab.locator(s).boundingBox()
        assert.ok(
          r &&
            r.x >= -1 &&
            r.y >= -1 &&
            r.x + r.width < viewport.width + 1 &&
            r.y + r.height < viewport.height + 1,
          s + JSON.stringify(r),
        )
      }
      await tab.locator('[aria-label=显示设置]').click()
      await tab.locator('dialog [aria-label=关闭]').click()
      assert.equal(await tab.locator('dialog').count(), 0)
      assert.deepEqual(errors, [])
    } finally {
      await tab.close()
    }
  })
await finish()
