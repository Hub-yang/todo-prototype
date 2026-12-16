import type { Request } from './protocol'
import { trace } from './trace'

globalThis.onmessage = async ({ data }: MessageEvent<Request>) => {
  const { runId, source } = data
  try {
    globalThis.postMessage({ runId, ...(await trace(source)) })
  }
  catch {
    globalThis.postMessage({ runId, error: 'engine', message: '引擎加载失败，可切换至内置案例' })
  }
}
