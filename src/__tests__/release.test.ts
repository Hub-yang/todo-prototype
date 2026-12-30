// @vitest-environment node
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it } from 'vitest'

let dir: string
const entry = 'assets/index-12345678.js'
const next = 'assets/lab-12345678.js'
const worker = 'assets/runner.worker-12345678.js'
const wasm = 'assets/emscripten-module-12345678.wasm'
const origin = 'https://learn.domain.dev'

function fixture() {
  const source = readFileSync('index.html', 'utf8')
    .replace('/favicon.png', `data:image/png;base64,${readFileSync('public/favicon.png', 'base64')}`)
  return new Map<string, string | Buffer>([
    ['index.html', source.replace('</head>', '<meta name="robots" content="noindex,nofollow"></head>').replace('/src/main.ts', `/${entry}`)],
    [entry, `import('./lab-12345678.js');new Worker('/${worker}')`],
    [next, 'export default true'],
    [worker, `new URL('/${wasm}',import.meta.url)`],
    [wasm, Buffer.from('0061736d01000000', 'hex')],
    ['third-party.txt', 'Licenses'],
    ...['phosphor-license.txt', 'worker-licenses.txt', 'favicon.png', 'apple-touch-icon.png', 'og-proto.png']
      .map(name => [name, readFileSync(`public/${name}`)] as [string, Buffer]),
  ])
}

function check(files: ReturnType<typeof fixture>, expectedOrigin = '', corrupt = false) {
  dir = mkdtempSync(join(tmpdir(), 'proto-check-'))
  const hashes: Record<string, string> = {}
  for (const [name, data] of files) {
    const file = join(dir, 'dist', name)
    mkdirSync(join(file, '..'), { recursive: true })
    writeFileSync(file, data)
    hashes[name] = createHash('sha256').update(data).digest('hex')
  }
  if (corrupt)
    hashes[entry] = '0'.repeat(64)
  writeFileSync(join(dir, 'release.json'), JSON.stringify({
    commit: '1'.repeat(40),
    dirty: false,
    origin: expectedOrigin || null,
    files: hashes,
  }))
  return spawnSync(process.execPath, ['scripts/check-release.mjs', dir], {
    encoding: 'utf8',
    env: { ...process.env, VITE_SITE_ORIGIN: expectedOrigin },
  })
}

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('制包验收', () => {
  it('接受具备懒加载、Worker、WASM 及完整摘要的本地包', () => {
    const result = check(fixture())
    expect(result.status, result.stderr).toBe(0)
  })

  it.each(['index.html', next, worker, wasm, 'og-proto.png'])('即使清单同步删除，也能检出缺失的 %s', (name) => {
    const files = fixture()
    files.delete(name)
    const result = check(files)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(name)
  })

  it.each(['src/main.ts', '.env', 'assets/index-12345678.js.map', 'assets/old-12345678.js', 'notes.md'])('拦截多余产物 %s', (name) => {
    const result = check(fixture().set(name, 'extra'))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(name)
  })

  it('图标内嵌后才能避免离线步进重新发出标签图标请求', () => {
    const files = fixture()
    const html = String(files.get('index.html')).replace(/data:image\/png;base64,[^"]+/, '/favicon.png')
    const result = check(files.set('index.html', html))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('favicon.png')
  })

  it('拦截正文与摘要不一致', () => {
    const result = check(fixture(), '', true)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('SHA-256')
  })

  it('拦截错误响应伪装的 WASM', () => {
    const result = check(fixture().set(wasm, '<html></html>'))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('WASM')
  })

  it.each(['', '<link rel="canonical" href="https://old.domain.dev/">', '<title>旧站点</title>'])('核对正式地址、分享图和重复标签 %s', (extra) => {
    const files = fixture()
    const html = String(files.get('index.html')).replace('<meta name="robots" content="noindex,nofollow">', `
      <link rel="canonical" href="${origin}/">
      <meta property="og:url" content="${origin}/">
      <meta property="og:image" content="${origin}/og-proto.png">
      <meta name="twitter:image" content="${origin}/og-proto.png">
      ${extra}
    `)
    const result = check(files.set('index.html', html), origin)
    expect(result.status, result.stderr).toBe(extra ? 1 : 0)
  })

  it('不能把预发布的分享图写入本地验收包', () => {
    const files = fixture()
    const html = String(files.get('index.html')).replace('</head>', '<meta name="twitter:image" content="https://old.domain.dev/a.png"></head>')
    const result = check(files.set('index.html', html))
    expect(result.status).toBe(1)
  })

  it('拦截错误站点或冒充正式构建的本地包', () => {
    const result = check(fixture(), origin)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('站点')
  })
})
