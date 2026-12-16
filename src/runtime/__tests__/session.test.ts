import { afterEach, expect, it, vi } from 'vitest'
import { createSession } from '../session'

function fixture() {
  const workers: Worker[] = []
  const session = createSession(() => {
    const worker = { terminate: vi.fn(), postMessage: vi.fn() } as unknown as Worker
    workers.push(worker)
    return worker
  })
  return {
    workers,
    session,
    send: (i: number, id: number, value: string) =>
      workers[i].onmessage?.(new MessageEvent('message', { data: { runId: id, value } })),
  }
}
afterEach(() => vi.useRealTimers())
it('旧消息不能结束新请求', async () => {
  const { workers, session, send } = fixture()
  const a = session.run('A')
  const b = session.run('B')
  send(0, 1, 'old')
  send(1, 2, 'new')
  expect(await a).toMatchObject({ error: 'cancelled' })
  expect(await b).toEqual({ value: 'new' })
  expect(workers[0].terminate).toHaveBeenCalledOnce()
  session.dispose()
})
it('限制源码，超时销毁，停止可重复', async () => {
  vi.useFakeTimers()
  const { workers, session } = fixture()
  expect(await session.run('中'.repeat(35000))).toHaveProperty('error', 'source')
  expect(workers).toHaveLength(0)
  const task = session.run('loop')
  vi.advanceTimersByTime(3500)
  expect(await task).toHaveProperty('error', 'watchdog')
  session.stop()
  session.stop()
  expect(workers[0].terminate).toHaveBeenCalledOnce()
})
it('拒绝无效响应和加载失败', async () => {
  const { session, workers } = fixture()
  const task = session.run('x')
  workers[0].onmessage?.(new MessageEvent('message', { data: { runId: 1 } }))
  expect(await task).toHaveProperty('error', 'protocol')
  const broken = createSession(() => {
    throw new Error('blocked')
  })
  expect(await broken.run('x')).toHaveProperty('error', 'engine')
})
