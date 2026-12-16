import type { GuestResult } from './engine'
import { limits } from './limits'

export interface Request {
  runId: number
  source: string
}
export type RunReply = GuestResult
export function readReply(data: unknown, runId: number): RunReply | undefined {
  if (!data || typeof data !== 'object' || !('runId' in data) || data.runId !== runId)
    return
  if ('value' in data && typeof data.value === 'string' && data.value.length <= limits.records)
    return { value: data.value }
  if (
    'error' in data
    && typeof data.error === 'string'
    && 'message' in data
    && typeof data.message === 'string'
    && data.message.length <= 2048
  ) {
    return {
      error: data.error,
      message: data.message,
      line: 'line' in data && typeof data.line === 'number' ? data.line : undefined,
      column: 'column' in data && typeof data.column === 'number' ? data.column : undefined,
    }
  }
}
