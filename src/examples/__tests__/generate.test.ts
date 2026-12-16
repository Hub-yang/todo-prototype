import type { CaseDefinition } from '../catalog'
// @vitest-environment node
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createHistory } from '../../core/history'
import { lookup } from '../../core/lookup'
import { decodeTrace } from '../../core/observation'
import { trace } from '../../runtime/trace'
import { definitions } from '../catalog'

async function buildCases(list: CaseDefinition[]) {
  const records: Record<string, string> = {}
  for (const item of list) {
    expect(item.id).toMatch(/^0[1-8]$/)
    for (const v of item.variants) {
      const id = `${item.id}-${v.id}`
      expect(records[id]).toBeUndefined()
      const r = await trace(v.source)
      if ('error' in r)
        throw new Error(`${id} ${r.message}`)
      const history = createHistory(decodeTrace(r.value))
      expect(new Set(v.steps.map(s => s.name)).size).toBe(v.steps.length)
      expect(new Set(v.queries.map(q => q.id)).size).toBe(v.queries.length)
      for (const step of v.steps) {
        const frame = history.at(step.index)
        expect(frame.line, id).toBe(step.line)
        expect(frame.end).toBeGreaterThanOrEqual(step.line)
      }
      const last = history.at(v.steps.at(-1)!.index)
      expect(v.steps.at(-1)!.index).toBe(history.length - 1)
      for (const q of v.queries) {
        const answer = lookup(last, q)
        expect(answer.status, `${id} ${q.id}`).not.toBe('absent')
        if (q.expected !== undefined)
          expect(answer.row?.value, `${id} ${q.id}`).toBe(q.expected)
      }
      records[id] = r.value
    }
  }
  return records
}
it('篡改预期 voice 会阻止生成', async () => {
  const cat = structuredClone(definitions.find(d => d.id === '04')!)
  cat.variants[0].queries[0].expected = '"wrong"'
  await expect(buildCases([cat])).rejects.toThrow(/before/)
})
it('重新生成与随包记录一致', async () => {
  const path = new URL('../generated.json', import.meta.url)
  const data = `${JSON.stringify(await buildCases(definitions), null, 2)}\n`
  if (process.env.UPDATE_EXAMPLES === '1') {
    const tmp = new URL('../generated.tmp', import.meta.url)
    writeFileSync(tmp, data)
    renameSync(tmp, path)
  }
  expect(readFileSync(path, 'utf8') === data).toBe(true)
})
