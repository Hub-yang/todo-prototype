// 只向本地候选包发送正常静态请求。生产站点不得使用这个探针。
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const base = 'http://127.0.0.1:' + Number(process.env.PORT)
const { files } = JSON.parse(readFileSync(join(process.env.OUT, 'release.json'), 'utf8'))
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', wasm: 'application/wasm', txt: 'text/plain' }
let count = 0
for (const [name, hash] of Object.entries(files)) {
  const path = name === 'index.html' ? '/' : '/' + name
  const res = await fetch(base + path)
  assert.equal(res.status, 200, name)
  const headers = res.headers
  assert.equal(headers.get('content-type')?.split(';')[0], mime[name.split('.').pop()], name)
  assert.equal(createHash('sha256').update(new Uint8Array(await res.arrayBuffer())).digest('hex'), hash, name)
  assert.equal(headers.get('x-content-type-options'), 'nosniff', name)
  assert.match(headers.get('x-robots-tag'), /noindex/)
  const csp = headers.get('content-security-policy')
  if (name === 'index.html') {
    assert.match(csp, /worker-src 'self'/)
    assert.match(csp, /script-src 'self';/)
    assert.doesNotMatch(csp, /unsafe-eval/)
  }
  if (name.startsWith('assets/runner.worker-')) {
    assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/)
    assert.match(csp, /connect-src 'self'/)
    assert.doesNotMatch(csp, /'unsafe-eval'/)
  }
  assert.match(headers.get('cache-control'), name.startsWith('assets/') ? /immutable/ : /no-cache/)
  assert.ok(headers.get('etag'))
  const again = await fetch(base + path, { headers: { 'If-None-Match': headers.get('etag') } })
  assert.equal(again.status, 304, name)
  assert.equal((await again.arrayBuffer()).byteLength, 0)
  count++
}
for (const path of ['/release.json','/assets/missing.js','/assets/missing.wasm','/unlisted.html']) {
  const missing = await fetch(base + path, { headers: { accept: 'text/html' } })
  assert.equal(missing.status, 404, path)
  assert.equal(missing.headers.get('cache-control'), 'no-store')
}
console.log(count, 'files, MIME, CSP, checksums, cache validators and 4 missing resources OK')
