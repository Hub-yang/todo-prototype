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
</script>

<template>
  <div class="px-app board">
    <RouterView />
  </div>
</template>
