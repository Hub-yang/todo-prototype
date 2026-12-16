import { beforeEach, describe, expect, it, vi } from 'vitest'

// 显式写出参数签名，否则 vi.fn 会把参数元组推导成空，mock.calls[0][n] 无法取值
const toPng = vi.fn(
  async (_el: HTMLElement, _options?: Record<string, unknown>) => 'data:image/png;base64,AAAA',
)
vi.mock('html-to-image', () => ({
  toPng: (el: HTMLElement, options?: Record<string, unknown>) => toPng(el, options),
}))

const { exportPng } = await import('../exportImage')

describe('exportPng', () => {
  beforeEach(() => {
    toPng.mockClear()
    toPng.mockImplementation(async () => 'data:image/png;base64,AAAA')
    document.documentElement.dataset.theme = 'aurora'
  })

  it('仅离屏副本切到 paper 主题，主页面始终保持原色', async () => {
    let themeDuringExport = ''
    toPng.mockImplementationOnce(async (el) => {
      expect(el.closest('[data-theme]')?.getAttribute('data-theme')).toBe('paper')
      themeDuringExport = document.documentElement.dataset.theme ?? ''
      return 'data:image/png;base64,AAAA'
    })

    await exportPng(document.createElement('div'), 'test.png')

    expect(themeDuringExport).toBe('aurora')
    expect(document.documentElement.dataset.theme).toBe('aurora')
  })

  it('导出失败时也必须还原主题，否则用户会莫名停在白色主题里', async () => {
    toPng.mockRejectedValueOnce(new Error('boom'))
    await expect(exportPng(document.createElement('div'), 'test.png')).rejects.toThrow('boom')
    expect(document.documentElement.dataset.theme).toBe('aurora')
  })

  it('按 2 倍像素比导出，保证贴进博文足够清晰', async () => {
    await exportPng(document.createElement('div'), 'test.png')
    expect(toPng.mock.calls[0][1]).toMatchObject({ pixelRatio: 2 })
  })

  it('用传入的文件名触发下载', async () => {
    const click = vi.fn()
    const realCreate = document.createElement.bind(document)
    const spy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = realCreate(tag) as HTMLAnchorElement
      if (tag === 'a')
        el.click = click
      return el
    })

    await exportPng(realCreate('div'), 'a2-step3.png')

    expect(click).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('只克隆传入画布，结束后释放副本', async () => {
    const el = document.createElement('section')
    el.textContent = '当前画布'
    await exportPng(el, 'x.png')
    const copy = toPng.mock.calls[0][0]
    expect(copy).not.toBe(el)
    expect(copy.textContent).toBe('当前画布')
    expect(copy.isConnected).toBe(false)
  })

  it('导出卡住时会超时报错，并且照样还原主题', async () => {
    // 真实环境中 html-to-image 可能一直不 resolve；没有超时兜底的话，
    // 用户会永远卡在白色的 paper 主题里，按钮也一直是「导出中…」
    toPng.mockImplementationOnce(() => new Promise(() => {}))

    await expect(
      exportPng(document.createElement('div'), 'x.png', { timeoutMs: 50 }),
    ).rejects.toThrow(/超时/)

    expect(document.documentElement.dataset.theme).toBe('aurora')
  })

  it('不使用 cacheBust：它会重新拉取每个引用资源，任何一个挂起都会卡死导出', async () => {
    await exportPng(document.createElement('div'), 'x.png')
    expect(toPng.mock.calls[0][1]).not.toHaveProperty('cacheBust', true)
  })

  it('标签页不可见、requestAnimationFrame 停摆时，导出照样能完成', async () => {
    // 浏览器在标签页隐藏时会暂停 rAF。若用它来等待样式生效，
    // 用户导出途中切走标签，导出就会永久卡住、主题停在白色 paper。
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0)

    await expect(
      exportPng(document.createElement('div'), 'x.png', { timeoutMs: 500 }),
    ).resolves.toBeUndefined()

    expect(document.documentElement.dataset.theme).toBe('aurora')
    raf.mockRestore()
  })
})

it('超时后即使截图成功也不下载', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  try {
    let finish!: (value: string) => void
    toPng.mockImplementationOnce(() => new Promise<string>((resolve) => {
      finish = resolve
    }))
    await expect(exportPng(document.createElement('div'), 'late.png', { timeoutMs: 70 })).rejects.toThrow(/超时/)
    finish('data:image/png;base64,AAAA')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(click).not.toHaveBeenCalled()
  }
  finally {
    click.mockRestore()
  }
})

it('导出时在实际路径上保留透明填充、描边和箭头颜色', async () => {
  const el = document.createElement('section')
  el.innerHTML = '<svg><path style="fill:none;stroke:blue"></path><path style="fill:red"></path></svg>'
  toPng.mockClear()
  await exportPng(el, 'x.png', { preview: true })
  const paths = toPng.mock.calls[0][0].querySelectorAll('path')
  expect(paths[0].getAttribute('fill')).toBe('none')
  expect(paths[0].getAttribute('stroke')).toBeTruthy()
  expect(paths[1].getAttribute('fill')).toBeTruthy()
})

it.each(['aurora', 'paper'] as const)('导出 %s 带标题与步骤结论，仅出现在离屏副本', async (theme) => {
  const el = document.createElement('section')
  el.textContent = '画布'
  const caption = { title: 'p1.toString()', conclusion: '第 3 步 · 在 Object.prototype 命中 toString' }
  toPng.mockImplementationOnce(async (frame) => {
    expect(frame.textContent).toBe(`${caption.title}画布${caption.conclusion}`)
    expect(frame.closest('[data-theme]')?.getAttribute('data-theme')).toBe(theme)
    return 'data:image/png;base64,AAAA'
  })
  await exportPng(el, 'a.png', { theme, caption, preview: true })
  expect(el.textContent).toBe('画布')
  expect(document.querySelector('.export-host')).toBeNull()
})

it('取消过期预览立即释放副本，迟到结果不再生效', async () => {
  const controller = new AbortController()
  let resolve!: (value: string) => void
  toPng.mockImplementationOnce(() => new Promise<string>((done) => {
    resolve = done
  }))
  const task = exportPng(document.createElement('div'), 'late.png', { preview: true, signal: controller.signal })
  await vi.waitFor(() => expect(resolve).toBeTypeOf('function'))
  controller.abort()
  expect(document.querySelector('.export-host')).toBeNull()
  resolve('data:image/png;base64,AAAA')
  await expect(task).rejects.toMatchObject({ name: 'AbortError' })
})
