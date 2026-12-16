import type { Ref } from 'vue'
import type { Scene, Step } from '~/core'
import { computed, ref, watch } from 'vue'
import { replay } from '~/core'
import { usePlayback } from './usePlayback'

export interface PlayerOptions {
  /** 自动播放时每步停留的毫秒数 */
  interval?: number
  readingMs?: number
  /**
   * 首次渲染就停在这一步，用于深链还原。
   * 必须在这里给出，而不是挂载后再补设——否则图会慢一拍，
   * 出现「讲解已是第 2 步、图还停在第 0 步」的错位。
   */
  initialStep?: number
}

function clamp(n: number, max: number) {
  return Math.max(0, Math.min(n, max))
}

export function usePlayer(scene: Ref<Scene>, options: PlayerOptions = {}) {
  const step = ref(clamp(options.initialStep ?? 0, scene.value.steps.length))
  const total = computed(() => scene.value.steps.length)
  const graph = computed(() => replay(scene.value, step.value))
  const current = computed<Step | null>(() =>
    step.value === 0 ? null : scene.value.steps[step.value - 1] ?? null)

  const clock = usePlayback(step, () => total.value, i => scene.value.steps[i - 1]?.traverse?.length ?? 0, options.interval, options.readingMs ?? 2200)
  const goto = clock.jump
  watch(() => scene.value.id, () => goto(0), { flush: 'sync' })

  return {
    ...clock,
    step,
    total,
    graph,
    current,
    goto,
    prev: () => goto(step.value - 1),
    next: () => goto(step.value + 1),
    togglePlay: clock.toggle,
  }
}
