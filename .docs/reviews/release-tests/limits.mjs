import assert from 'node:assert/strict'
import { init, p, l, run, click, txt, test, go, finish, settle, base } from './browser.mjs'
await init()
await go('/lab')
const good = 'const a={x:42};const v=a.x'
async function recovery() {
  await run(good)
  assert.match(await txt('[data-result]'), /42/)
  assert.ok(await l('[aria-label=导出图片]').isEnabled())
}
await recovery()
const marker = 'protoReleaseTestK97'
const requests = []
p.on('request', (r) => requests.push([r.url(), r.postData()]))
await test('guest-api', async () => {
  await run(
    'const v=[typeof document,typeof window,typeof fetch,typeof localStorage,typeof XMLHttpRequest,typeof postMessage].join(",")',
  )
  assert.ok((await txt('.px-info')).includes(Array(6).fill('undefined').join(',')))
})
await test('private', async () => {
  await run('const ' + marker + '={x:1};console.log("' + marker + '");const v=' + marker + '.x')
  await click('.lookup summary')
  assert.ok((await txt('.lookup')).includes(marker))
  assert.equal(p.url(), base + '#/lab')
  assert.equal(await p.locator('[aria-label=分享当前步骤]').count(), 0)
  assert.ok(
    !(await p.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie]))).includes(marker),
  )
  assert.ok(!JSON.stringify(requests).includes(marker))
  assert.ok(requests.every(([url]) => url.startsWith(base)))
  return requests.length
})
await test('realm', async () => {
  await run('Object.prototype.' + marker + '=7;const a={};const v=a.' + marker)
  assert.match(await txt('.px-info'), /v = 7/)
  assert.ok(await p.evaluate((k) => !(k in {}), marker))
  const tab = await p.context().newPage()
  try {
    await tab.goto(base + '#/lab')
    await tab.locator('textarea').waitFor()
    assert.equal(await tab.locator('textarea').inputValue(), '')
    assert.ok(await tab.evaluate((k) => !(k in {}), marker))
  } finally {
    await tab.close()
  }
  await run('const a={};const v=a.' + marker)
  assert.match(await txt('.px-info'), /v = undefined/)
})
for (const [key, src] of Object.entries({
  module: 'import x from "test"',
  async: 'async function f(){}',
  generator: 'function* f(){}',
  destructure: 'const {a}={a:1}',
  proxy: 'const p=new Proxy({},{})',
  with: 'with({}){}',
  dynamic: 'Function("return 1")',
  runtime: 'const a=null;a.x',
  memory: 'new ArrayBuffer(40*1024*1024)',
  stack: 'function f(){return 1+f()} f()',
  time: 'while(true){}',
}))
  await test('reject-' + key, async () => {
    const t = Date.now(),
      diagnosis = await run(src, true),
      elapsed = Date.now() - t
    assert.ok(await l('[aria-label=导出图片]').isDisabled())
    const expected = {
      module: /语法错误.*同步 Script/,
      runtime: /执行异常.*null/,
      stack: /stack overflow/,
      memory: /内存不足.*out of memory/,
      time: /执行超过 2 秒/,
    }
    assert.match(diagnosis, expected[key] ?? /语法范围限制/)
    await recovery()
    return { diagnosis, elapsed }
  })
function bytes(n) {
  const len = n - 4
  return '/*' + '中'.repeat(Math.floor(len / 3)) + 'a'.repeat(len % 3) + '*/'
}
const make = {
  bytes: [102400, bytes],
  objects: [
    500,
    (n) => 'const root=(()=>{let v=null;for(let i=0;i<' + n + ';i++)v=Object.create(v);return v})();root.x',
  ],
  frames: [5000, (n) => '0;'.repeat(n)],
  logs: [200, (n) => 'for(let i=0;i<' + n + ';i++)console.log(i)'],
}
for (const [key, [max, generate]] of Object.entries(make)) {
  for (const n of [max - 1, max, max + 1])
    await test(key + '-' + n, async () => {
      const src = generate(n),
        t = Date.now()
      const msg = await run(src, n > max)
      if (n > max) {
        const expected = { bytes: /代码超过 100 KiB/, frames: /语句超过 5000 帧/ }
        assert.match(msg, expected[key] ?? /超出观察容量/)
        await recovery()
      } else if (key === 'objects') {
        const count = (await p.locator('[data-node]').count()) + Number(await txt('.hidden-count'))
        assert.equal(count, n + 1)
        await click('.segments button:last-child')
        assert.match(await txt('.segments'), /上段/)
        await click('[data-do=search]')
        await p.fill('dialog input', 'n498')
        await p.keyboard.press('Enter')
        await settle(450)
        assert.equal(await p.locator('[data-id=n498]').count(), 1)
      } else if (key === 'frames') assert.ok((await txt('[data-progress]')).endsWith(String(n)))
      else if (key === 'logs') assert.equal(await p.locator('.lab-logs div').count(), n)
      return { ms: Date.now() - t, msg }
    })
}
await test('records', async () => {
  const text = await run('const a={};for(let i=0;i<12500;i++)a[i]="x".repeat(78)', true)
  assert.match(text, /过大|超出观察容量/)
  await recovery()
  return text
})
await test('record-protocol', async () => {
  const session = p.workers()[0]
  assert.ok(session)
  const url = session.url()
  const [below, exact, over] = await p.evaluate(async (url) => {
    const w = new Worker(url, { type: 'module' })
    async function probe(n, padding = 0) {
      const r = await new Promise((resolve) => {
        w.onmessage = (e) => resolve(e.data)
        w.postMessage({
          runId: n,
          source:
            'const a={};for(let i=0;i<' +
            n +
            ';i++)a[i||"k"+"a".repeat(' +
            String(padding).padStart(3, ' ') +
            ')]="x".repeat(78)',
        })
      })
      return r.value?.length ?? r.error
    }
    try {
      let lo = 1,
        hi = 12500
      while (lo + 1 < hi) {
        const n = (lo + hi) >> 1
        const r = await probe(n)
        if (typeof r === 'number') lo = n
        else if (r === 'capacity') hi = n
        else throw Error(String(r))
      }
      const pad = 1800000 - (await probe(lo))
      return [await probe(lo, pad - 1), await probe(lo, pad), await probe(lo, pad + 1)]
    } finally {
      w.terminate()
    }
  }, url)
  console.log('records', below, exact, over)
  assert.equal(below, 1799999)
  assert.equal(exact, 1800000)
  assert.equal(over, 'capacity')
  return below
})
await finish()
