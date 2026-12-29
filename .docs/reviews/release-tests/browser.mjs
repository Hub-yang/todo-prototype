import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const { PW_ROOT, PORT, OUT } = process.env
const pw = createRequire(PW_ROOT + '/package.json')('playwright')
export const engine = process.argv[2],
  name = process.argv[1].split('/').at(-1).split('.')[0]
export const out = OUT + '/' + engine + '-' + name,
  base = 'http://127.0.0.1:' + PORT + '/'
mkdirSync(out, { recursive: true })
const build = readFileSync(OUT + '/dist/index.html', 'utf8')
const browser = await pw[engine].launch({
  headless: true,
  ...(engine === 'chromium' ? { channel: 'chrome' } : {}),
})
const context = await browser.newContext({
  viewport: { width: 1366, height: 820 },
  locale: 'zh-CN',
  hasTouch: true,
})
export const p = await context.newPage()
p.setDefaultTimeout(6500)
p.setDefaultNavigationTimeout(16000)
const preloadChecks = []
const problems = [],
  results = []
export const expectedErrors = []
let fault = false
export function expectFault(value) {
  fault = value
}
p.on('pageerror', (e) => problems.push([p.url(), e.message]))
p.on('console', (m) => {
  // WebKit 在重载后可能报告已被当前案例实际使用的预加载模块。只核实这条具体提示。
  const match =
    engine === 'webkit' &&
    m.type() === 'warning' &&
    m
      .text()
      .match(
        /^The resource (\S+\/assets\/(?:_id_|TraceBoard|_plugin-vue_export-helper|WorkbenchNav)-[\w-]+\.js) was preloaded using link preload but not used within a few seconds/,
      )
  if (match && match[1].startsWith(base) && p.url().includes('#/examples/')) {
    preloadChecks.push(
      p
        .evaluate((url) => {
          const resources = performance.getEntriesByName(url)
          return {
            url,
            route: location.hash,
            links: [...document.querySelectorAll('link[rel="modulepreload"]')].filter(
              (link) => link.href === url,
            ).length,
            graph:
              !!document.querySelector('main.observed [data-query]') &&
              !!document.querySelector('.vue-flow [data-node]'),
            requests: resources.map((e) => ({
              type: e.initiatorType,
              status: e.responseStatus,
              end: e.responseEnd,
              bytes: e.transferSize,
              body: e.encodedBodySize,
            })),
          }
        }, match[1])
        .then((evidence) => {
          console.log('模块预加载核验', JSON.stringify(evidence))
          const [preloaded, used] = evidence.requests
          // 重验证可单独产生记录，必须看到同 URL 的脚本消费记录，且无第二次正文下载。
          const reused =
            evidence.requests.length === 2 &&
            preloaded.type === 'link' &&
            used.type === 'script' &&
            preloaded.end > 0 &&
            used.end >= preloaded.end &&
            used.body === 0 &&
            used.bytes <= 300
          if (evidence.links !== 1 || !evidence.graph || !reused) problems.push(['未证实模块加载', evidence])
          else expectedErrors.push(['预加载已核验', evidence])
        })
        .catch((e) => problems.push(['预加载核验失败', e.message])),
    )
    return
  }
  if (['error', 'warning'].includes(m.type()))
    (fault ? expectedErrors : problems).push([p.url(), m.type(), m.text().slice(0, 200)])
})
p.on('crash', () => problems.push(['crash']))
p.on('dialog', (d) => d.dismiss())
export const sleep = (ms) => p.waitForTimeout(ms)
export async function settle(ms = 50) {
  await sleep(ms)
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(1)))),
  )
}
export async function go(route) {
  if (p.url() !== base + '#' + route) await p.goto(base + '#' + route)
  await p
    .locator(
      route === '/lab'
        ? 'nav button:has-text("自由实验")[aria-pressed=true]'
        : route.startsWith('/examples/')
          ? '[data-query]'
          : 'main.px-screen',
    )
    .first()
    .waitFor({ state: 'attached' })
  await settle(240)
}
export const l = (s) => p.locator(s).first()
export const txt = (s) => l(s).innerText()
export const click = async (s, ms) => {
  await l(s).click()
  await settle(ms)
}
export const size = async (width, height) => {
  await p.setViewportSize({ width, height })
  await settle(250)
}
export const shot = (file) => p.screenshot({ path: out + '/' + file + '.png', timeout: 4500 })
export async function run(source, fail = false) {
  await p.fill('textarea', source)
  await click('[data-run]', 25)
  if (p.viewportSize().width <= 710 && !fail) await p.locator('.drawer').waitFor({ state: 'hidden' })
  else await l('[data-run]:text("运行")').waitFor()
  await settle()
  const message = await p.locator('.diagnostic').allTextContents()
  assert.equal(message.length, fail ? 1 : 0, message.join() || '未出现诊断')
  return message.join()
}
export async function test(id, fn) {
  const start = Date.now()
  try {
    const value = await fn()
    results.push({ id, ok: true, value, ms: Date.now() - start })
  } catch (e) {
    const detail = String(e.stack || e).slice(0, 760)
    results.push({ id, ok: false, detail, url: p.url() })
    console.log('FAIL', id, detail.slice(0, 290))
    await shot('fail-' + id.replace(/[^a-z0-9_-]/gi, '_')).catch(() => {})
  }
}
export async function init() {
  console.log(engine, browser.version(), name, createHash('sha256').update(build).digest('hex').slice(0, 12))
  await go('/examples/01?step=5&q=x')
  assert.equal(await (await p.request.get(base)).text(), build)
  assert.equal(await p.evaluate(() => document.visibilityState), 'visible')
  const path = () => p.locator('.path-step code').allInnerTexts()
  assert.deepEqual(await path(), ['obj', 'base'])
  await settle(100)
  assert.deepEqual(await path(), ['obj', 'base'])
  await click('[data-query=y]')
  assert.deepEqual(await path(), ['obj'])
}
export async function finish() {
  await Promise.all(preloadChecks)
  const fails = results.filter((r) => !r.ok).length
  console.log('TOTAL', results.length, 'FAIL', fails, 'CONSOLE', problems.length, problems.slice(0, 2))
  writeFileSync(
    out + '/result.json',
    JSON.stringify({ engine, version: browser.version(), results, problems, expectedErrors }, null, 2),
  )
  await browser.close()
  if (fails || problems.length) process.exitCode = 1
}
