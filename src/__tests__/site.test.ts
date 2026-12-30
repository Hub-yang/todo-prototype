import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { siteOrigin } from '../../scripts/site'

describe('发布入口', () => {
  it('首个 HTML 响应包含完整中文介绍和站点级分享信息', () => {
    const html = readFileSync('index.html', 'utf8')
    const doc = new DOMParser().parseFromString(html, 'text/html')
    expect(doc.title).toBe('Proto · JavaScript 原型链可视化')
    const description = '用八个案例学习 JavaScript 原型链，或粘贴同步代码生成对象关系图，逐步查看属性查找路径。'
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(description)
    expect(doc.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(doc.title)
    expect(doc.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(description)
    expect(doc.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary_large_image')
    expect(doc.querySelector('link[rel="icon"]')?.getAttribute('href')).toBe('/favicon.png')
    expect(doc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe('/apple-touch-icon.png')
  })

  it.each([
    ['favicon', 64, 64],
    ['apple-touch-icon', 180, 180],
    ['og-proto', 1200, 630],
  ] as const)('%s 采用约定的 PNG 尺寸', (name, width, height) => {
    const bytes = readFileSync(`public/${name}.png`)
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([width, height])
  })
})

describe('正式站点地址', () => {
  it('只接受已指定的 HTTPS 站点根地址', () => {
    expect(siteOrigin('https://Proto.domain.dev/')).toBe('https://proto.domain.dev')
    expect(siteOrigin('https://proto.domain.dev:443')).toBe('https://proto.domain.dev')
  })

  it.each([
    '',
    'http://proto.domain.dev',
    'https://localhost:1234',
    'https://demo.test',
    'https://127.0.0.1',
    'https://example.org',
    'https://proto.example.com',
    'https://a:b@proto.domain.dev',
    'https://proto.domain.dev/?',
    'https://proto.domain.dev/#/lab',
    'https://proto.domain.dev/child',
    'https://proto.domain.dev/foo/..',
    'https://proto.domain.dev//',
    'https://proto.domain.dev:0',
  ])('拒绝错误或占位地址 %s', (value) => {
    expect(() => siteOrigin(value)).toThrow(/VITE_SITE_ORIGIN/)
  })
})

it('单独保留 Worker 内 Babel、QuickJS 和 WASM 的许可', () => {
  const bundled = readFileSync('public/worker-licenses.txt', 'utf8')
  for (const name of ['@babel/parser', 'quickjs-emscripten-core', '@jitl/quickjs-wasmfile-release-sync']) {
    expect(bundled).toContain(readFileSync(`node_modules/${name}/LICENSE`, 'utf8').trim())
  }
})
