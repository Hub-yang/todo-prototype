import { expect, it } from 'vitest'
import { trace } from '../../runtime/trace'
import { createHistory } from '../history'
import { decodeTrace } from '../observation'

it('检查点与全帧对齐，回退不改变输入', async () => {
  const r = await trace(`let a={};a.self=a;a.x=0;${'a.x++;'.repeat(64)}console.log(a.x)`)
  if ('error' in r)
    throw new Error(r.message)
  const data = decodeTrace(r.value)
  const raw = JSON.stringify(data)
  const history = createHistory(data)
  for (let i = history.length - 1; i >= 0; i--) {
    const frame = history.at(i)
    expect(frame.graph.nodes).toEqual(data.events[i].nodes.map(index => data.pool[index]))
    expect(frame.logs.length).toBe(i === history.length - 1 ? 1 : 0)
  }
  expect(JSON.stringify(data)).toBe(raw)
  expect(createHistory({ version: 1, events: [], pool: [], logs: [] }).at(0).graph.nodes).toEqual([])
})
