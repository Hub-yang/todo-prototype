import { expect, it } from 'vitest'
import { parseExample } from '../useExample'
import { buildExampleLink } from '../useExampleLink'

it('链接只保留案例白名单和步骤，不携带页参数或实验内容', () => {
  const s = parseExample('04', { variant: 'base', step: '3', q: 'before' })
  const url = buildExampleLink(s, 'https://local/app/?SECRET#/lab')
  expect(url).toBe('https://local/app/#/examples/04?variant=base&step=3&q=before')
  expect(parseExample('04', Object.fromEntries(new URLSearchParams(url.split('?')[1])))).toEqual(s)
  expect(buildExampleLink({ ...s, q: 'SECRET' }, url)).not.toContain('SECRET')
})
