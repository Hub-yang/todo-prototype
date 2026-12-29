<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { onBeforeUnmount, provide, ref } from 'vue'
import { experimentKey, useExperiment } from './composables/useExperiment'
import { createDisplaySettings } from './composables/useWorkbench'
import { createSession } from './runtime/session'
import '~/styles/workbench.css'

provide('displaySettings', createDisplaySettings())
provide('lastExample', ref(''))
const lab = useExperiment(createSession())
provide(experimentKey, lab)
onBeforeUnmount(lab.leave)
useEventListener(window, 'beforeunload', (e) => {
  if (lab.dirty.value) {
    e.preventDefault()
    e.returnValue = true
  }
})
// WebKit 点击按钮时不会自动聚焦，弹窗开启前记录真正的返回位置。
function focusOpener(event: MouseEvent) {
  if (event.target instanceof Element)
    event.target.closest<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="px-app board" @click.capture="focusOpener">
    <RouterView />
  </div>
</template>
