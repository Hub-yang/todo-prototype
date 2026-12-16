import type { RunReply } from './protocol'
import { limits } from './limits'
import { readReply } from './protocol'

export interface Session {
  run: (source: string) => Promise<RunReply>
  stop: () => void
  dispose: () => void
}
function spawn() {
  return new Worker(new URL('./runner.worker.ts', import.meta.url), { type: 'module' })
}
export function createSession(factory = spawn): Session {
  let worker: Worker | undefined
  let pending: ((reply: RunReply) => void) | undefined
  let serial = 0
  const cancelled = { error: 'cancelled', message: '已停止运行' }
  function stop() {
    worker?.terminate()
    worker = undefined
    pending?.(cancelled)
  }
  async function run(source: string): Promise<RunReply> {
    if (pending)
      stop()
    if (new TextEncoder().encode(source).length > limits.source)
      return { error: 'source', message: '代码超过 100 KiB，请缩短后再试' }
    const runId = ++serial
    return new Promise((resolve) => {
      const timer = setTimeout(finish, limits.watchdog, {
        error: 'watchdog',
        message: '运行超时，已终止任务',
      })
      function finish(result: RunReply) {
        if (pending !== finish)
          return
        clearTimeout(timer)
        pending = undefined
        if ('error' in result)
          stop()
        resolve(result)
      }
      pending = finish
      const failed = () => finish({ error: 'engine', message: '引擎未能启动，请重试或浏览内置案例' })
      try {
        const target = (worker ??= factory())
        target.onerror = failed
        target.onmessageerror = failed
        target.onmessage = ({ data }) =>
          finish(readReply(data, runId) ?? { error: 'protocol', message: '运行记录无效，请重试' })
        target.postMessage({ runId, source })
      }
      catch {
        failed()
      }
    })
  }
  return { run, stop, dispose: stop }
}
