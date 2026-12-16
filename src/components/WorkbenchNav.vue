<script setup lang="ts">
import { inject, ref } from 'vue'
import { useRouter } from 'vue-router'

defineProps<{ mode: 'fast' | 'course' | 'examples' | 'lab' }>()
const router = useRouter()
const last = inject('lastExample', ref(''))
</script>

<template>
  <nav aria-label="学习模式">
    <button :aria-pressed="mode === 'fast'" @click="router.push('/')">
      快速演示
    </button>
    <button :aria-pressed="mode === 'examples'" @click="router.push(last || '/examples/01')">
      八个案例
    </button>
    <button :aria-pressed="mode === 'lab'" @click="router.push('/lab')">
      自由实验
    </button>
  </nav>
</template>
