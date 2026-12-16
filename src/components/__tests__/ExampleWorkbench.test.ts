import { flushPromises, mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import ExampleWorkbench from '../ExampleWorkbench.vue'

it('案例默认结论，选择 after，回退时不偷偷切到 before', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/examples/:id', component: ExampleWorkbench }],
  })
  await router.push('/examples/04')
  const w = mount(ExampleWorkbench, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await flushPromises()
  expect(w.get('.px-info').text()).toContain('false')
  await w.get('[data-query="after"]').trigger('click')
  expect(w.get('[data-result]').text()).toContain('new')
  await w.get('[data-line="3"]').trigger('click')
  expect(w.text()).toContain('尚未创建')
  await w.get('[aria-label="搜索节点"]').trigger('click')
  expect(w.get('.list').text()).toContain('Function.prototype')
  await w.get('[aria-label=关闭]').trigger('click')
  await w.get('.view-mode').trigger('click')
  expect(w.get('.view-mode').text()).toContain('路径')
  w.unmount()
})

it('定位路径不改查询，搜索同一预设后仍可分享，结果独立于讲解', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/examples/:id', component: ExampleWorkbench }],
  })
  await router.push('/examples/04')
  const w = mount(ExampleWorkbench, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await w.findAll('.lookup button').find(b => b.text().includes('Cat.prototype'))!.trigger('click')
  expect(w.get('[data-query=before]').attributes('aria-pressed')).toBe('true')
  await w.get('[data-do=search]').trigger('click')
  await w.findAll('[data-hit]').find(b => b.text() === 'after')!.trigger('click')
  expect(w.get('[data-query=after]').attributes('aria-pressed')).toBe('true')
  expect(w.get('[aria-label=分享当前步骤]').attributes('disabled')).toBeUndefined()
  await w.get('[data-query=ctor]').trigger('click')
  expect(w.get('.stage [role=status]').text()).toContain('Object.prototype')
  await router.push('/examples/08?q=dict')
  await flushPromises()
  expect(w.get('.stage [role=status]').text()).toContain('未命中')
  w.unmount()
})
