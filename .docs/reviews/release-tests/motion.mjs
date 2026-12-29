import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { p, go, l, txt, click, test, init, finish, size, out } from './browser.mjs'
await init()
await size(390, 844)
await go('/examples/01?q=missing')
const frames = []
const probe = () => l('[data-probe]').click()
const t = Date.now()
async function capture(ms, phase) {
  const start = Date.now()
  do {
    const state = await p.evaluate(() => ({
      status: document.querySelector('.status')?.innerText.replace(/\s+/g, ' '),
      id: document.querySelector('[data-pulse]')?.closest('.vue-flow__edge').dataset.id,
      count: document.querySelectorAll('[data-node]').length,
      visible: document.visibilityState,
      step: document.querySelector('[data-progress]')?.innerText,
    }))
    const time = Date.now() - t
    const pic = await p.screenshot({ type: 'jpeg', quality: 81 })
    frames.push({ ...state, time, phase, pic })
  } while (Date.now() - start < ms)
}
await test('probe', async () => {
  await capture(70, 'before')
  await probe()
  await capture(420, 'start')
  await probe()
  await capture(320, 'pause')
  assert.match(await txt('.status'), /已暂停/)
  await probe()
  await capture(3200, 'resume')
  const seen = new Set(frames.filter((f) => f.id).map((f) => f.id))
  assert.equal(seen.size, 3)
  await l('[data-probe]:text("再次查找")').waitFor()
  await capture(100, 'end')
  assert.ok(!frames.at(-1).id)
  await probe()
  await capture(305, 'replay')
  await l('[data-query=y]').click()
  await capture(550, 'interrupt')
  assert.match(await txt('.status'), /命中.*2/)
  assert.equal(await p.locator('[data-pulse]').count(), 0)
})
await test('change', async () => {
  await l('[data-prev]').click()
  await capture(360, 'prev')
  await l('[data-next]').click()
  await capture(380, 'next')
  await l('[data-do=choose]').click()
  await capture(140, 'dialog')
  await l('[data-example="04"]').click()
  await capture(550, 'change')
  assert.equal(await l('[data-query][aria-pressed=true]').getAttribute('data-query'), 'before')
})
await test('reduce', async () => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await go('/examples/04?q=ctor')
  for (let i = 0; i < 4; i++) {
    if (i) await probe()
    await capture(150, 'reduced' + i)
    assert.equal(await p.locator('[data-pulse]').count(), 0)
    assert.ok((await txt('[data-probe]')).includes(i === 1 || i === 2 ? '下一跳' : '逐层查看'))
  }
  assert.match(await txt('.status'), /ƒ Object/)
})
writeFileSync(out + '/sequence.json', JSON.stringify(frames.map(({ pic, ...state }) => state)))
console.log('frames', frames.length, 'empty', frames.filter((f) => !f.count).length)
const tab = await p.context().newPage()
for (const [id, group] of [
  ['all', frames],
  ['key', frames.filter((f, i, a) => f.phase !== a[i - 1]?.phase || f.id !== a[i - 1]?.id)],
]) {
  const width = id === 'all' ? 96 : 190,
    cols = id === 'all' ? 12 : 5
  await tab.setViewportSize({ width: width * cols, height: 500 })
  await tab.setContent(
    '<body style="margin:0;display:grid;grid-template-columns:repeat(' +
      cols +
      ',' +
      width +
      'px);font:11px monospace">' +
      group
        .map(
          (f) =>
            '<div>' +
            f.time +
            ' ' +
            f.phase +
            '<img width=' +
            width +
            ' src="data:image/jpeg;base64,' +
            f.pic.toString('base64') +
            '"></div>',
        )
        .join('') +
      '</body>',
  )
  await tab.screenshot({ path: out + '/' + id + '.png', fullPage: true })
}
await tab.close()
await finish()
