import type { Trace } from '../observation'
// @vitest-environment node
import { it } from 'vitest'
import { observedLayout } from '../../components/canvas/lessonLayout'
import { createHistory } from '../history'

function fixture(n: number, total: number) {
  const pool: Trace['pool'] = [
    Array.from({ length: n - 1 }, (_, i) => ({
      id: `e${i}`,
      source: `n${i}`,
      target: `n${i + 1}`,
      kind: 'proto' as const,
    })),
  ]
  const insert = (i: number, k: number) =>
    pool.push({ id: `n${i}`, label: String(k), props: [], kind: 'plain' }) - 1
  const ids = Array.from({ length: n }, (_, i) => insert(i, 0))
  const events = Array.from({ length: total }, (_, k) => {
    ids[k % n] = insert(k % n, k)
    return {
      nodes: [...ids],
      bindings: [],
      column: 1,
      startOffset: k,
      endOffset: k + 1,
      line: k + 1,
      end: k + 1,
      edges: 0,
      logCount: 0,
    }
  })
  return { version: 1 as const, pool, events, logs: [] }
}
for (const [size, count] of [
  [5, 20],
  [15, 100],
  [30, 500],
  [50, 1000],
  [100, 5000],
  [500, 5000],
]) {
  it(`${size} / ${count}`, async ({ bench }) => {
    const data = fixture(size, count)
    const history = createHistory(data)
    for (const [i, f] of data.events.entries()) {
      if (history.at(i).graph.nodes.some((n, j) => n !== data.pool[f.nodes[j]]))
        throw new Error('历史帧不一致')
    }
    for (let i = 0; i < 100; i++) {
      if (history.at(count - 1).line !== count || history.at(0).line !== 1)
        throw new Error('往返偏移')
    }
    let seed = 32
    const next = () =>
      Math.floor(((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32) * count)
    const samples = Array.from({ length: 1000 }, () => {
      const i = next()
      const start = performance.now()
      const value = history.at(i)
      if (value.line !== i + 1)
        throw new Error('定位错误')
      return performance.now() - start
    })
    process.stdout.write(`${[size, count, 'P95 ms', samples.sort((a, b) => a - b)[949]].join(' ')}\n`)
    await bench('跳转', () => {
      history.at(next())
    }).run({ time: 120 })
    if ([30, 100].includes(size)) {
      const graph = history.at(0).graph
      const times = Array.from({ length: 50 }, () => {
        const start = performance.now()
        observedLayout(graph, false, false)
        return performance.now() - start
      })
      process.stdout.write(`${[size, '布局 P95 ms', times.sort((a, b) => a - b)[47]].join(' ')}\n`)
      await bench('布局', () => {
        observedLayout(graph, false, false)
      }).run({ time: 120 })
    }
  })
}
