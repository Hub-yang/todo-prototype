import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { p, go, l, click, txt, test, init, run, finish, settle } from './browser.mjs'
await init()
let fault = '',
  hits = 0
const stalled = new Set()
// 仅服务本轮独立构建，不对本机其他路径开放读取。
const server = createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (path !== '/' && !/^\/assets\/[a-zA-Z0-9_.-]+$/.test(path)) {
    res.writeHead(404).end()
    return
  }
  const wasm = path.endsWith('.wasm'),
    worker = path.includes('runner.worker-')
  const mime =
    path === '/'
      ? 'text/html'
      : wasm
        ? 'application/wasm'
        : path.endsWith('.css')
          ? 'text/css'
          : 'text/javascript'
  if (fault === 'csp' && path === '/') {
    res.setHeader('Content-Security-Policy', "worker-src 'none'")
    hits++
  }
  if (worker && fault === 'stall') {
    hits++
    stalled.add(res)
    return
  }
  if ((worker && fault === 'worker') || (wasm && fault === 'wasm')) {
    hits++
    res.writeHead(503).end()
    return
  }
  if (wasm && fault === 'mime') hits++
  res.setHeader('Content-Type', wasm && fault === 'mime' ? 'application/octet-stream' : mime)
  res.setHeader('Cache-Control', 'no-store')
  try {
    res.end(readFileSync(process.env.OUT + '/dist' + (path === '/' ? '/index.html' : path)))
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = 'http://127.0.0.1:' + server.address().port
const good = 'const a={x:11};const v=a.x'
for (const mode of ['csp', 'worker', 'wasm', 'mime', 'stall']) {
  await test(mode, async () => {
    const tab = await p.context().newPage()
    const errors = []
    const unexpected = []
    const allowed = {
      csp: /worker-src|Content.Security.Policy/i,
      worker: /Loading Worker.*blocked|status of 503/,
      wasm: /status of 503|^wasm streaming compile failed|^falling back to ArrayBuffer|^failed to asynchronously prepare wasm|^Aborted\(CompileError/,
      mime: /^wasm streaming compile failed|^falling back to ArrayBuffer/,
    }
    tab.on('pageerror', (e) => unexpected.push(e.message))
    tab.on('console', (m) => {
      if (!['error', 'warning'].includes(m.type())) return
      const list = fault && allowed[mode]?.test(m.text()) ? errors : unexpected
      list.push(m.text().slice(0, 160))
    })
    try {
      hits = 0
      fault = mode
      await tab.goto(origin + '/#/lab')
      const editor = tab.locator('textarea')
      await editor.fill(good)
      const t = Date.now()
      await tab.locator('[data-run]').click()
      await tab.locator('.diagnostic,[data-result]').first().waitFor({ timeout: 6500 })
      const ms = Date.now() - t
      const info = await tab.locator('.diagnostic,[data-result]').first().innerText()
      console.log(mode, ms, hits, info.slice(0, 110))
      assert.ok(hits > 0)
      if (mode === 'mime') assert.match(info, /命中.*11/)
      else assert.match(info, /引擎|失败|超时/)
      if (mode === 'stall') assert.ok(ms >= 3400 && ms < 6100)
      fault = ''
      // 恢复服务也要结束仍挂起的响应，浏览器可能合并相同 URL 的请求。
      for (const response of stalled) response.destroy()
      stalled.clear()
      await tab.waitForTimeout(180)
      if (mode === 'csp') {
        await tab.goto(origin + '/?normal=1#/lab')
        await editor.fill(good)
      }
      await tab.locator('[data-run]').click()
      await tab.locator('[data-result]').waitFor({ timeout: 6200 })
      assert.match(await tab.locator('[data-result]').innerText(), /11/)
      await tab.waitForTimeout(180)
      assert.deepEqual(unexpected, [])
      return { ms, info, errors }
    } catch (error) {
      console.log('故障页', mode, await tab.locator('.diagnostic').allInnerTexts())
      throw error
    } finally {
      fault = ''
      await tab.close()
    }
  })
}
server.closeAllConnections()
server.close()
await test('warm-cache-offline', async () => {
  await go('/examples/01')
  await go('/examples/04')
  await p.reload()
  await l('[data-query]').waitFor()
  await settle(350)
  await p.context().setOffline(true)
  try {
    await click('[data-query=after]')
    assert.match(await txt('[data-result]'), /new/)
    await click('[data-prev]')
    await click('[data-next]')
    await click('[data-probe]', 1550)
    assert.match(await txt('[data-result]'), /new/)
  } finally {
    await p.context().setOffline(false)
  }
  await go('/lab')
  await run(good)
})
await finish()
