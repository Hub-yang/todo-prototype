import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { p, go, click, l, txt, sleep, init, test, finish } from './browser.mjs'
const dir = process.cwd() + '/src/examples/'
const raw = JSON.parse(readFileSync(dir + 'generated.json', 'utf8'))
const legacy = [
  [1, 2, 3, 4, 7],
  [1, 3, 7],
  [1, 3],
  [3, 4, 6, 7, 8],
  [2, 3, 4, 5, 9],
  [3, 5, 6, 7, 9],
  [3, 5],
  [2, 4, 5, 6],
  [1, 3, 4, 6],
  [3, 5, 7, 9],
]
// 仅传仓库中的固定教学脚本，禁止使用实验输入。
function native({ code, bindings, nodes, edges, queries }) {
  const roots = new Function(code + '\nreturn {' + bindings.map((b) => b.name).join(',') + '}')()
  const refs = new Map([['null', null]])
  const repr = (x) =>
    x === null
      ? 'null'
      : typeof x === 'function'
        ? 'ƒ'
        : typeof x === 'object'
          ? '{…}'
          : typeof x === 'string'
            ? JSON.stringify(x)
            : String(x)
  function link(id, x) {
    if (refs.has(id) && refs.get(id) !== x) throw Error('引用错误 ' + id)
    refs.set(id, x)
  }
  for (const b of bindings) {
    const x = roots[b.name]
    if (b.refTo) link(b.refTo, x)
    else if (repr(x) !== b.value) throw Error(b.name + ' ' + repr(x) + ' ' + b.value)
  }
  for (const [id, x] of refs) {
    if (x === null) continue
    for (const e of edges.filter((e) => e.source === id))
      link(
        e.target,
        e.kind === 'proto' ? Object.getPrototypeOf(x) : Object.getOwnPropertyDescriptor(x, e.kind).value,
      )
  }
  return queries.map((q) => {
    let x = roots[q.start],
      val
    const path = [],
      hops = []
    while (x !== undefined) {
      const id = [...refs].find(([, v]) => v === x)?.[0]
      path.push(nodes.find((n) => n.id === id)?.label)
      if (x === null) break
      const d = Object.getOwnPropertyDescriptor(
        x,
        q.key === '@symbol:Symbol.hasInstance' ? Symbol.hasInstance : q.key,
      )
      if (d) {
        val = 'get' in d ? 'get' : repr(d.value)
        break
      }
      hops.push(edges.find((e) => e.source === id && e.kind === 'proto')?.id)
      x = Object.getPrototypeOf(x)
    }
    return { path, hops, val: val ?? (path.length ? '未命中' : '尚未创建') }
  })
}
await init()
for (const file of readdirSync(dir)
  .filter((n) => /^0.*ts$/.test(n))
  .sort()) {
  const item = (await import(dir + file)).default
  for (const v of item.variants) {
    const key = item.id + '-' + v.id,
      t = JSON.parse(raw[key]),
      route = '/examples/' + item.id + '?variant=' + v.id
    for (const [j, line] of legacy.shift().entries())
      await test('link-' + key + '-' + j, async () => {
        await go(route + '&step=' + (j + 1) + '&q=' + v.queries[0].id)
        assert.equal(await l('[data-line][data-active=true]').getAttribute('data-line'), String(line))
        assert.equal(await l('[data-query][aria-pressed=true]').getAttribute('data-query'), v.queries[0].id)
      })
    await go(route)
    for (const [index, s] of [...v.steps.entries()].reverse()) {
      const id = key + '-' + s.line,
        f = t.events[s.index]
      let expected
      await test('frame-' + id, async () => {
        if (index !== v.steps.length - 1) await click('[data-prev]')
        assert.equal(await l('[data-query][aria-pressed=true]').getAttribute('data-query'), s.query)
        assert.ok((await txt('.px-info')).includes(s.name))
        assert.equal(await l('[data-line][data-active=true]').getAttribute('data-line'), String(s.line))
        for (const k of s.results ?? [])
          assert.ok(
            (await txt('.lookup summary')).includes(k + ' = ' + f.bindings.find((b) => b.name === k).value),
          )
        expected = await p.evaluate(native, {
          code: v.source.split('\n').slice(0, s.line).join('\n'),
          bindings: f.bindings,
          nodes: f.nodes.map((j) => t.pool[j]),
          edges: t.pool[f.edges],
          queries: v.queries,
        })
      })
      for (const [j, q] of v.queries.entries()) {
        await test('query-' + id + '-' + q.id, async () => {
          await click('[data-query="' + q.id + '"]', 30)
          const a = expected[j]
          assert.deepEqual(await p.locator('.path-step code').allInnerTexts(), a.path)
          assert.ok((await txt('[data-result]')).includes(a.val), await txt('[data-result]'))
          assert.equal(await l('[data-probe]').isDisabled(), !a.hops.length)
        })
        if (index !== v.steps.length - 1) continue
        await test('motion-' + id + '-' + q.id, async () => {
          const a = expected[j]
          if (!a.hops.length) {
            assert.ok(await l('[data-probe]').isDisabled())
            return []
          }
          const seen = []
          await l('[data-probe]').click()
          for (let j = 0; j < 175; j++) {
            const { edge, done } = await p.evaluate(() => ({
              edge: document.querySelector('[data-pulse]')?.closest('.vue-flow__edge').dataset.id,
              done: document.querySelector('[data-probe]').textContent.includes('再次查找'),
            }))
            if (edge && seen.at(-1) !== edge) seen.push(edge)
            if (done) {
              assert.ok(!edge)
              assert.deepEqual(seen, a.hops)
              return seen
            }
            await sleep(50)
          }
          throw Error('播放超时 ' + seen)
        })
      }
      // 每帧回到跟随模式，再通过按钮回退。
      if (await l('[data-follow]').isVisible()) await click('[data-follow]')
    }
    console.log(key, 'checked')
  }
}
await finish()
