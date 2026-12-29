import assert from 'node:assert/strict'
import { p, go, l, click, txt, test, init, run, finish, settle, size, shot } from './browser.mjs'
await init()
function measure() {
  const list = (s) => Array.from(document.querySelectorAll(s))
  const visible = (s) => list(s).filter((e) => e.getClientRects().length)
  const rect = (e) => e.getBoundingClientRect()
  const outside = visible(
    'main,.bar,.tools,nav,.px-player,.px-zoom,[data-run],[data-probe],dialog[open],.segments,.empty-lab',
  )
    .filter((e) => {
      const a = rect(e)
      return a.left < -1 || a.right > innerWidth + 1 || a.top < -1 || a.bottom > innerHeight + 1
    })
    .map((e) => e.className || e.tagName)
  const buttons = visible('button,select')
  const small = buttons.filter((e) => rect(e).width < 44 || rect(e).height < 44).length
  const blocked = buttons
    .filter((e) => {
      if (
        e.disabled ||
        e.closest('.queries>div,.px-progress,.px-detail,.vue-flow__node,.trace,.deck,.lookup,.status,.drawer')
      )
        return false
      if (document.querySelector('dialog[open]') && !e.closest('dialog')) return false
      const r = rect(e)
      return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
    })
    .map((e) => e.getAttribute('aria-label') || e.innerText)
  const cards = visible('[data-node]').map(rect)
  const overlap = cards.some((a, i) =>
    cards
      .slice(i + 1)
      .some(
        (b) =>
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2,
      ),
  )
  const cross = []
  for (const edge of visible('.vue-flow__edge-path')) {
    const m = edge.getScreenCTM(),
      length = edge.getTotalLength()
    for (let i = 0; i <= 100; i++) {
      const { x, y } = edge.getPointAtLength((length * i) / 100).matrixTransform(m)
      if (cards.some((c) => x > c.left + 5 && x < c.right - 5 && y > c.top + 5 && y < c.bottom - 5)) {
        cross.push(edge.closest('.vue-flow__edge').dataset.id)
        break
      }
    }
  }
  return { outside, small, blocked, overlap, cross, cards: cards.length, visibility: document.visibilityState }
}
async function check(id, nodes = true) {
  await settle(180)
  const m = await p.evaluate(measure)
  if (nodes) assert.equal(await p.locator('.vue-flow.measuring').count(), 0, '画布尚未显示')
  await shot(id)
  assert.ok(
    m.visibility === 'visible' &&
      (!nodes || m.cards) &&
      !m.outside.length &&
      !m.overlap &&
      !m.cross.length &&
      !m.blocked.length,
    JSON.stringify(m),
  )
  return m
}
async function editor() {
  if (!(await l('textarea').isVisible())) await click('[aria-label=切换侧栏]')
  await l('textarea').waitFor()
}
for (const [w, h] of [
  [1512, 982],
  [1440, 900],
  [1366, 820],
  [1008, 706],
  [736, 900],
  [711, 800],
  [710, 800],
  [390, 844],
  [320, 568],
  [568, 320],
]) {
  await size(w, h)
  for (const [key, route] of Object.entries({
    basic: '/?mode=basic',
    shared: '/?mode=shared',
    map: '/?mode=map',
    dense: '/s/d2?step=3',
    replace: '/examples/04',
    native: '/examples/07?step=3',
  })) {
    const id = w + '-' + key
    await test(id, async () => {
      await go(route)
      const state = await check(id)
      if (key === 'native' && w <= 710) {
        assert.equal(state.cards, 2)
        assert.equal(await p.locator('[data-edge]').count(), 3)
      }
      if (key === 'replace') {
        await l('[data-query=after]').tap()
        await settle(150)
        assert.equal(await l('[data-query=after]').getAttribute('aria-pressed'), 'true')
        await l('[data-prev]').tap()
        await settle()
        await l('[data-next]').tap()
        await settle()
        await l('[data-do=search]').tap()
        await l('dialog input').waitFor()
        await check(id + '-dialog', false)
        await l('[aria-label=关闭]').tap()
        await settle()
      }
      return state
    })
    if (await l('dialog[open]').isVisible()) await p.keyboard.press('Escape')
  }
  // 每个视口独立启动，不复用上一轮草稿。
  const tab = await p.context().newPage()
  try {
    await tab.setViewportSize({ width: w, height: h })
    await tab.goto(new URL('/#/lab', p.url()).href)
    await tab.locator('.empty-lab').waitFor()
    await test(w + '-empty', async () => {
      await tab.screenshot({ path: process.env.OUT + '/' + process.argv[2] + '-screens/' + w + '-empty.png' })
      assert.equal(await tab.locator('.empty-lab button').count(), 1)
      await tab.locator('.empty-lab button').tap()
      await tab.locator('textarea').waitFor()
      assert.ok(await tab.locator('textarea').evaluate((t) => document.activeElement === t))
    })
  } finally {
    await tab.close()
  }
  await go('/lab')
  await test(w + '-editor', async () => {
    await editor()
    await p.fill(
      'textarea',
      'const root={超长属性名用于验证窄屏可读性:"x".repeat(120)};const obj=Object.create(root);const v=obj.超长属性名用于验证窄屏可读性',
    )
    await shot(w + '-editor')
    await l('[data-run]').tap()
    await l('[data-custom]').waitFor()
    await settle(430)
    assert.match(await txt('.status'), /120/)
    return check(w + '-success')
  })
  await test(w + '-error', async () => {
    await editor()
    await run('let x=;', true)
    await shot(w + '-error')
    assert.ok(await l('[data-run]').isVisible())
    assert.ok(await l('[aria-label=导出图片]').isDisabled())
    await run('const a={k:16};const n=a.k')
    await settle(160)
    assert.match(await txt('.status'), /16/)
  })
  if (await l('dialog[open]').isVisible()) await p.keyboard.press('Escape')
  console.log('width', w)
}
await finish()
