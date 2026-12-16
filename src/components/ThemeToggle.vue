<script setup lang="ts">
import { useTheme } from '~/composables/useTheme'

const { theme, toggle } = useTheme()
</script>

<template>
  <button data-theme-toggle :aria-label="theme === 'aurora' ? '切换到霓虹主题' : '切换到极光主题'" @click="toggle">
    <i data-theme-icon :class="theme === 'aurora' ? 'i-ph-sun-bold' : 'i-ph-moon-stars-bold'" />
    {{ theme === 'aurora' ? '极光 · 薄荷' : '霓虹' }}
  </button>
</template>
