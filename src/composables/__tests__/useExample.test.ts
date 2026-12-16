import { flushPromises, mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import ExampleWorkbench from '../../components/ExampleWorkbench.vue'
import { parseExample } from '../useExample'

it('直达案例，默认结论', () => {
  expect(parseExample('01', {})).toMatchObject({ id: '01', step: 5, q: 'missing' })
  expect(parseExample('04', { step: '3', q: 'after' })).toMatchObject({ step: 3, q: 'after' })
  expect(parseExample('05', { variant: 'call' }).step).toBe(2)
})
it('未知、重复或越界参数均提示', () => {
  for (const q of [
    { q: ['x', 'x'] },
    { step: '0' },
    { variant: 'fake' },
    { extra: 'x' },
  ] as import('vue-router').LocationQuery[])
    expect(parseExample('01', q).notice).toBeTruthy()
  expect(parseExample('99', {})).toMatchObject({ id: '01', notice: expect.any(String) })
})

it('案例预设的步骤与查询回写当前地址，返回不会多一次历史', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/examples/:id', component: ExampleWorkbench }],
  })
  await router.push('/examples/08')
  await router.push('/examples/04')
  const w = mount(ExampleWorkbench, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await w.get('[data-query=after]').trigger('click')
  await flushPromises()
  await w.get('[data-prev]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ variant: 'base', step: '4', q: 'after' })
  router.back()
  await flushPromises()
  expect(router.currentRoute.value.path).toBe('/examples/08')
  w.unmount()
})

it('播放中版本对照使用当前画面，不连续写入地址', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/examples/:id', component: ExampleWorkbench }],
  })
  await router.push('/examples/05')
  const w = mount(ExampleWorkbench, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await w.get('[data-play]').trigger('click')
  expect(w.get('[data-progress]').text()).toBe('1 / 7')
  expect(router.currentRoute.value.fullPath).toBe('/examples/05')
  await w.get('select').setValue('call')
  await flushPromises()
  expect(w.get('[data-progress]').text()).toBe('1 / 2')
  w.unmount()
})

it('无效案例首次手动跳步后，地址恢复到实际案例', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/examples/:id', component: ExampleWorkbench }],
  })
  await router.push('/examples/99')
  const w = mount(ExampleWorkbench, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await w.get('[data-prev]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.path).toBe('/examples/01')
  expect(router.currentRoute.value.query.step).toBe('7')
  w.unmount()
})

it('跟随讲解时按关键帧选择查询，显式链接可以固定不同的查询', () => {
  expect(parseExample('06', {})).toMatchObject({ q: 'plus', pinned: false })
  expect(parseExample('06', { step: '3' })).toMatchObject({ q: 'kind' })
  expect(parseExample('06', { step: '4', q: 'kind' })).toMatchObject({ q: 'kind', pinned: true })
})
