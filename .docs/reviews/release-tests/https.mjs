import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createHash, X509Certificate } from 'node:crypto'
import { join } from 'node:path'
import { createServer } from 'node:https'
import assert from 'node:assert/strict'
import { siteHandler } from '../../../scripts/preview-release.mjs'

const { PW_ROOT, OUT, CERT, KEY } = process.env
const pw = createRequire(join(PW_ROOT, 'package.json'))('playwright')
const engine = process.argv[2]
const served = []
const serve = siteHandler(OUT)
const cert = readFileSync(CERT)
const server = createServer({ cert, key: readFileSync(KEY) }, (req, res) => {
  res.on('finish', () => served.push([req.url, res.statusCode]))
  serve(req, res)
})
// 无痕 WebKit 和忽略任意证书错误的 Chrome 不代表正常的热缓存。
const spki = new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' })
const pin = createHash('sha256').update(spki).digest('base64')
const profile = mkdtempSync(join(OUT, 'tls-profile-'))
let context
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'https://127.0.0.1:' + server.address().port + '/'
  // 只在本次独立无头进程内使用回环自签证书，不修改系统证书库。
  context = await pw[engine].launchPersistentContext(profile, {
    headless: true,
    locale: 'zh-CN',
    ...(engine === 'chromium'
      ? { channel: 'chrome', args: ['--ignore-certificate-errors-spki-list=' + pin] }
      : { ignoreHTTPSErrors: true }),
  })
  const p = context.pages()[0] ?? await context.newPage()
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => { if (['warning', 'error'].includes(m.type())) errors.push([m.text().slice(0, 200), m.location().url]) })
  p.on('request', req => { if (/^https?:/.test(req.url()) && !req.url().startsWith(base)) errors.push(req.url()) })
  p.setDefaultTimeout(9000)
  await p.goto(base + '#/examples/04?variant=base&step=3&q=before')
  await p.locator('[data-query]').first().waitFor()
  assert.equal(await p.evaluate(() => window.isSecureContext && document.visibilityState === 'visible'), true)
  await p.locator('nav button:has-text("自由实验")').click()
  const input = p.locator('textarea')
  const run = p.locator('[data-run]')
  const ok = async () => {
    await input.fill('const base={x:42};const protoLocalMarker=Object.create(base);const v=protoLocalMarker.x')
    await run.click()
    await p.locator('[data-result]:has-text("42")').first().waitFor()
  }
  await ok()
  await input.fill('while(true){}')
  await run.click()
  await p.locator('[data-run]:has-text("停止")').click()
  await p.locator('.diagnostic:has-text("停止")').waitFor()
  await ok()
  await p.locator('[aria-label="导出图片"]').click()
  await p.locator('dialog a[download]').waitFor({ timeout: 15000 })
  await p.keyboard.press('Escape')
  assert.ok(!p.url().includes('protoLocalMarker'))
  const fetched = suffix => served.filter(([path, status]) => path.endsWith(suffix) && status === 200).length
  assert.ok(served.some(([path]) => path.startsWith('/assets/runner.worker-')))
  assert.equal(fetched('.wasm'), 1, '停止并恢复应复用 WASM')
  await p.goto(base + '#/examples/01')
  await p.locator('[data-query]').first().waitFor()
  await p.reload()
  await p.locator('[data-query]').first().waitFor()
  await p.locator('nav button:has-text("自由实验")').click()
  await ok()
  await p.waitForTimeout(390)
  assert.deepEqual(errors, [])
  assert.equal(fetched('.wasm'), 1, '复访不应再次传输 WASM 正文')
  assert.ok(served.every(([url, status]) => [200, 304].includes(status) && !url.includes('protoLocalMarker')))
  console.log(engine, context.browser().version(), 'HTTPS OK', {
    requests: served.length,
    wasm: fetched('.wasm'),
    revalidated: served.filter(([, status]) => status === 304).length,
  })
} finally {
  await context?.close()
  server.close()
  server.closeAllConnections()
  rmSync(profile, { recursive: true, force: true })
}
