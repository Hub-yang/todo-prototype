import { p, init, test, finish, click, txt, settle, shot, expectFault } from './browser.mjs'
import assert from 'node:assert/strict'
await init()
await test('calibration', async () => {
  const width = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('main.px-screen,#testwidth')].some(
        (e) => e.getBoundingClientRect().right > innerWidth + 1,
      ),
    )
  assert.equal(await width(), false)
  await p.evaluate(() => {
    const d = document.createElement('div')
    d.id = 'testwidth'
    d.style.cssText = 'position:absolute;left:0;top:0;width:200vw;height:1px'
    document.body.append(d)
  })
  assert.equal(await width(), true)
  await p.evaluate(() => document.querySelector('#testwidth').remove())
  assert.equal(await width(), false)
  await click('[data-prev]')
  assert.match(await txt('[data-progress]'), /6\s*\/\s*7/)
  const errors = []
  p.on('requestfailed', (r) => errors.push(r.url()))
  expectFault(true)
  await p.route('**/controlled.json', (route) => route.abort())
  await p.evaluate(() => fetch('/controlled.json').catch(() => {}))
  await settle()
  expectFault(false)
  assert.ok(errors.some((u) => u.endsWith('controlled.json')))
  await shot('proof')
  return errors
})
await finish()
