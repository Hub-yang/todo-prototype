// 只在本地模拟替换入口和回退。两版本都使用各自的清单，只保留对方的哈希资源。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { siteHandler } from '../../../scripts/preview-release.mjs'

const { PREVIOUS, OUT, PW_ROOT } = process.env
const pw = createRequire(join(PW_ROOT, 'package.json'))('playwright')
const engine = process.argv[2]
function version(dir) {
  const { files } = JSON.parse(readFileSync(join(dir, 'release.json'), 'utf8'))
  const asset = prefix => {
    const names = Object.keys(files).filter(name => name.startsWith('assets/' + prefix) && name.endsWith('.js'))
    assert.equal(names.length, 1, prefix)
    return names[0]
  }
  return { files, lab: asset('lab-'), worker: asset('runner.worker-'), serve: siteHandler(dir) }
}
const a = version(PREVIOUS)
const b = version(OUT)
for (const name of Object.keys(a.files)) {
  if (name.startsWith('assets/') && b.files[name])
    assert.equal(a.files[name], b.files[name], '同名资源内容不同 ' + name)
}
assert.notEqual(a.files['index.html'], b.files['index.html'])
assert.notEqual(a.lab, b.lab, '需要包含不同实验模块的两个构建')
assert.notEqual(a.worker, b.worker, '需要包含不同 Worker 的两个构建')

let current = a
const retained = new Set()
const errors = []
const server = createServer((req, res) => {
  const name = req.url.slice(1).split('?')[0]
  const other = current === a ? b : a
  const previous = name.startsWith('assets/') && !current.files[name] && other.files[name]
  res.on('finish', () => {
    if (![200, 304].includes(res.statusCode)) errors.push([name, res.statusCode])
    if (previous && res.statusCode === 200) retained.add(name)
  })
  return (previous ? other : current).serve(req, res)
})
const browser = await pw[engine].launch({ headless: true, ...(engine === 'chromium' ? { channel: 'chrome' } : {}) })
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port + '/'
  const code = 'const protoLocalDraft = {x:42}; const obj = Object.create(protoLocalDraft); const v = obj.x'
  async function open(route, context) {
    const isolated = context ?? await browser.newContext({ locale: 'zh-CN' })
    const p = await isolated.newPage()
    p.setDefaultTimeout(10000)
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 180))
    })
    const res = await p.goto(base + '#' + route)
    assert.equal(res.headers().etag, '"' + current.files['index.html'] + '"')
    await p.locator(route === '/lab' ? 'textarea' : '[data-query]').first().waitFor()
    assert.equal(await p.evaluate(() => document.visibilityState), 'visible')
    return p
  }
  const lab = async () => {
    const p = await open('/lab')
    await p.fill('textarea', code)
    assert.equal(p.workers().length, 0)
    return p
  }
  async function run(p, expected) {
    assert.equal(await p.inputValue('textarea'), code)
    await p.click('[data-run]')
    await p.locator('[data-result]:has-text("42")').first().waitFor()
    assert.equal(p.workers().length, 1)
    assert.equal(p.workers()[0].url(), base + expected.worker)
    assert.ok(!p.url().includes('protoLocalDraft'))
  }
  async function continueUsing(version, example, draft) {
    await run(draft, version)
    await example.click('nav button:has-text("自由实验")')
    await example.fill('textarea', code)
    await run(example, version)
    assert.ok(retained.has(version.lab), version.lab)
    assert.ok(retained.has(version.worker), version.worker)
  }
  const route = '/examples/04?variant=base&step=3&q=before'
  const oldExample = await open(route)
  const oldDraft = await lab()
  current = b
  const newExample = await open(route, oldExample.context())
  const newDraft = await lab()
  await continueUsing(a, oldExample, oldDraft)
  current = a
  const rollback = await open('/lab', newExample.context())
  await rollback.fill('textarea', code)
  await run(rollback, a)
  await continueUsing(b, newExample, newDraft)
  current = b
  const restored = await open('/lab', rollback.context())
  await restored.fill('textarea', code)
  await run(restored, b)
  assert.deepEqual(errors, [])
  console.log(engine, browser.version(), 'A -> B -> A -> B OK', [...retained].sort())
} finally {
  await browser.close()
  server.close()
  server.closeAllConnections()
}
