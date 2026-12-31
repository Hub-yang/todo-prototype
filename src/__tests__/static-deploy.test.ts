// @vitest-environment node
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const origin = 'https://proto-js.personal-sample.dev'
const wasm = 'assets/engine-12345678.wasm'
let root: string
let output: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'proto-static-'))
  output = join(root, 'upload')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

interface Options {
  site?: string | null
  dirty?: boolean
  differentWasm?: boolean
  worker?: string
}

function candidate(id = 'aaaaaaaa', options: Options = {}) {
  const { site = origin, dirty = false, differentWasm, worker = `runner.worker-${id}.js` } = options
  const dir = join(root, id)
  mkdirSync(join(dir, 'dist/assets'), { recursive: true })
  const files: Record<string, string> = {}
  function add(name: string, data: string | Buffer) {
    writeFileSync(join(dir, 'dist', name), data)
    files[name] = createHash('sha256').update(data).digest('hex')
  }
  const meta = site
    ? `<link rel="canonical" href="${site}/">
       <meta property="og:url" content="${site}/">
       <meta property="og:image" content="${site}/og-proto.png">
       <meta name="twitter:image" content="${site}/og-proto.png">`
    : '<meta name="robots" content="noindex,nofollow">'
  add('index.html', readFileSync('index.html', 'utf8')
    .replace('/favicon.png', `data:image/png;base64,${readFileSync('public/favicon.png', 'base64')}`)
    .replace('</head>', `${meta}</head>`)
    .replace('/src/main.ts', `/assets/index-${id}.js`))
  add(`assets/index-${id}.js`, `import('./style-${id}.css'); new Worker('/assets/${worker}');`)
  add(`assets/style-${id}.css`, 'body {}')
  add(`assets/${worker}`, `new URL('/${wasm}', import.meta.url)`)
  // 第二个模块多一个自定义段，仍是合法的 WASM。
  add(wasm, Buffer.from(differentWasm ? '0061736d0100000000020178' : '0061736d01000000', 'hex'))
  add('third-party.txt', id)
  for (const name of ['favicon.png', 'apple-touch-icon.png', 'og-proto.png', 'worker-licenses.txt', 'phosphor-license.txt'])
    add(name, readFileSync(join('public', name)))
  writeFileSync(join(dir, 'release.json'), JSON.stringify({ commit: id.repeat(5), dirty, origin: site, files }))
  return dir
}

function prepare(dir: string, other?: string, site = origin) {
  return spawnSync(process.execPath, ['scripts/prepare-static.mjs', dir, output, ...(other ? [other] : [])], {
    encoding: 'utf8',
    env: { ...process.env, VITE_SITE_ORIGIN: site },
  })
}

function rejected(result: ReturnType<typeof prepare>, reason: string) {
  expect(result.status).toBe(1)
  expect(result.stderr).toContain(reason)
  expect(existsSync(output)).toBe(false)
}

