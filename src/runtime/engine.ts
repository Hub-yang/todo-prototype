import release from '@jitl/quickjs-wasmfile-release-sync'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import { limits } from './limits'

export interface Failure {
  error: string
  message: string
  line?: number
  column?: number
}
export type GuestResult = { value: string } | Failure
let shared: ReturnType<typeof newQuickJSWASMModuleFromVariant> | undefined

// 在用户脚本执行前捕获描述符读取方法，异常本身也可能带访问器。
const describe = `(() => {
 const get = Object.getOwnPropertyDescriptor
 const read = (e, k) => {
  const d = get(e, k)
  return d && typeof d.value === "string" ? d.value : ""
 }
 return e => e == null ? "" : read(e,"message") + "|" + read(e,"stack")
})()`

export async function runGuest(source: string, bootstrap?: string): Promise<GuestResult> {
  const engine = await (shared ??= newQuickJSWASMModuleFromVariant(release))
  const runtime = engine.newRuntime()
  try {
    runtime.setMemoryLimit(limits.heap)
    runtime.setMaxStackSize(limits.stack)
    const deadline = performance.now() + limits.execution
    runtime.setInterruptHandler(() => performance.now() >= deadline)
    const ctx = runtime.newContext()
    try {
      const explain = ctx.unwrapResult(ctx.evalCode(describe))
      try {
        if (bootstrap)
          ctx.unwrapResult(ctx.evalCode(bootstrap, 'observer.js')).dispose()
        const result = ctx.evalCode(source, 'experiment.js', { type: 'global' })
        if (result.error) {
          return result.error.consume((error) => {
            if (performance.now() >= deadline)
              return { error: 'timeout', message: '执行超过 2 秒，请减少循环次数' }
            const detail = ctx.callFunction(explain, ctx.undefined, error)
            if (detail.error)
              detail.error.dispose()
            const text = detail.error
              ? ''
              : (detail.value.consume(v => ctx.getString(v).slice(0, 1024)) ?? '')
            const [message, stack = ''] = text.split('|')
            const pos = stack.match(/experiment\.js:(\d+)(?::(\d+))?/)
            return {
              error: message === 'out of memory' ? 'memory' : 'runtime',
              message: message || '脚本抛出异常',
              line: pos ? Number(pos[1]) : undefined,
              column: pos?.[2] ? Number(pos[2]) : undefined,
            }
          })
        }
        return result.value.consume((v) => {
          const type = ctx.typeof(v)
          const value
            = type === 'string' ? ctx.getString(v) : type === 'number' ? String(ctx.getNumber(v)) : type
          return value.length > limits.records
            ? { error: 'capacity', message: '观察记录过大，请缩短脚本' }
            : { value }
        })
      }
      finally {
        explain.dispose()
      }
    }
    finally {
      ctx.dispose()
    }
  }
  finally {
    runtime.dispose()
  }
}
