import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { useTheme } from '~/composables/useTheme'
import Home from '~/pages/index.vue'
import Lesson from '~/pages/s/[id].vue'
import { scenes } from '~/scenes'

async function openAt(url: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: Home },
    { path: '/s/:id', component: Lesson },
  ] })
  await router.push(url)
  const wrapper = mount(App, { global: { plugins: [router], stubs: { ProtoCanvas: true } } })
  await flushPromises()
  return { wrapper, router }
}

it('首页显示两跳命中，旧课程链接还原，换课不丢步骤', async () => {
  const { wrapper, router } = await openAt('/')
  expect(wrapper.get('.px-info').text()).toContain('在 Object.prototype 命中 toString')
  expect(wrapper.findAll('.trail button')).toHaveLength(3)
  await router.push('/s/b1?step=2')
  expect(wrapper.get('.px-info').text()).toContain('p1.say')
  await router.push('/s/c2?step=5')
  expect(wrapper.get('[data-progress]').text()).toContain('5 /')
  await router.push('/s/c2?step=1')
  expect(wrapper.get('[data-progress]').text()).toContain('1 /')
  wrapper.unmount()
})

it('共享原型链接还原屏蔽和表达式，非法值可回退', async () => {
  const { wrapper, router } = await openAt('/?mode=shared&q=1&own=1&step=1')
  expect(wrapper.get('[role=switch]').attributes('aria-checked')).toBe('true')
  expect(wrapper.get('.px-info').text()).toContain('p2 在共享原型')
  await router.push('/?mode=none&q=123&step=-2')
  expect(wrapper.get('.bar code').text()).toBe('p1.toString()')
  await wrapper.get('[data-do=own]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.own).toBe('1')
  expect(wrapper.get('.px-info').text()).toContain('屏蔽了原型方法')
  wrapper.unmount()
})

it('课程深链切换主题后步进不会退回旧配色', async () => {
  const { wrapper, router } = await openAt('/s/b1?step=1&theme=aurora')
  const { toggle, theme } = useTheme()
  toggle()
  await flushPromises()
  await wrapper.get('[data-next]').trigger('click')
  await flushPromises()
  expect(theme.value).toBe('neon')
  expect(router.currentRoute.value.query.theme).toBe('neon')
  wrapper.unmount()
})

it('课程目录中的每一课及每一步都能由地址恢复', async () => {
  const { router, wrapper } = await openAt('/')
  for (const scene of scenes) {
    for (const [i, title] of ['初始状态', ...scene.steps.map(s => s.title)].entries()) {
      await router.push(`/s/${scene.id}?step=${i}`)
      await flushPromises()
      expect(wrapper.get('.px-info strong').text()).toBe(title)
      expect(wrapper.get('[data-progress]').text()).toBe(`${i} / ${scene.steps.length}`)
    }
  }
  wrapper.unmount()
})

it('演示进度和界面一样从第一步计数', async () => {
  const { wrapper } = await openAt('/')
  expect(wrapper.get('[data-progress]').text()).toBe('3 / 3')
  wrapper.unmount()
})

it('走到 null 保留终点高亮，不产生属性命中', async () => {
  const { wrapper } = await openAt('/?mode=basic&q=3')
  const canvas = wrapper.getComponent({ name: 'ProtoCanvas' })
  expect(canvas.props('active')).toBe('null')
  expect(canvas.props('hit')).toBeUndefined()
  wrapper.unmount()
})

it('查看节点时分享摘要依然保留查找路径', async () => {
  const { wrapper } = await openAt('/')
  wrapper.getComponent({ name: 'ProtoCanvas' }).vm.$emit('inspect', 'p1')
  await wrapper.get('[aria-label="分享当前步骤"]').trigger('click')
  expect(wrapper.get('pre').text()).toContain('p1 / Person.prototype / Object.prototype')
  wrapper.unmount()
})

it('同一场景切换表达式会关闭已经过期的导出预览', async () => {
  const { wrapper, router } = await openAt('/?mode=basic&q=2')
  await wrapper.get('[aria-label="导出图片"]').trigger('click')
  expect(wrapper.find('dialog').exists()).toBe(true)
  await router.push('/?mode=basic&q=3')
  await flushPromises()
  expect(wrapper.find('dialog').exists()).toBe(false)
  wrapper.unmount()
})

it('实际内容宽 703px 时切换侧栏打开代码弹窗', async () => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private notify: (entries: unknown[]) => void) {}
    observe() {
      this.notify([{ contentRect: { width: 703, height: 660 } }])
    }

    disconnect() {}
  })
  try {
    const { wrapper } = await openAt('/')
    await wrapper.get('[aria-label="切换侧栏"]').trigger('click')
    expect(wrapper.find('dialog[aria-label="代码与路径"]').exists()).toBe(true)
    wrapper.unmount()
  }
  finally {
    vi.unstubAllGlobals()
  }
})

it('链尾为 null 时不引导学习者读取 null 的属性', async () => {
  const { wrapper } = await openAt('/?mode=basic&q=3&step=2')
  expect(wrapper.get('.px-info').text()).toContain('原型是 null')
  wrapper.unmount()
})

it('内置对象课程按实际操作提示属性查看入口', async () => {
  const { wrapper } = await openAt('/s/d2?step=1')
  expect(wrapper.get('.px-info').text()).toContain('底栏')
  wrapper.unmount()
})

it('课程引用支持聚焦和取消，关联边亮起且不会启动播放', async () => {
  const { wrapper } = await openAt('/s/c3?step=4')
  const canvas = wrapper.getComponent({ name: 'ProtoCanvas' })
  canvas.vm.$emit('focusRef', 'Dog.prototype')
  await flushPromises()
  expect(canvas.props('selected')).toBe('Dog.prototype')
  expect(canvas.props('highlightedEdges')).toContain('e-dogproto-animalproto')
  expect(canvas.props('highlightedEdges')).not.toContain('e-cat-proto')
  expect(canvas.props('flowingEdges')).toEqual([])
  await wrapper.get('[aria-label="取消聚焦"]').trigger('click')
  expect(canvas.props('selected')).toBe('')
  expect(wrapper.get('[data-progress]').text()).toBe('4 / 4')
  wrapper.unmount()
})

it.each([['/', 'p1.toString()', '第 3 步'], ['/s/c3?step=0', 'instanceof 到底在比什么', '初始状态']])('导出 %s 与界面标题、步骤一致', async (url, title, step) => {
  const { wrapper } = await openAt(url)
  await wrapper.get('[aria-label="导出图片"]').trigger('click')
  const caption = wrapper.getComponent({ name: 'ExportButton' }).props('caption')
  expect(caption).toEqual({ title, conclusion: expect.stringContaining(step) })
  wrapper.unmount()
})

it('旧课导航显示编号并可直接返回演示', async () => {
  const { wrapper } = await openAt('/s/c3')
  expect(wrapper.get('[data-do=choose]').text()).toContain('C3')
  expect(wrapper.get('.quick-scenes').text()).toContain('返回演示')
  wrapper.unmount()
})
