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
 const has = Object.hasOwn
 const proto = Object.getPrototypeOf
 const internal = InternalError.prototype
 const slice = Function.prototype.call.bind(String.prototype.slice)
 const encode = JSON.stringify
 const read = (e, k) => {
  if (e == null) return ""
  const d = get(e, k)
  return d && has(d, "value") && typeof d.value === "string" ? slice(d.value, 0, 1024) : ""
 }
 return e => encode({
   __proto__: null,
   message: read(e, "message"),
   stack: read(e, "stack"),
   internal: e != null && proto(e) === internal
 })
})()`

export async function runGuest(source: string, bootstrap?: string): Promise<GuestResult> {
  const engine = await (shared ??= newQuickJSWASMModuleFromVariant(release))
  const runtime = engine.newRuntime()
  let interrupted = false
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
        let result
        try {
          result = ctx.evalCode(source, 'experiment.js', { type: 'global' })
        }
        catch (error) {
          if (!(error instanceof RangeError && /maximum call stack size exceeded/i.test(error.message)))
            throw error
          // WebKit 有时先耗尽宿主栈，WASM 未正常退栈。不可再进入它执行释放逻辑，
          // 否则 JS_FreeRuntime 会触发断言。会话收到错误后直接终止整个 Worker。
          interrupted = true
          shared = undefined
          return { error: 'runtime', message: 'stack overflow' }
        }
        if (result.error) {
          return result.error.consume((error) => {
            if (performance.now() >= deadline)
              return { error: 'timeout', message: '执行超过 2 秒，请减少循环次数' }
            const detail = ctx.callFunction(explain, ctx.undefined, error)
            if (detail.error)
              detail.error.dispose()
            // 只解码上方生成的无原型记录，消息与栈分别限长，互不截断。
            const { message, stack, internal } = detail.error
              ? { message: '', stack: '', internal: false }
              : detail.value.consume(v => JSON.parse(ctx.getString(v)) as { message: string, stack: string, internal: boolean })
            const pos = stack.match(/experiment\.js:(\d+)(?::(\d+))?/)
            const observer = bootstrap && /^[^\n]*\(observer\.js:\d+/.test(stack)
            return {
              error: internal && message === 'out of memory' ? 'memory' : observer ? 'observer' : 'runtime',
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
        if (!interrupted)
          explain.dispose()
      }
    }
    finally {
      if (!interrupted)
        ctx.dispose()
    }
  }
  finally {
    if (!interrupted)
      runtime.dispose()
  }
}
