// 单独随本地验收包分发。只服务已校验的静态文件，不需要安装项目依赖。
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import process from 'node:process'

const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  wasm: 'application/wasm',
  png: 'image/png',
  txt: 'text/plain; charset=utf-8',
}
const documentPolicy = [
  'default-src \'none\'',
  'base-uri \'none\'',
  'frame-ancestors \'none\'',
  'form-action \'none\'',
  'script-src \'self\'',
  'worker-src \'self\'',
  'connect-src \'self\'',
  'img-src \'self\' data: blob:',
  'style-src \'self\' \'unsafe-inline\'',
  'font-src \'self\' data:',
].join('; ')
const workerPolicy = 'default-src \'none\'; script-src \'self\' \'wasm-unsafe-eval\'; connect-src \'self\'; worker-src \'none\''

export function isExperimentWorker(name) {
  return /^assets\/runner\.worker-[\w-]{8}\.js$/.test(name)
}

// 预览和托管共用文件策略。收录和条件请求由各自的服务层处理。
export function assetHeaders(name) {
  const type = mime[name.split('.').pop()]
  assert.ok(/^(?:assets\/)?[\w.-]+$/.test(name) && typeof type === 'string', '文件名或格式无效')
  return {
    'Content-Type': type,
    'Content-Security-Policy': isExperimentWorker(name) ? workerPolicy : documentPolicy,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': name.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  }
}

export function siteHandler(directory) {
  const { files } = JSON.parse(readFileSync(join(directory, 'release.json'), 'utf8'))
  const routes = new Map()
  for (const [name, hash] of Object.entries(files)) {
    const headers = assetHeaders(name)
    const data = readFileSync(join(directory, 'dist', name))
    assert.equal(createHash('sha256').update(data).digest('hex'), hash, `文件已改变，停止预览 ${name}`)
    headers['X-Robots-Tag'] = 'noindex, nofollow'
    headers.ETag = `"${hash}"`
    routes.set(`/${name}`, { data, headers })
  }
  assert.ok(routes.has('/index.html'), '缺少入口')
  return (req, res) => {
    const path = req.url.split('?')[0]
    const file = routes.get(path === '/' ? '/index.html' : path)
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return res.writeHead(405, { 'Allow': 'GET, HEAD', 'Cache-Control': 'no-store' }).end()
    if (!file)
      return res.writeHead(404, { 'Cache-Control': 'no-store' }).end()
    if (req.headers['if-none-match'] === file.headers.ETag)
      return res.writeHead(304, file.headers).end()
    res.writeHead(200, file.headers).end(req.method === 'HEAD' ? undefined : file.data)
  }
}

assert.equal(typeof import.meta.main, 'boolean', '当前 Node 不支持入口判断，请使用 Node.js 26 进行本地预览')
if (import.meta.main) {
  const [directory = import.meta.dirname, port = '4173', host = '127.0.0.1'] = process.argv.slice(2)
  const server = createServer(siteHandler(directory))
  server.listen(Number(port), host, () => {
    console.log(`Proto 本地验收 http://${host}:${server.address().port}/  ·  Ctrl+C 退出`)
  })
}
