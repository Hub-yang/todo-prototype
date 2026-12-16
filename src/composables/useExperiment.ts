import type { InjectionKey } from 'vue'
import type { Query } from '../core/lookup'
import type { Trace } from '../core/observation'
import type { Failure } from '../runtime/engine'
import type { Session } from '../runtime/session'
import { computed, inject, ref, shallowRef } from 'vue'
import { createHistory } from '../core/history'
import { defaultQuery, startId } from '../core/lookup'
import { decodeTrace } from '../core/observation'

export interface Snapshot {
  source: string
  record: Trace
  query: Query
}
export type Status = 'idle' | 'dirty' | 'running' | 'cancelled' | 'error' | 'success'
export function useExperiment(session: Session) {
  const draft = ref('')
  const lastSuccess = shallowRef<Snapshot>()
  const original = shallowRef<Snapshot>()
  const status = ref<Status>('idle')
  const diagnostic = ref<Failure>()
  const step = ref(0)
  const dirty = computed(() => draft.value !== (original.value?.source ?? ''))
  const stale = computed(
    () => !!lastSuccess.value && (draft.value !== lastSuccess.value.source || status.value !== 'success'),
  )
  const canExport = computed(
    () => !stale.value && !!lastSuccess.value?.record.events[step.value]?.nodes.length,
  )
  let ticket = 0
  let version = 0
  function stop() {
    if (status.value === 'running') {
      ticket++
      session.stop()
      status.value = 'cancelled'
      diagnostic.value = { error: 'cancelled', message: '已停止，修改后可重新运行' }
    }
  }
  function edit(text: string) {
    stop()
    version++
    draft.value = text
    status.value = 'dirty'
    diagnostic.value = undefined
  }
  function publish(value: Snapshot) {
    step.value = Math.max(0, value.record.events.length - 1)
    lastSuccess.value = value
    diagnostic.value = undefined
    status.value = 'success'
  }
  function loadCase(value: Snapshot, replace = false) {
    if (!replace && draft.value && draft.value !== value.source)
      return false
    edit(value.source)
    original.value = value
    publish(value)
    return true
  }
  async function run() {
    stop()
    const id = ++ticket
    const revision = version
    const source = draft.value
    status.value = 'running'
    diagnostic.value = undefined
    const result = await session.run(source)
    if (ticket !== id || revision !== version)
      return
    if ('error' in result) {
      diagnostic.value = result
      status.value = 'error'
      return
    }
    try {
      const record = decodeTrace(result.value)
      const history = createHistory(record)
      const last = history.at(history.length - 1)
      const prev = lastSuccess.value?.query
      const query = prev && !prev.objectId && startId(last, prev) ? prev : defaultQuery(last)
      publish({ source, record, query })
    }
    catch {
      diagnostic.value = { error: 'protocol', message: '记录损坏，请重新运行' }
      status.value = 'error'
    }
  }
  function leave() {
    stop()
    session.dispose()
  }
  return {
    draft,
    lastSuccess,
    status,
    diagnostic,
    dirty,
    stale,
    original,
    step,
    canExport,
    run,
    stop,
    edit,
    loadCase,
    leave,
  }
}
export const experimentKey: InjectionKey<ReturnType<typeof useExperiment>> = Symbol('experiment')
export function useLab() {
  return inject(experimentKey)
}
