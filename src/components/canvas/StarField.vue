<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { ref, watchEffect } from 'vue'
import { useTheme } from '~/composables/useTheme'

const canvas = ref<HTMLCanvasElement>()
const { width, height } = useElementSize(canvas)
const { theme } = useTheme()

// 固定种子让缩放与切换场景时的背景保持稳定。背景不进入播放时钟。
watchEffect(() => {
  const w = width.value
  const h = height.value
  const el = canvas.value
  if (!el || !w || !h || !theme.value)
    return
  const ctx = el.getContext('2d')
  if (!ctx)
    return
  const scale = Math.min(2, window.devicePixelRatio)
  el.width = w * scale
  el.height = h * scale
  ctx.scale(scale, scale)
  const style = getComputedStyle(el)
  const tone = style.getPropertyValue('--edge-proto').trim()
  let seed = 193
  function random() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  ctx.fillStyle = tone
  for (let i = 0; i < w * 0.43; i++) {
    const x = random() * w
    const y = random() * h
    const r = random()
    ctx.globalAlpha = 0.1 + r * 0.42
    ctx.fillRect(x, y, 1 + r, 1 + r)
    if (r > 0.974) {
      ctx.fillRect(x - 3, y, 7, 1)
      ctx.fillRect(x, y - 3, 1, 7)
    }
  }
  ctx.translate(w / 2, h * 0.529)
  ctx.rotate(-0.107)
  ctx.strokeStyle = tone
  for (const radius of [0.24, 0.33, 0.43, 0.442, 0.58]) {
    ctx.globalAlpha = 0.09
    ctx.beginPath()
    ctx.ellipse(0, 0, w * radius, h * radius * 0.895, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let i = 0; i < 1160; i++) {
    const a = random() * Math.PI * 2
    const radius = 0.433 + (random() - 0.5) * 0.095 * random()
    ctx.globalAlpha = random() * 0.33 * (0.5 + 0.5 * Math.cos(a * 2 + 0.9))
    ctx.fillRect(w * radius * Math.cos(a), h * radius * 0.895 * Math.sin(a), 1, 1)
  }
}, { flush: 'post' })
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" data-decoration />
</template>

<style scoped>
canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
