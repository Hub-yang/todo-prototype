import type { Ref } from 'vue'
import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'

export const hopMs = 1040

/** progress 的整数部分是本步已走过的边数，小数部分只交给当前边绘制。 */
export function usePlayback(step: Ref<number>, last: () => number, hops: (step: number) => number, interval?: number, readingMs = 0) {
  const playing = ref(false)
  const loop = ref(false)
  const rate = ref(1)
  const progress = ref(hops(step.value))
  const moving = computed(() => progress.value < hops(step.value))
  let frame = 0
  let elapsed = 0
  let previous = 0
  let paused = false

  function stop() {
    cancelAnimationFrame(frame)
    playing.value = false
  }

  function jump(index: number) {
    stop()
    paused = false
    step.value = Math.max(0, Math.min(index, last()))
    progress.value = hops(step.value)
  }

  function begin(index: number) {
    step.value = index
    elapsed = 0
    progress.value = 0
  }

  function tick(now: number) {
    if (!playing.value)
      return
    elapsed += Math.max(0, Math.min(now - previous, 90)) * rate.value
    previous = now
    const count = hops(step.value)
    progress.value = Math.min(count, elapsed / hopMs)
    const hold = step.value === last() ? (last() === 0 ? 1150 : 670) : 690
    if (elapsed >= (interval ?? (count * hopMs + (count ? hold : readingMs || hold)))) {
      if (step.value < last())
        begin(step.value + 1)
      else if (loop.value)
        begin(0)
      else
        stop()
    }
    if (playing.value)
      frame = requestAnimationFrame(tick)
  }

  function pause() {
    if (playing.value) {
      paused = true
      stop()
    }
  }

  function toggle() {
    if (playing.value)
      return pause()
    if (step.value === last() && !moving.value)
      begin(0)
    else if (!paused)
      elapsed = progress.value * hopMs
    paused = false
    playing.value = true
    previous = performance.now()
    frame = requestAnimationFrame(tick)
  }

  if (getCurrentScope())
    onScopeDispose(stop)
  return { progress, playing, rate, loop, moving, jump, toggle, pause, stop }
}
