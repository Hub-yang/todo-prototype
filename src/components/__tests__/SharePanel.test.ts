import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import SharePanel from '../SharePanel.vue'

it('剪贴板拒绝时仍可以手动复制链接和摘要', async () => {
  const clipboard = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
  try {
    const w = mount(SharePanel, { props: { url: 'https://example.test/#/s/b1?step=2', summary: '命中 say' } })
    await w.get('[data-share]').trigger('click')
    expect(w.get('textarea').element.value).toContain('step=2')
    expect(w.text()).toContain('手动复制')
    await w.get('[data-summary]').trigger('click')
    expect(w.get('textarea').element.value).toBe('命中 say')
  }
  finally {
    clipboard.mockRestore()
  }
})
