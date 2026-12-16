import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../App.vue'
import { createHistory } from '../core/history'
import { lookup } from '../core/lookup'
import { decodeTrace } from '../core/observation'
import raw from '../examples/generated.json'
import Examples from '../pages/examples/[id].vue'
import Lab from '../pages/lab.vue'
import Lesson from '../pages/s/[id].vue'

it('损坏引用和遗漏一跳必须检出', () => {
  const data = decodeTrace(raw['04-base'])
  const frame = createHistory(data).at(8)
  const a = lookup(frame, { start: 'before', key: 'voice' })
  expect(a.edgePath).toHaveLength(1)
  data.events[1].nodes.push(-1)
  expect(() => decodeTrace(JSON.stringify(data))).toThrow()
})
it('失败后恢复原案例位置，旧课 step 独立', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/examples/:id', component: Examples },
      { path: '/lab', component: Lab },
      { path: '/s/:id', component: Lesson },
    ],
  })
  await router.push('/examples/04?step=3&q=before')
  const factory = vi.fn(() => {
    throw new Error('blocked')
  })
  vi.stubGlobal('Worker', factory)
  const w = mount(App, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  try {
    await flushPromises()
    expect(w.get('[data-progress]').text()).toContain('3 / 5')
    await w.get('[data-fork]').trigger('click')
    await flushPromises()
    expect(factory).not.toHaveBeenCalled()
    await w.get('[data-run]').trigger('click')
    await flushPromises()
    expect(w.get('[role=alert]').text()).toContain('引擎')
    expect(w.get('[aria-label="导出图片"]').attributes('disabled')).toBeDefined()
    await w.get('nav button:nth-child(2)').trigger('click')
    await flushPromises()
    expect(w.get('[data-progress]').text()).toContain('3 / 5')
    await router.push('/s/c2?step=4')
    await flushPromises()
    expect(w.get('[data-progress]').text()).toContain('4 /')
  }
  finally {
    w.unmount()
    vi.unstubAllGlobals()
  }
})

it('自选查询带入实验，重复访问不执行脚本', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/examples/:id', component: Examples },
      { path: '/lab', component: Lab },
    ],
  })
  await router.push('/examples/04')
  const w = mount(App, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await w.get('[data-custom]').trigger('click')
  await w.get('[aria-label="属性名"]').setValue('toString')
  await w.get('.query-form').trigger('submit')
  expect(w.get('[data-custom]').text()).toContain('before.toString')
  await w.get('[data-fork]').trigger('click')
  await flushPromises()
  expect(w.get('[data-custom]').text()).toContain('before.toString')
  w.unmount()
})

it('空实验只提供可用操作，编辑代码后可以直接输入', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/lab', component: Lab }] })
  await router.push('/lab')
  const w = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  try {
    await w.get('.empty-lab button').trigger('click')
    await flushPromises()
    expect(document.activeElement === w.get('textarea').element).toBe(true)
    expect(w.find('[data-play], .queries, .px-zoom, [data-do=search]').exists()).toBe(false)
  }
  finally {
    w.unmount()
  }
})
