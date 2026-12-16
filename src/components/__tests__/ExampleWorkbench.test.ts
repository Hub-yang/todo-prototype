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

it('关键帧查询可以固定并恢复跟随，记录始终对应语句', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/examples/:id', component: ExampleWorkbench }] })
  await router.push('/examples/06')
  const w = mount(ExampleWorkbench, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  const active = () => w.get('[data-query][aria-pressed=true]').attributes('data-query')
  expect(active()).toBe('plus')
  expect(w.get('.lookup summary').text()).toContain('value = 8')
  await w.get('[data-prev]').trigger('click')
  await flushPromises()
  expect(active()).toBe('kind')
  await w.get('[data-query=read]').trigger('click')
  await flushPromises()
  await w.get('[data-next]').trigger('click')
  await flushPromises()
  expect(active()).toBe('read')
  expect(w.get('.lookup summary').text()).toContain('value = 8')
  await w.get('[data-follow]').trigger('click')
  await flushPromises()
  expect(active()).toBe('plus')
  w.unmount()
})

it('箭头属性、函数调用和继承的构造器分别说明来源', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/examples/:id', component: ExampleWorkbench }] })
  await router.push('/examples/02?variant=error')
  const w = mount(ExampleWorkbench, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  expect(w.get('.lookup summary').text()).toContain('reason = "TypeError"')
  expect(w.get('.stage [role=status]').text()).not.toContain('TypeError')
  await router.push('/examples/04?q=ctor')
  await flushPromises()
  expect(w.get('.stage [role=status]').text()).toContain('ƒ Object')
  w.unmount()
})

it('跟随播放时打开分享，暂停同步地址不会误关弹窗', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/examples/:id', component: ExampleWorkbench }] })
  await router.push('/examples/01')
  const w = mount({ template: '<RouterView />' }, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await flushPromises()
  await w.get('[data-play]').trigger('click')
  await flushPromises()
  await w.get('[aria-label=分享当前步骤]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ variant: 'base', step: '1' })
  expect(w.get('dialog').text()).toContain('分享')
  w.unmount()
})
