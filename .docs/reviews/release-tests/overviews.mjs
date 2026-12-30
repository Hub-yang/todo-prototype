import assert from 'node:assert/strict'
import { p, init, test, finish, click, size, go, settle, l } from './browser.mjs'

await init()
const lesson = '/s/d2?step=3'
const focus = '[data-do=focus]'
const side = '[aria-label=切换侧栏]'
const reset = '[aria-label=重置布局]'

async function snapshot() {
  await settle(300)
  return p.evaluate(() => {
    const graph = document.querySelector('.px-graph').getBoundingClientRect()
    const cards = [...document.querySelectorAll('[data-node]')]
    const box = cards.find(n => n.getAttribute('aria-label') === '聚焦 Object.prototype')?.getBoundingClientRect()
    return {
      visible: document.visibilityState,
      names: cards.map(n => n.getAttribute('aria-label')).sort(),
      edges: document.querySelectorAll('.vue-flow__edge-path').length,
      root: box && {
        x: box.x - graph.x, y: box.y - graph.y, w: box.width, h: box.height, width: graph.width, height: graph.height,
      },
    }
  })
}

for (const [id, route, count] of [['d2', lesson, 16], ['map', '/?mode=map&q=3&step=1', 17]]) {
  for (const [w, h] of [[1366, 820], [1008, 706], [390, 844], [568, 320]]) {
    await test(id + '-' + w, async () => {
      await go('/examples/01')
      await size(w, h)
      await go(route)
      const start = await snapshot()
      assert.equal(start.names.length, count)
      assert.ok(start.root && start.root.w > 0)
      const changes = []
      async function check(phase) {
        const now = await snapshot()
        assert.equal(now.visible, 'visible')
        const missing = start.names.filter(name => !now.names.includes(name))
        if (now.names.length !== count || missing.length || now.edges !== start.edges || !now.root?.w)
          changes.push({ phase, missing, edges: now.edges })
      }
      await click(focus)
      await check('focus')
      // 从退出专注起逐帧采样。仅检查稳定状态会漏掉重排过程中短暂消失的卡片。
      await l(focus).evaluate(button => {
        button.addEventListener('click', () => {
          window.overviewFrames = []
          const start = performance.now()
          const collect = () => {
            window.overviewFrames.push(document.querySelectorAll('[data-node]').length)
            if (performance.now() - start < 275) requestAnimationFrame(collect)
          }
          requestAnimationFrame(collect)
        }, { once: true })
      })
      await click(focus)
      await check('exit')
      const frames = await p.evaluate(() => window.overviewFrames)
      assert.ok(frames?.length)
      if (frames.some(n => n !== count)) changes.push({ phase: 'exit-frames', frames })
      await click(reset)
      await check('reset')
      if (w > 710) {
        await click(side)
        await check('collapse')
        await click(side)
        await check('expand')
      }
      await size(1512, 982)
      await check('large')
      await size(w, h)
      await check('restore')
      for (let i = 0; i < 3; i++) await click('[aria-label=放大]', 330)
      const zoomed = await snapshot()
      assert.ok(zoomed.names.length > 0 && zoomed.names.length < count, '放大时仍需裁剪屏幕外节点')
      await click(reset)
      await check('fit')
      assert.deepEqual(changes, [])
      return { count, zoomed: zoomed.names.length, frames: frames.length }
    })
  }
  await test(id + '-drag-reset', async () => {
    await go('/examples/01')
    await size(1366, 820)
    await go(route)
    const { root } = await snapshot()
    const graph = await l('.px-graph').boundingBox()
    const x = graph.x + root.x + root.w / 2
    const y = graph.y + root.y + root.h / 2
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x - 30, y, { steps: 3 })
    await p.mouse.move(graph.x - 240, y, { steps: 6 })
    await p.mouse.up()
    assert.equal((await snapshot()).root, undefined, '拖出视口应触发裁剪')
    await click(reset)
    const restored = await snapshot()
    assert.equal(restored.names.length, count)
    assert.ok(Math.abs(restored.root.x - root.x) < 1 && Math.abs(restored.root.y - root.y) < 1)
  })
}

const contrast = async (img, region) => {
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const { x, y, w, h, width, height } = region
  const scale = canvas.width / width
  // 单行标题和结论分居上下。只取卡片内部，排除轮廓、箭头与投影。
  const margin = (canvas.height - height * scale) / 2
  const { data } = ctx.getImageData(
    (x + w * 0.12) * scale, margin + (y + h * 0.15) * scale, w * 0.76 * scale, h * 0.7 * scale,
  )
  const pixels = []
  for (let i = 1; i < data.length; i += 4) pixels.push(data[i])
  pixels.sort((a, b) => a - b)
  return pixels[Math.floor(0.99 * pixels.length)] - pixels[Math.floor(0.01 * pixels.length)]
}

// 先记下原型卡片的位置。即使异常时节点消失，仍能验证图像中该区域是否变空。
await go('/examples/01')
await size(1366, 820)
await go(lesson)
const { root } = await snapshot()
await click(focus)
await p.keyboard.press('Escape')
await settle(450)
await click('[aria-label=导出图片]')
for (const theme of ['dark', 'paper']) {
  await test('d2-export-' + theme, async () => {
    if (theme === 'paper') await click('.formats button:last-child')
    const image = l('dialog img')
    await image.waitFor({ timeout: 15000 })
    const delta = await image.evaluate(contrast, root)
    assert.equal(await l('dialog a[download]').getAttribute('href'), await image.getAttribute('src'))
    console.log(theme, 'Object.prototype', delta)
    assert.ok(delta > 80, '导出缺少 Object.prototype，内部对比度 ' + delta)
    return delta
  })
}
await p.keyboard.press('Escape')
await finish()
