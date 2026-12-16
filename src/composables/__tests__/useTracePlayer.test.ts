import { expect, it, vi } from 'vitest'
import { effectScope, ref, shallowRef } from 'vue'
import { createHistory } from '../../core/history'
import { decodeTrace } from '../../core/observation'
import records from '../../examples/generated.json'
import { useTracePlayer } from '../useTracePlayer'

it('末帧回放、查找和切换互斥', () => {
  vi.useFakeTimers()
  const h = shallowRef(createHistory(decodeTrace(records['04-base'])))
  const q = ref({ start: 'before', key: 'voice' })
  const scope = effectScope()
  const p = scope.run(() => useTracePlayer(h, q))!
  p.toggleLookup()
  vi.advanceTimersByTime(512)
  expect(p.progress.value).toBeGreaterThan(0)
  p.pause()
  const saved = p.progress.value
  vi.advanceTimersByTime(200)
  expect(p.progress.value).toBe(saved)
  p.toggleLookup()
  vi.advanceTimersByTime(600)
  expect(p.progress.value).toBe(1)
  expect(p.probing.value).toBe(false)
  expect(p.frameIndex.value).toBe(8)
  p.toggleSteps()
  expect(p.frameIndex.value).toBe(0)
  p.jump(8)
  expect(p.playing.value).toBe(false)
  p.toggleLookup()
  q.value = { start: 'before', key: 'z' }
  expect(p.probing.value).toBe(false)
  expect(p.answer.value.nodePath.at(-1)).toBe('null')
  scope.stop()
  vi.useRealTimers()
})

it('自动切换查询时保持时间线播放，用户操作才暂停', () => {
  vi.useFakeTimers()
  const scope = effectScope()
  try {
    const h = shallowRef(createHistory(decodeTrace(records['06-base'])))
    const q = ref({ start: 'B', key: 'kind' })
    const p = scope.run(() => useTracePlayer(h, q))!
    p.toggleSteps()
    q.value = { start: 'obj', key: 'plus' }
    expect(p.playing.value).toBe(true)
    vi.advanceTimersByTime(1950)
    expect(p.frameIndex.value).toBe(1)
  }
  finally {
    scope.stop()
    vi.useRealTimers()
  }
})
