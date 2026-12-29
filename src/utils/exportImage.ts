import type { ThemeName } from '~/composables/useTheme'

/** 导出兜底超时：截图卡住时也必须释放离屏副本 */
const DEFAULT_TIMEOUT_MS = 15000

export interface ExportOptions {
  caption?: { title: string, conclusion: string }
  timeoutMs?: number
  theme?: ThemeName
  preview?: boolean
  signal?: AbortSignal
}

async function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`导出超时（${ms}ms）`)), ms)
  })

  try {
    return await Promise.race([task, timeout])
  }
  finally {
    clearTimeout(timer)
  }
}

// html-to-image 整棵克隆 SVG，不会逐个复制内部 path 的样式。
// 固化已解析的值，否则开放曲线在 PNG 中会按默认黑色闭合填充。
function preserveEdges(copy: HTMLElement) {
  copy.querySelectorAll('.vue-flow__edge-interaction').forEach(el => el.remove())
  for (const shape of copy.querySelectorAll('svg path, svg circle')) {
    const style = getComputedStyle(shape)
    if (style.display === 'none') {
      shape.remove()
      continue
    }
    for (const name of ['stroke', 'stroke-width', 'stroke-dasharray', 'fill', 'opacity', 'stroke-linecap']) {
      const value = style.getPropertyValue(name)
      if (value)
        shape.setAttribute(name, value)
    }
  }
}

/** 克隆完整的画布样式上下文，切换纸张主题不会闪白或污染主题存储。 */
export async function exportPng(el: HTMLElement, filename: string, options: ExportOptions = {}) {
  const host = document.createElement('div')
  host.className = 'px-app export-host'
  host.dataset.theme = options.theme ?? 'paper'
  host.setAttribute('aria-hidden', 'true')
  host.inert = true
  host.style.width = `${el.closest('.px-app')?.clientWidth || el.clientWidth}px`
  const screen = document.createElement('div')
  screen.className = el.closest('.px-screen')?.className ?? 'px-screen'
  const copy = el.cloneNode(true) as HTMLElement
  copy.style.width = `${el.clientWidth}px`
  copy.style.height = `${el.clientHeight}px`
  const sources = el.querySelectorAll('canvas')
  copy.querySelectorAll('canvas').forEach((c, i) => {
    if (host.dataset.theme === 'paper')
      c.remove()
    else
      c.getContext('2d')?.drawImage(sources[i], 0, 0)
  })
  let frame = copy
  if (options.caption) {
    frame = document.createElement('div')
    frame.className = 'export-frame'
    frame.style.width = copy.style.width
    const title = document.createElement('strong')
    title.textContent = options.caption.title
    const conclusion = document.createElement('div')
    conclusion.textContent = options.caption.conclusion
    frame.append(title, copy, conclusion)
  }
  screen.append(frame)
  host.append(screen)
  const signal = options.signal
  const clear = () => host.remove()
  signal?.throwIfAborted()
  document.body.append(host)
  signal?.addEventListener('abort', clear, { once: true })
  try {
    preserveEdges(copy)
    const render = async () => {
      const { toPng } = await import('html-to-image')
      signal?.throwIfAborted()
      // WebKit 会把角形和圆角合成无法读回的 corner 简写。保留原始半径即可。
      const includeStyleProperties = Array.from(getComputedStyle(document.documentElement))
        .filter(name => !name.startsWith('corner-'))
      return toPng(frame, { pixelRatio: 2, skipFonts: true, includeStyleProperties })
    }
    // 只有仍然有效的任务能走到下载分支，迟到的截图只会被丢弃。
    const data = await withTimeout(render(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    signal?.throwIfAborted()
    if (options.preview)
      return data
    const link = document.createElement('a')
    link.download = filename
    link.href = data
    link.click()
  }
  finally {
    clear()
    signal?.removeEventListener('abort', clear)
  }
}
