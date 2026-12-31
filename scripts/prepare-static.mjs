import assert from 'node:assert/strict'
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import process from 'node:process'
import { verify } from './check-release.mjs'
import { siteOrigin } from './site.ts'

const [source, target, other, ...extra] = process.argv.slice(2)
assert.ok(source && target && other !== '' && !extra.length, '用法：pnpm release:prepare <候选目录> <新上传目录> [兼容资源来源目录]')
const origin = siteOrigin(process.env.VITE_SITE_ORIGIN ?? '')
const path = resolve(target)
// macOS 上普通 realpathSync 会保留输入的大小写，原生解析才能识别同一目录的别名。
const output = join(realpathSync.native(dirname(path)), basename(path))

function readCandidate(dir) {
  // 与制包入口一致，先折叠 ..，再用同一真实路径做边界检查和读取。
  const root = realpathSync.native(resolve(dir))
  assert.ok(output !== root && !output.startsWith(root + sep), '上传目录不能放在候选目录内')
  return verify(root, origin)
}

const files = readCandidate(source)
if (other) {
  for (const [name, bytes] of readCandidate(other)) {
    if (!name.startsWith('assets/'))
      continue
    const current = files.get(name)
    assert.ok(!current || current.equals(bytes), `同名指纹资源内容冲突 ${name}`)
    files.set(name, bytes)
  }
}

// 新建失败时绝不能把已有目录当作本次的半成品清理。
mkdirSync(output)
try {
  mkdirSync(join(output, 'assets'))
  for (const [name, bytes] of files)
    writeFileSync(join(output, name), bytes, { flag: 'wx' })
}
catch (error) {
  rmSync(output, { recursive: true, force: true })
  throw error
}
console.log(`本地上传目录已准备 · ${files.size} 个文件 · ${output}`)
