import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { p, engine, init, go, test, finish, out, base } from './browser.mjs'

await init()
const origin = process.env.VITE_SITE_ORIGIN ? new URL(process.env.VITE_SITE_ORIGIN).origin : ''
const title = 'Proto · JavaScript 原型链可视化'
const meta = async () => p.evaluate(() => Array.from(document.head.querySelectorAll('meta,link[rel=canonical],title'), (e) => e.outerHTML))
const initial = await meta()
const icon = readFileSync(process.env.OUT + '/dist/favicon.png', 'base64')

for (const route of ['/', '/s/b1?step=2&theme=aurora', '/examples/04?variant=base&step=3&q=before', '/lab']) {
  await test('head' + route, async () => {
    await go(route)
    assert.equal(await p.title(), title)
    assert.equal(await p.locator('title').count(), 1)
    assert.equal(await p.locator('meta[property="og:title"]').getAttribute('content'), title)
    assert.deepEqual(await meta(), initial)
    assert.equal(await p.locator('link[rel="icon"]').getAttribute('href'), 'data:image/png;base64,' + icon)
    assert.equal(await p.locator('link[rel="apple-touch-icon"]').getAttribute('href'), '/apple-touch-icon.png')
    if (origin) {
      assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), origin + '/')
      assert.equal(await p.locator('meta[property="og:url"]').getAttribute('content'), origin + '/')
      assert.equal(await p.locator('meta[property="og:image"]').getAttribute('content'), origin + '/og-proto.png')
      assert.equal(await p.locator('meta[name="twitter:image"]').getAttribute('content'), origin + '/og-proto.png')
      assert.equal(await p.locator('meta[name=robots]').count(), 0)
    } else {
      assert.match(await p.locator('meta[name=robots]').getAttribute('content'), /noindex/)
      assert.equal(await p.locator('link[rel=canonical],meta[property="og:url"],meta[property="og:image"],meta[name="twitter:image"]').count(), 0)
    }
    if (route === '/lab') {
      await p.locator('textarea').fill('const brandCheck = {demo:42}')
      assert.deepEqual(await meta(), initial)
      assert.equal(p.url(), base + '#/lab')
    }
  })
}

await test('icons-and-preview', async () => {
  const tab = await p.context().newPage()
  try {
    await tab.setViewportSize({ width: 628, height: 468 })
    const sizes = [['favicon', 16], ['favicon', 32], ['apple-touch-icon', 128], ['og-proto', 326]]
    const row = sizes.map(([file, w]) => '<img src="' + base + file + '.png" width="' + w + '">').join('')
    await tab.setContent('<style>body{margin:0}div{display:flex;height:234px;align-items:center;justify-content:space-evenly}</style><div>' + row + '</div><div style="background:#111620">' + row + '</div>')
    const actual = await tab.evaluate(() => Promise.all(Array.from(document.images, async (img) => {
      await img.decode()
      return [img.naturalWidth, img.naturalHeight]
    })))
    const expected = [[64,64],[64,64],[180,180],[1200,630]]
    assert.deepEqual(actual, [...expected, ...expected])
    await tab.screenshot({ path: out + '/' + engine + '-brand.png' })
    return actual
  } finally {
    await tab.close()
  }
})
await finish()
