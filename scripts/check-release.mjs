import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import process from 'node:process'
import { isExperimentWorker } from './preview-release.mjs'
import { siteOrigin } from './site.ts'

const images = new Map([
  ['favicon.png', [64, 64]],
  ['apple-touch-icon.png', [180, 180]],
  ['og-proto.png', [1200, 630]],
])
const required = ['index.html', ...images.keys(), 'third-party.txt', 'phosphor-license.txt', 'worker-licenses.txt']

function checkHead(html, origin, icon) {
  const once = text => assert.equal(html.split(text).length, 2, `站点入口缺少或重复 ${text}`)
  once('<title>')
  once('<title>Proto · JavaScript 原型链可视化</title>')
  once('name="description"')
  assert.ok(html.includes(`href="data:image/png;base64,${icon}"`), 'favicon.png 未正确内嵌')
  once('href="/apple-touch-icon.png"')
  assert.doesNotMatch(html, /%VITE_\w+%|\/src\/main\.ts/)
  if (!origin) {
    once('name="robots" content="noindex,nofollow"')
    assert.doesNotMatch(html, /rel="canonical"|property="og:(?:url|image)"|name="twitter:image"/)
    return
  }
  assert.doesNotMatch(html, /noindex/, '站点仍为本地模式')
  for (const key of ['rel="canonical"', 'property="og:url"', 'property="og:image"', 'name="twitter:image"'])
    once(key)
  once(`rel="canonical" href="${origin}/"`)
  once(`property="og:url" content="${origin}/"`)
  once(`property="og:image" content="${origin}/og-proto.png"`)
  once(`name="twitter:image" content="${origin}/og-proto.png"`)
}

// 只接受当前 Vite 根路径输出。引用关系从实际文件重建，不盲信随包清单。
function readSite(root, origin) {
  assert.ok(lstatSync(root).isDirectory(), 'dist 必须为真实目录')
  const files = new Map()
  // 优先定位混入的具体文件，再报告多余目录。
  for (const item of readdirSync(root, { recursive: true, withFileTypes: true }).reverse()) {
    const file = join(item.parentPath, item.name)
    const name = relative(root, file).split(sep).join('/')
    if (item.isDirectory() && name === 'assets')
      continue
    assert.ok(item.isFile() && (required.includes(name) || /^assets\/[\w.-]+-[\w-]{8}\.(?:css|js|wasm)$/.test(name)), `多余文件 ${name}`)
    const bytes = readFileSync(file)
    assert.ok(bytes.length, `空文件 ${name}`)
    files.set(name, bytes)
  }
  for (const name of required)
    assert.ok(files.has(name), `缺少 ${name}`)
  for (const [name, [w, h]] of images) {
    const bytes = files.get(name)
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name)
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [w, h], name)
  }
  checkHead(files.get('index.html').toString(), origin, files.get('favicon.png').toString('base64'))
  const reachable = new Set(['index.html'])
  for (const name of reachable) {
    const bytes = files.get(name)
    assert.ok(bytes, `缺少引用的文件 ${name}`)
    if (name.endsWith('.wasm')) {
      assert.ok(WebAssembly.validate(bytes), `无效 WASM ${name}`)
      continue
    }
    const refs = bytes.toString().matchAll(/(?:\/?assets\/|\.\/)([\w.-]+-[\w-]{8}\.(?:css|js|wasm))\b/g)
    for (const [, file] of refs)
      reachable.add(`assets/${file}`)
  }
  const hashes = {}
  for (const name of [...files.keys()].sort()) {
    assert.ok(required.includes(name) || reachable.has(name), `未引用的文件 ${name}`)
    hashes[name] = createHash('sha256').update(files.get(name)).digest('hex')
  }
  assert.ok([...reachable].some(isExperimentWorker), '缺少 Worker')
  assert.ok([...reachable].some(name => name.endsWith('.wasm')), '缺少 WASM')
  return { files, hashes }
}

export function inspect(root, origin) {
  return readSite(root, origin).hashes
}

export function verify(directory, origin) {
  const manifest = JSON.parse(readFileSync(join(directory, 'release.json'), 'utf8'))
  assert.equal(manifest.origin, origin, '站点地址与制包目标不符')
  assert.match(manifest.commit, /^[a-f0-9]{40}$/)
  assert.equal(typeof manifest.dirty, 'boolean')
  if (origin)
    assert.equal(manifest.dirty, false, '正式包必须来自干净提交')
  const { files, hashes } = readSite(join(directory, 'dist'), origin)
  assert.deepEqual(hashes, manifest.files, 'SHA-256 文件校验未通过')
  console.log(`校验通过 · ${origin ?? '本地验收'} · ${files.size} 个文件 · ${hashes['index.html'].slice(0, 12)}`)
  // 后续只写出这次验过的字节，避免校验后再次读盘拿到不同的文件。
  return files
}

assert.equal(typeof import.meta.main, 'boolean', '当前 Node 不支持入口判断，请使用 Node.js 26 进行制包校验')
if (import.meta.main) {
  const value = process.env.VITE_SITE_ORIGIN
  verify(process.argv[2], value ? siteOrigin(value) : null)
}
