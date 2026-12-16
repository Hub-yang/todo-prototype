import { onKeyStroke } from '@vueuse/core'
import { inject, reactive } from 'vue'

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
