import type { Ref } from 'vue'
import type { NavigationGuard } from 'vue-router'
import { onKeyStroke } from '@vueuse/core'
import { inject, reactive } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'

export function usePanelBack(screen: Ref<HTMLElement | undefined>) {
  const router = useRouter()
  const guard: NavigationGuard = (to) => {
    // 前进或后退时地址已经改变。主题、播放等主动写回地址时保持面板打开。
    if (router.options.history.location !== to.fullPath)
      return
    // 确认框排在抽屉之后，沿用各自的 Esc 关闭逻辑，每次只退出一层。
    const dialogs = screen.value?.querySelectorAll('dialog[open]')
    if (dialogs?.length) {
      dialogs[dialogs.length - 1].dispatchEvent(new Event('cancel', { cancelable: true }))
      return false
    }
  }
  onBeforeRouteLeave(guard)
  onBeforeRouteUpdate(guard)
}

export function createDisplaySettings() {
  return reactive({ stars: true, particles: true, labels: true })
}

export function useDisplaySettings() {
  return inject('displaySettings', createDisplaySettings, true)
}

export function usePlayerKeys(handle: (key: string) => void) {
  onKeyStroke(['ArrowLeft', 'ArrowRight', ' ', 'Escape'], (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey)
      return
    if (event.target instanceof Element) {
      if (event.target.closest('dialog, input, textarea, select, [contenteditable]'))
        return
      if (event.key === ' ' && event.target.closest('button, a, [role=button]'))
        return
    }
    if (event.key !== 'Escape' && window.getSelection()?.toString())
      return
    event.preventDefault()
    handle(event.key)
  })
}
