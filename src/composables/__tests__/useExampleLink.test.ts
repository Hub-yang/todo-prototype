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

it('跟随时分享当前帧的实际查询，不泄露自选内容', () => {
  const link = buildExampleLink(parseExample('06', {}), 'https://local/')
  expect(link).toContain('step=4&q=plus')
})

it('旧链接第五步依然是末步，新增步骤使用独立的分享编号', () => {
  expect(parseExample('01', { step: '5' })).toMatchObject({ q: 'missing', step: 5 })
  expect(parseExample('01', { step: '6' })).toMatchObject({ q: 'x', step: 6 })
  expect(parseExample('05', { step: '7' })).toMatchObject({ q: 'method', step: 7 })
})
