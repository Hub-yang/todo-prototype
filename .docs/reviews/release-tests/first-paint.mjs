import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { p, init, go, click, l, size, test, out, settle, finish } from './browser.mjs'
await init()
const frames = []
for (const [w, h] of [
  [390, 844],
  [1366, 820],
  [568, 320],
]) {
  await size(w, h)
  await go('/examples/01?q=y')
  for (const [i, id] of ['04', '01', '04', '07', '04', '01'].entries())
    await test('first-' + w + '-' + i, async () => {
      await click('[data-do=choose]', 120)
      await p.evaluate(() => {
        window.seen = []
        document.querySelector('dialog').addEventListener(
          'click',
          () => {
            const initial = performance.now()
            function collect() {
              const elapsed = Math.round(performance.now() - initial)
              const board = document.querySelector('.vue-flow')
              const pane = document.querySelector('.vue-flow__transformationpane')
              if (!board || !pane) return
              const visible = (e) => {
                for (let el = e; el; el = el.parentElement) {
                  const css = getComputedStyle(el)
                  if (css.display === 'none' || Number(css.opacity) === 0 || css.visibility === 'hidden')
                    return false
                  if (el === board) break
                }
                return true
              }
              const nodes = [...board.querySelectorAll('[data-node]')]
              const e = board.querySelector('.vue-flow__edge-path')
              const canvas = board.getBoundingClientRect()
              const points = nodes.filter(visible).map((n) => {
                const box = n.getBoundingClientRect()
                return [Math.round(box.x - canvas.x), Math.round(box.y - canvas.y)]
              })
              window.seen.push({
                elapsed,
                n: nodes.length,
                view: pane.style.transform,
                points,
                edge: !!e && visible(e),
              })
              if (elapsed < 470) requestAnimationFrame(collect)
            }
            requestAnimationFrame(collect)
          },
          { once: true, capture: true },
        )
      })
      await l('[data-example="' + id + '"]').click()
      const start = Date.now(),
        shots = []
      do {
        const pic = await p.screenshot({ type: 'jpeg', quality: 85 })
        shots.push({ ms: Date.now() - start, pic })
      } while (Date.now() - start < 400)
      await settle(125)
      const data = await p.evaluate(() => window.seen)
      frames.push({ w, i, id, data })
      const settled = data.at(-1)
      assert.ok(settled && settled.points.length > 0)
      const wrong = data.filter(
        (f) => (f.edge && !f.points.length) || (f.points.length > 0 && f.view !== settled.view),
      )
      if (wrong.length || !i) {
        const tab = await p.context().newPage()
        const count = Math.min(shots.length, 10)
        const width = w === 390 ? 185 : 300
        await tab.setViewportSize({ width: width * 5, height: 150 })
        await tab.setContent(
          '<body style="margin:0;display:grid;grid-template-columns:repeat(5,1fr);font:12px monospace">' +
            shots
              .slice(0, count)
              .map(
                (s) =>
                  '<div>' +
                  s.ms +
                  'ms<img width=' +
                  width +
                  ' src="data:image/jpeg;base64,' +
                  s.pic.toString('base64') +
                  '"></div>',
              )
              .join('') +
            '</body>',
        )
        await tab.screenshot({ path: out + '/' + w + '-' + i + '.png', fullPage: true })
        await tab.close()
      }
      console.log(w, i, id, shots.length, data.length, wrong.length, settled.view)
      assert.equal(wrong.length, 0, JSON.stringify(wrong[0]))
    })
}
writeFileSync(out + '/frames.json', JSON.stringify(frames))
await finish()