describe('准备独立站点', () => {
  it('拒绝本地验收包，即使清单标明工作区干净', () => {
    rejected(prepare(candidate('aaaaaaaa', { site: null })), '站点地址')
  })

  it.each(['', 'http://learn.domain.dev', `${origin}/demo`])('拒绝缺失或不合法的正式源 %s', (site) => {
    rejected(prepare(candidate(), undefined, site), 'VITE_SITE_ORIGIN')
  })

  it('拒绝与指定地址不同的正式包', () => {
    rejected(prepare(candidate(), undefined, 'https://other.personal-sample.dev'), '站点地址')
  })

  it('保留与清单一致的 HTTPS 端口', () => {
    const site = `${origin}:8443`
    const result = prepare(candidate('aaaaaaaa', { site }), undefined, site)
    expect(result.status, result.stderr).toBe(0)
  })

  it.each(['runner.worker-12345678.css', 'runner.worker-extra-12345678.js'])('相同前缀的 %s 不能充当实验 Worker', (worker) => {
    rejected(prepare(candidate('aaaaaaaa', { worker })), '缺少 Worker')
  })

  it('拒绝含未提交修改的正式包', () => {
    rejected(prepare(candidate('aaaaaaaa', { dirty: true })), '干净提交')
  })

  it('拒绝混入 dist 的未登记文件', () => {
    const dir = candidate()
    writeFileSync(join(dir, 'dist/notes.md'), 'private')
    rejected(prepare(dir), '多余文件 notes.md')
  })

  it('校验目录内容与清单摘要', () => {
    const dir = candidate()
    writeFileSync(join(dir, 'dist/third-party.txt'), 'changed')
    rejected(prepare(dir), 'SHA-256')
  })

  it('兼容版本也必须来自同站、干净且完整的正式包', () => {
    const dir = candidate()
    rejected(prepare(dir, candidate('bbbbbbbb', { site: 'https://else.domain.dev' })), '站点地址')
    rejected(prepare(dir, candidate('cccccccc', { dirty: true })), '干净提交')
    const old = candidate('dddddddd')
    writeFileSync(join(old, 'dist/assets/style-dddddddd.css'), 'changed')
    rejected(prepare(dir, old), 'SHA-256')
  })

  it('同名资源内容不同时在落盘前拒绝合并', () => {
    rejected(prepare(candidate(), candidate('bbbbbbbb', { differentWasm: true })), wasm)
  })

  it('禁止把新目录放在任一原包内部，包括经由软链接进入的目录', () => {
    const dir = candidate()
    const old = candidate('bbbbbbbb')
    symlinkSync(join(old, 'dist'), join(root, 'alias'), 'dir')
    output = join(root, 'alias', 'staged')
    rejected(prepare(dir, old), '候选目录')
    output = join(dir, 'staged')
    rejected(prepare(dir), '候选目录')
  })

  it('根据实际文件系统区分大小写别名与独立目录', () => {
    const dir = candidate('aaaaaaaa')
    const upper = join(root, 'AAAAAAAA')
    const sameDirectory = existsSync(upper)
    if (!sameDirectory)
      mkdirSync(upper)
    output = join(upper, 'staged')
    const result = prepare(dir)
    if (sameDirectory)
      rejected(result, '候选目录')
    else
      expect(result.status, result.stderr).toBe(0)
    expect(existsSync(join(dir, 'staged'))).toBe(false)
  })

  it('软链接后跟上级路径时，保护的目录必须与读取的候选目录一致', () => {
    const dir = candidate()
    mkdirSync(join(root, 'other', 'nested'), { recursive: true })
    mkdirSync(join(root, 'other', 'aaaaaaaa'))
    const link = join(root, 'alias')
    symlinkSync(join(root, 'other', 'nested'), link, 'dir')
    output = join(dir, 'staged')
    rejected(prepare(`${link}/../aaaaaaaa`), '候选目录')
  })

  it('目标已存在时保留原内容', () => {
    mkdirSync(output)
    writeFileSync(join(output, 'keep'), 'original')
    const result = prepare(candidate())
    expect(result.status).toBe(1)
    expect(readdirSync(output)).toEqual(['keep'])
    expect(readFileSync(join(output, 'keep'), 'utf8')).toBe('original')
  })

  it('首次仅复制清单内的站点文件，修改副本不会影响原包', () => {
    const dir = candidate()
    writeFileSync(join(dir, '.env'), 'private')
    writeFileSync(join(dir, 'preview.mjs'), 'local')
    const result = prepare(dir)
    expect(result.status, result.stderr).toBe(0)
    const source = join(dir, 'dist')
    const names = readdirSync(source, { recursive: true, encoding: 'utf8' })
    expect(readdirSync(output, { recursive: true, encoding: 'utf8' }).sort()).toEqual(names.sort())
    for (const name of names.filter(name => name !== 'assets'))
      expect(readFileSync(join(output, name)).equals(readFileSync(join(source, name))), name).toBe(true)
    writeFileSync(join(output, 'third-party.txt'), 'modified')
    expect(readFileSync(join(source, 'third-party.txt'), 'utf8')).toBe('aaaaaaaa')
    expect(existsSync(join(source, '_headers'))).toBe(false)
  })

  it('双向切换只替换入口和固定文件，保留两版指纹文件并对相同内容去重', () => {
    const a = candidate()
    const b = candidate('bbbbbbbb')
    for (const [main, other] of [[a, b], [b, a]]) {
      output = join(root, main === a ? 'transition' : 'next')
      const result = prepare(main, other)
      expect(result.status, result.stderr).toBe(0)
      for (const name of ['index.html', 'third-party.txt'])
        expect(readFileSync(join(output, name), 'utf8')).toBe(readFileSync(join(main, 'dist', name), 'utf8'))
      expect(readdirSync(join(output, 'assets')).sort()).toEqual([
        'engine-12345678.wasm',
        'index-aaaaaaaa.js',
        'index-bbbbbbbb.js',
        'runner.worker-aaaaaaaa.js',
        'runner.worker-bbbbbbbb.js',
        'style-aaaaaaaa.css',
        'style-bbbbbbbb.css',
      ])
    }
  })
})
