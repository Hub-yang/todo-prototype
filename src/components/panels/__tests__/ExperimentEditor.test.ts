import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import Editor from '../ExperimentEditor.vue'

it('编辑和输入法不运行，快捷键、错误和停止', async () => {
  const w = mount(Editor, { props: { draft: '', status: 'idle' } })
  const input = w.get('textarea')
  await input.setValue('a')
  await input.trigger('keydown', { ctrlKey: true, key: 'Enter', isComposing: true })
  expect(w.emitted('run')).toBeUndefined()
  await input.trigger('keydown', { metaKey: true, key: 'Enter' })
  expect(w.emitted('run')).toHaveLength(1)
  await w.setProps({ status: 'running' })
  await w.get('[data-run]').trigger('click')
  expect(w.emitted('stop')).toHaveLength(1)
  await w.setProps({
    status: 'error',
    diagnostic: { error: 'syntax', message: '语法错误', line: 2, column: 3 },
  })
  expect(w.text()).toContain('2:3')
  w.unmount()
})

it('仅展示当前记录的原始片段，不修改输入光标', async () => {
  const w = mount(Editor, {
    props: { draft: 'let a=1; a++', status: 'success', line: 1, statement: 'a++', column: 10 },
  })
  expect(w.get('[data-statement]').text()).toContain('a++')
  expect(w.get('[data-statement]').text()).toContain('10')
  await w.setProps({ draft: 'new', previous: 'let a=1; a++', status: 'dirty' })
  expect(w.find('[data-statement]').exists()).toBe(false)
  w.unmount()
})
