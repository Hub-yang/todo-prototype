import type { Ref } from 'vue'
import type { History } from '../core/history'
import type { Query } from '../core/lookup'
import { useEventListener, usePreferredReducedMotion } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { lookup } from '../core/lookup'
import { usePlayback } from './usePlayback'

export function useTracePlayer(history: Readonly<Ref<History>>, query: Readonly<Ref<Query>>) {
  const last = () => Math.max(0, history.value.length - 1)
  const frameIndex = ref(last())
  const frame = computed(() => history.value.at(frameIndex.value))
  const answer = computed(() => lookup(frame.value, query.value))
  const steps = usePlayback(frameIndex, last, () => 0, 1900)
  const probe = usePlayback(
    ref(0),
    () => 0,
    () => answer.value.edgePath.length,
  )
  const reduced = usePreferredReducedMotion()
  watch(probe.moving, (moving) => {
    if (!moving)
      probe.stop()
  }, { flush: 'sync' })
  watch(steps.rate, r => (probe.rate.value = r))
  function resetProbe() {
    probe.jump(0)
  }
  function jump(i: number) {
    steps.jump(i)
    resetProbe()
  }
  function toggleSteps() {
    resetProbe()
    steps.toggle()
  }
  function toggleLookup() {
    steps.pause()
    if (!answer.value.edgePath.length)
      return resetProbe()
    if (reduced.value === 'reduce') {
      probe.progress.value = probe.moving.value ? probe.progress.value + 1 : 0
      return
    }
    probe.toggle()
  }
  function pause() {
    steps.pause()
    probe.pause()
  }
  watch(history, () => jump(last()), { flush: 'sync' })
  watch([query, frameIndex, reduced], resetProbe, { flush: 'sync' })
  watch(query, () => steps.stop(), { flush: 'sync' })
  useEventListener(document, 'visibilitychange', () => {
    if (document.hidden)
      pause()
  })
  return {
    frameIndex,
    frame,
    answer,
    playing: steps.playing,
    rate: steps.rate,
    loop: steps.loop,
    reduced,
    probing: probe.playing,
    progress: probe.progress,
    moving: probe.moving,
    jump,
    pause,
    toggleSteps,
    toggleLookup,
  }
}
