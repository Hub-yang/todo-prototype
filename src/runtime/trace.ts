import type { GuestResult } from './engine'
import { decodeTrace } from '../core/observation'
import { runGuest } from './engine'
import { instrument, originalColumn } from './instrument'
import observer from './observer.js?raw'

export async function trace(source: string): Promise<GuestResult> {
  const result = instrument(source)
  if ('error' in result)
    return result
  const reply = await runGuest(result.code, observer)
  if ('error' in reply) {
    if (reply.error === 'observer' && /^(?:Log|Event|Trace|Object)Limit$/.test(reply.message)) {
      return {
        error: 'capacity',
        message: '超出观察容量（500 个对象、5000 帧、200 条日志或 180 万字符），请缩短代码',
      }
    }
    if (reply.error === 'observer' && ['DynamicCode', 'UnsafeObserver'].includes(reply.message))
      return { error: 'unsupported', message: '不支持动态执行或改写观察器依赖的内置方法' }
    if (reply.error === 'observer')
      reply.error = 'runtime'
    if (reply.column && reply.line)
      reply.column = originalColumn(result.ranges, reply.line, reply.column)
    return reply
  }
  try {
    const data = decodeTrace(reply.value)
    if (data.events.length !== result.ranges.length)
      throw new Error('帧数不一致')
    return reply
  }
  catch {
    return { error: 'protocol', message: '记录不完整，请避免修改观察所需的内建方法' }
  }
}
