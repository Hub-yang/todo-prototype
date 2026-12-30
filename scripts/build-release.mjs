import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { build } from 'vite'
import { inspect, verify } from './check-release.mjs'
import { siteOrigin } from './site.ts'

const [mode, target, ...extra] = process.argv.slice(2)
assert.ok(['--local', '--production'].includes(mode) && target && !extra.length, '请指定一个全新的候选目录')
const origin = mode === '--local' ? null : siteOrigin(process.env.VITE_SITE_ORIGIN ?? '')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const commit = git('rev-parse', 'HEAD')
const dirty = !!git('status', '--porcelain')
if (origin)
  assert.ok(!dirty, '正式包必须来自干净提交')

// 即使本机另有 .env 配置，本地验收也不能带入正式地址。
process.env.VITE_SITE_ORIGIN = origin ?? ''
const output = resolve(target)
assert.ok(mkdirSync(output, { recursive: true }), '目标已存在，请换一个新目录')
const root = join(output, 'dist')
await build({ build: { outDir: root, emptyOutDir: false } })
const files = inspect(root, origin)
const manifest = { commit, dirty, origin, files }
writeFileSync(join(output, 'release.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' })
verify(output, origin)
