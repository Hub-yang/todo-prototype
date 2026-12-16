import { afterEach, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { usePlayback } from '../usePlayback'

afterEach(() => vi.useRealTimers())

function setup() {
  vi.useFakeTimers()
  const scope = effectScope()
  const step = ref(2)
  const playback = scope.run(() => usePlayback(step, () => 2, i => i ? 1 : 0))!
  return { step, scope, ...playback }
}

it('重播、暂停、续播和清理只推进一跳', () => {
  const p = setup()
  p.toggle()
  expect(p.step.value).toBe(0)
  vi.advanceTimersByTime(1000)
  expect(p.step.value).toBe(1)
  p.toggle()
  const t = p.progress.value
  expect(t).toBeGreaterThan(0)
  expect(t).toBeLessThan(1)
  vi.advanceTimersByTime(2000)
  expect(p.progress.value).toBe(t)
  p.toggle()
  vi.advanceTimersByTime(1000)
  expect(p.step.value).toBe(1)
  p.scope.stop()
  expect(vi.getTimerCount()).toBe(0)
})

it('倍速和循环可切换，跳步取消在途动画', () => {
  const p = setup()
  p.rate.value = 2
  p.loop.value = true
  p.toggle()
  vi.advanceTimersByTime(2200)
  expect(p.step.value).toBe(0)
  p.jump(99)
  expect(p.step.value).toBe(2)
  expect(p.progress.value).toBe(1)
  expect(p.playing.value).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
  p.scope.stop()
})

it('已经命中后暂停再按重播会从第一步开始', () => {
  const p = setup()
  p.toggle()
  vi.advanceTimersByTime(3800)
  expect(p.step.value).toBe(2)
  expect(p.moving.value).toBe(false)
  p.pause()
  p.toggle()
  expect(p.step.value).toBe(0)
  p.scope.stop()
})

it('最后一跳途中暂停仍然从原位置继续', () => {
  const p = setup()
  p.toggle()
  vi.advanceTimersByTime(3000)
  const t = p.progress.value
  expect(p.step.value).toBe(2)
  expect(p.moving.value).toBe(true)
  p.pause()
  p.toggle()
  expect(p.progress.value).toBe(t)
  p.scope.stop()
})

it('自身命中后暂停再查找应完整停留', () => {
  vi.useFakeTimers()
  const p = usePlayback(ref(0), () => 0, () => 0)
  p.toggle()
  vi.advanceTimersByTime(900)
  p.pause()
  p.toggle()
  vi.advanceTimersByTime(500)
  expect(p.playing.value).toBe(true)
  p.stop()
})
