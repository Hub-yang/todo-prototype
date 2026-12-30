import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const root = process.env.OUT
const build = createHash('sha256')
  .update(readFileSync(join(root, 'dist/index.html')))
  .digest('hex')
  .slice(0, 12)
const expected = {
  control: 1,
  teaching: 301,
  flows: 52,
  lab: 34,
  lifecycle: 7,
  limits: 28,
  environment: 6,
  screens: 90,
  interaction: 16,
  motion: 3,
  boundaries: 20,
  images: 2,
  'export-detail': 4,
  rapid: 2,
  input: 5,
  performance: 9,
  navigation: 7,
  stack: 15,
  'first-paint': 18,
  overviews: 12,
  soak: 68,
}
const summary = { build, expected, engines: {} }
for (const engine of ['chromium', 'firefox', 'webkit']) {
  const entry = (summary.engines[engine] = {
    count: 0,
    failed: [],
    console: {},
    verifiedPreloads: [],
    samples: [],
    performance: {},
    missing: [],
  })
  for (const [name, count] of Object.entries(expected)) {
    const prefix = join(root, engine + '-' + name)
    try {
      const { results, problems, version, expectedErrors } = JSON.parse(
        readFileSync(join(prefix, 'result.json'), 'utf8'),
      )
      const log = readFileSync(prefix + '.log', 'utf8').split('\n')
      if (results.length !== count || !log[0].endsWith(build) || (entry.version && entry.version !== version))
        throw Error('数量、构建或版本不匹配')
      entry.version = version
      entry.count += results.length
      for (const r of results) {
        if (!r.ok) entry.failed.push(name + '/' + r.id)
        else if (name === 'performance') entry.performance[r.id] = r.value
      }
      if (problems.length) entry.console[name] = problems.length
      for (const [label, record] of expectedErrors ?? [])
        if (label === '预加载已核验') entry.verifiedPreloads.push(record)
      if (name === 'soak') {
        entry.samples = log.filter((s) => s.startsWith('{"i":')).map((s) => JSON.parse(s))
        if (
          entry.samples.length !== 7 ||
          entry.samples.at(-1).ms < 1800000 ||
          entry.samples.at(-1).actions < 300
        )
          throw Error('长测证据不完整')
      }
      if (name === 'motion') {
        const frames = JSON.parse(readFileSync(join(prefix, 'sequence.json'), 'utf8'))
        entry.frames = frames.length
        if (!frames.length || frames.some((f) => !f.count || f.visible !== 'visible')) throw Error('画面缺失')
      }
    } catch (e) {
      entry.missing.push([name, e.message])
    }
  }
  console.log(
    engine,
    entry.count,
    'failed',
    entry.failed.length,
    'console',
    entry.console,
    'missing',
    entry.missing.map((m) => m[0]),
  )
  if (entry.failed.length || entry.missing.length || Object.keys(entry.console).length) process.exitCode = 1
}
writeFileSync(join(root, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
