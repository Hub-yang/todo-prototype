import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

const exportPng = vi.fn(async () => 'data:image/png;base64,AAAA')
vi.mock('~/utils/exportImage', () => ({ exportPng: () => exportPng() }))

const { default: ExportButton } = await import('../ExportButton.vue')

function mountButton() {
  return mount(ExportButton, {
    props: { target: document.createElement('div'), filename: 'a.png' },
  })
}

describe('exportButton', () => {
  it('常态显示下载图标与文案', async () => {
    const w = mountButton()
    await vi.waitFor(() => expect(w.find('[data-icon]').classes()).toContain('i-ph-download-simple-bold'))
    expect(w.text()).toContain('保存 PNG')
  })

  it('导出失败时换成警告图标', async () => {
    exportPng.mockRejectedValueOnce(new Error('boom'))

    const w = mountButton()

    await vi.waitFor(() => expect(w.text()).toContain('导出失败'))

    expect(w.find('[data-icon]').classes()).toContain('i-ph-warning-circle-bold')
    await w.get('[data-icon]').trigger('click')
    await vi.waitFor(() => expect(w.find('img').exists()).toBe(true))
  })
})

it('先显示当前配色预览再保存，支持纸张主题', async () => {
  const w = mountButton()
  await vi.waitFor(() => expect(w.find('[download="a.png"]').exists()).toBe(true), { timeout: 250 })
  expect(w.get('img').attributes('src')).toContain('data:image/png')
  expect(w.text()).toContain('博客浅色')
})
