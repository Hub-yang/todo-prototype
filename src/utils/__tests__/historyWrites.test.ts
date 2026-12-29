import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { limitHistoryWrites } from '../historyWrites'

afterEach(() => {
  vi.useRealTimers()
})

it('普通切换即时生效，连续写入合并到最终步骤，保留切页历史', () => {
  vi.useFakeTimers()
  const history = createMemoryHistory()
  const push = vi.spyOn(history, 'push')
  const replace = vi.spyOn(history, 'replace')
  limitHistoryWrites(history)
  history.push('/lab')
  history.push('/examples/01')
  expect(history.location).toBe('/examples/01')
  for (let i = 0; i < 200; i++) {
    history.replace(`/examples/01?step=${i}`)
    vi.advanceTimersByTime(45)
  }
  history.push('/examples/04')
  history.replace('/examples/04?step=3')
  vi.advanceTimersByTime(400)
  expect(history.location).toBe('/examples/04?step=3')
  expect(push.mock.calls.length * 2 + replace.mock.calls.length).toBeLessThan(100)
  history.go(-1)
  expect(history.location).toMatch(/^\/examples\/01/)
})

it('快速操作后主动后退，未落地的地址不能覆盖返回页', () => {
  vi.useFakeTimers()
  const history = createMemoryHistory()
  limitHistoryWrites(history)
  history.push('/lab')
  history.push('/examples/01')
  for (let i = 0; i < 150; i++)
    history.replace(`/examples/01?step=${i}`)
  history.go(-1)
  vi.advanceTimersByTime(800)
  expect(history.location).toBe('/lab')
})

function saturated() {
  vi.useFakeTimers()
  const history = limitHistoryWrites(createMemoryHistory())
  history.push('/lab')
  history.push('/examples/01')
  for (let i = 0; i < 24; i++)
    history.replace('/examples/01?step=1')
  return history
}

it('返回只关闭了弹窗时，在静默恢复历史位置后补写最新步骤', () => {
  const history = saturated()
  history.replace('/examples/01?step=7')
  history.go(-1)
  history.go(1, false)
  window.dispatchEvent(new PopStateEvent('popstate'))
  vi.advanceTimersByTime(400)
  expect(history.location).toBe('/examples/01?step=7')
})

it('短暂切页又回到原地址，合并后不重复压入历史', () => {
  const history = saturated()
  history.push('/examples/04')
  history.push('/examples/01?step=1')
  vi.advanceTimersByTime(400)
  history.go(-1)
  expect(history.location).toBe('/lab')
})

it('主动返回后再手动前进，不重放放弃的地址', () => {
  const history = saturated()
  history.replace('/examples/01?step=7')
  history.go(-1)
  history.go(1)
  window.dispatchEvent(new PopStateEvent('popstate'))
  vi.advanceTimersByTime(400)
  expect(history.location).toBe('/examples/01?step=1')
})
