import type { RouterHistory } from 'vue-router'

// WebKit 在 10 秒内最多接受 100 次写入。Vue Router 的 push 会先 replace 再 push。
// 允许瞬间写 28 次，此后每 160 ms 恢复一次，给浏览器自己的历史更新留出余量。
const burst = 28
const interval = 160

export function limitHistoryWrites(history: RouterHistory) {
  const push = history.push.bind(history)
  const replace = history.replace.bind(history)
  const destroy = history.destroy.bind(history)
  let available = burst
  let updated = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: { push: boolean, args: Parameters<RouterHistory['push']> } | undefined

  let restore: (() => void) | undefined
  function cancel() {
    clearTimeout(timer)
    pending = undefined
    if (restore) {
      window.removeEventListener('popstate', restore)
      restore = undefined
    }
  }

  function flush() {
    if (!pending)
      return
    const now = Date.now()
    available = Math.min(burst, available + Math.max(0, now - updated) / interval)
    updated = now
    const cost = pending.push ? 2 : 1
    if (available < cost) {
      timer = setTimeout(flush, Math.ceil((cost - available) * interval))
      return
    }
    const { push: navigate, args } = pending
    pending = undefined
    if (navigate && args[0] === history.location)
      return
    available -= cost
    if (navigate)
      push(...args)
    else
      replace(...args)
  }

  // 仅合并尚未写入地址栏的变化。切页后紧跟的帧更新仍占用新历史项。
  function queue(navigate: boolean, args: Parameters<RouterHistory['push']>) {
    const newEntry = navigate || !!pending?.push
    cancel()
    pending = { push: newEntry, args }
    flush()
  }
  history.push = (...args) => queue(true, args)
  history.replace = (...args) => queue(false, args)
  history.listen((_, from, { delta }) => {
    const interrupted = pending
    cancel()
    if (!interrupted || !delta)
      return
    // 守卫只关闭弹窗时，Vue Router 静默回滚，不再触发 listen。
    // 正常的下一次导航会先进入 listen 或 queue，移除这次恢复监听。
    restore = () => {
      if (history.location === from)
        queue(interrupted.push, interrupted.args)
    }
    window.addEventListener('popstate', restore, { once: true })
  })
  history.destroy = () => {
    cancel()
    destroy()
  }
  return history
}
