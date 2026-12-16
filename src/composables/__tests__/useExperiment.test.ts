import type { RunReply } from '../../runtime/protocol'
import { expect, it, vi } from 'vitest'
import { decodeTrace } from '../../core/observation'
import raw from '../../examples/generated.json'
import { useExperiment } from '../useExperiment'

function setup() {
  const queue: Array<(r: RunReply) => void> = []
  const session = {
    stop: vi.fn(),
    dispose: vi.fn(),
    run: () => new Promise<RunReply>(resolve => queue.push(resolve)),
  }
  const lab = useExperiment(session)
  return { queue, lab, session }
}
const seed = { source: 'A', record: decodeTrace(raw['05-call']), query: { start: 'kid', key: 'greet' } }
it('a B A 编辑与迟到失败不会覆盖最后一次成功', async () => {
  const { lab, queue } = setup()
  lab.edit('A')
  const a = lab.run()
  lab.edit('B')
  const b = lab.run()
  lab.edit('A')
  const c = lab.run()
  queue[2]({ value: raw['04-base'] })
  queue[1]({ error: 'timeout', message: 'late' })
  queue[0]({ value: raw['01-base'] })
  await Promise.all([a, b, c])
  expect(lab.lastSuccess.value?.query).toEqual({ start: 'after', key: 'voice' })
  expect(lab.canExport.value).toBe(true)
  lab.edit('C')
  expect(lab.canExport.value).toBe(false)
  expect(lab.lastSuccess.value?.source).toBe('A')
})
it('首次错误、切换对照保护、停止、离开与无图', async () => {
  const { lab, queue, session } = setup()
  lab.edit('x')
  const x = lab.run()
  queue[0]({ error: 'runtime', message: 'fail' })
  await x
  expect(lab.lastSuccess.value).toBeUndefined()
  expect(lab.loadCase(seed)).toBe(false)
  expect(lab.draft.value).toBe('x')
  expect(lab.loadCase(seed, true)).toBe(true)
  expect(lab.lastSuccess.value?.query.key).toBe('greet')
  const a = lab.run()
  lab.stop()
  queue[1]({ value: raw['01-base'] })
  await a
  expect(lab.status.value).toBe('cancelled')
  const b = lab.run()
  queue[2]({ value: '{"version":1,"events":[],"logs":[],"pool":[]}' })
  await b
  expect(lab.canExport.value).toBe(false)
  lab.leave()
  expect(session.dispose).toHaveBeenCalled()
})

it('默认跟随明确读取，保留手选的普通键，不沿用上一轮 Symbol 身份', async () => {
  const { lab, queue } = setup()
  const data = decodeTrace(raw['01-base'])
  async function run(key: string) {
    lab.edit(key)
    const done = lab.run()
    queue.shift()!({ value: JSON.stringify({ ...data, suggestion: { start: 'obj', key } }) })
    await done
    return lab.lastSuccess.value!.query
  }
  expect(await run('x')).toEqual({ start: 'obj', key: 'x' })
  expect(await run('y')).toEqual({ start: 'obj', key: 'y' })
  lab.selectQuery({ start: 'base', key: 'x' })
  expect(await run('z')).toEqual({ start: 'base', key: 'x' })
  lab.selectQuery({ start: 'base', key: '@symbol:Symbol(x)#1' })
  expect(await run('z')).toEqual({ start: 'obj', key: 'z' })
})
