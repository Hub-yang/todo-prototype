import assert from 'node:assert/strict'
import { p, l, go, click, test, init, finish, settle } from './browser.mjs'
await init()
await go('/examples/04')
await settle(320)
await p.evaluate(() => {
  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...d,
    set(v) {
      if (v.startsWith('data:image/svg+xml') && v.includes('foreignObject')) {
        const clone = new DOMParser()
          .parseFromString(decodeURIComponent(v.slice(v.indexOf(',') + 1)), 'image/svg+xml')
          .querySelector('[data-node]')
        const original = document.querySelector('.export-host [data-node]')
        if (clone && original) {
          const css = (s) => [
            s.borderTopLeftRadius,
            s.boxShadow.slice(-85),
            s.borderRadius,
            s.width,
            s.borderStartStartRadius,
          ]
          window.styles = [css(getComputedStyle(original)), css(clone.style)]
        }
      }
      d.set.call(this, v)
    },
  })
})
await click('[aria-label=导出图片]')
for (const mode of ['dark', 'paper'])
  await test(mode, async () => {
    if (mode === 'paper') {
      await p.evaluate(() => {
        window.styles = undefined
      })
      await click('.formats button:last-child')
    }
    await l('dialog img').waitFor()
    const values = await p.evaluate(() => window.styles)
    console.log(mode, values)
    const [source, copy] = values
    assert.ok(parseFloat(source[0]) > 0)
    assert.equal(copy[0], source[0])
    assert.equal(copy[1], source[1])
    if (mode === 'dark') {
      // 固定案例 04 最上方节点右侧是一片留白。每列取中位数消除星点，
      // 比较相距 3 个物理像素的亮度，偏移的矩形阴影会在这里产生陡变。
      const jump = await l('dialog img').evaluate(async (img) => {
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const graph = document.querySelector('.px-graph').getBoundingClientRect()
        const node = [...document.querySelectorAll('[data-node]')]
          .map((x) => x.getBoundingClientRect())
          .sort((a, b) => a.y - b.y)[0]
        const x = Math.round(((node.right - graph.left) * canvas.width) / graph.width)
        const y = Math.round(((node.top + node.height / 2 - graph.top) * canvas.height) / graph.height)
        const pixels = ctx.getImageData(x, y - 15, 90, 30).data
        const samples = Array.from(
          { length: 30 },
          (_, i) =>
            Array.from({ length: 30 }, (_, j) => pixels[4 * (j * 90 + i * 3) + 1]).sort((a, b) => a - b)[14],
        )
        return Math.max(...samples.slice(5).map((v, i) => Math.abs(v - samples[i + 4])))
      })
      console.log('shadow', jump)
      assert.ok(jump <= 4, '右侧阴影跳变 ' + jump)
    }
  })
await p.keyboard.press('Escape')
await settle(130)
await test('cancel', async () => {
  await click('[aria-label=导出图片]', 0)
  await p.keyboard.press('Escape')
  await settle(500)
  assert.equal(await p.locator('.export-host,dialog').count(), 0)
})
await test('retry', async () => {
  await p.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      if (this.width > 1300) {
        HTMLCanvasElement.prototype.toDataURL = original
        throw Error('受控导出失败')
      }
      return original.apply(this, args)
    }
  })
  await click('[aria-label=导出图片]')
  await click('dialog button:has-text("重试")')
  await l('dialog img').waitFor()
  assert.equal(await p.locator('.export-host').count(), 0)
})
await finish()
