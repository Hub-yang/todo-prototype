<script setup lang="ts">
import type { Step } from '~/core'
import { useElementSize, useResizeObserver } from '@vueuse/core'
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  timeline?: boolean
  step: number
  total: number
  current: Step | null
  playing: boolean
  moving?: boolean
  loop?: boolean
  rate?: number
  demo?: boolean
}>()
const emit = defineEmits<{
  next: []
  prev: []
  togglePlay: []
  jump: [index: number]
  cycle: []
  explain: []
  speed: []
}>()
const folded = ref(false)
const info = ref<HTMLElement>()
const more = ref(false)
function measureText() {
  const box = info.value
  if (!box || folded.value || !box.clientHeight)
    return
  const text = box.querySelector('span')
  more.value = box.scrollHeight > box.clientHeight + 1 || (!!text && text.scrollHeight > text.clientHeight + 1)
}
// 按外框观察，避免全文按钮改变内边距时重复触发测量。
useResizeObserver(info, measureText, { box: 'border-box' })
watch(() => props.current?.narration, () => (more.value = false))
watch([() => props.current?.narration, folded], measureText, { flush: 'post' })
const track = ref<HTMLElement>()
const { width } = useElementSize(track)
const compact = computed(() => (props.total + 1) * 24 > (width.value || 172))
const label = computed(() => {
  if (props.playing)
    return '暂停'
  if (props.timeline)
    return props.step === props.total ? '重新播放' : '播放步骤'
  if (props.step === props.total && !props.moving)
    return props.total === 0 ? '重新查找' : '重播流向'
  return props.step || props.moving ? '继续查找' : '播放'
})
</script>

<template>
  <div :key="step" ref="info" class="px-info" :class="{ folded, more: more && !folded }" aria-live="polite">
    <strong>{{ current?.title ?? '初始状态' }}</strong>
    <span v-if="!folded">{{ current?.narration ?? '点击播放，或用左右方向键逐步查看。' }}</span>
    <button v-if="more && !folded" data-explain aria-haspopup="dialog" aria-label="展开完整讲解" @click="emit('explain')">
      全文
    </button>
    <button v-if="!demo" data-collapse :aria-expanded="!folded" title="折叠或展开讲解" aria-label="折叠或展开讲解" @click="folded = !folded">
      <i :class="folded ? 'i-ph-caret-up-bold' : 'i-ph-caret-down-bold'" />
    </button>
  </div>
  <div v-if="!timeline || total > 0" class="px-player">
    <span class="sr-only" data-progress>{{ demo ? step + 1 : step }} / {{ demo ? total + 1 : total }}</span>
    <button data-prev :disabled="step === 0" title="上一步" aria-label="上一步" @click="emit('prev')">
      <i class="i-ph-caret-left-bold" />
    </button>
    <button data-play class="px-play" :aria-label="label" :title="label" @click="emit('togglePlay')">
      <i :class="playing ? 'i-ph-pause-fill' : 'i-ph-play-fill'" /><em>{{ label }}</em>
    </button>
    <button data-next :disabled="step === total" title="下一步" aria-label="下一步" @click="emit('next')">
      <i class="i-ph-caret-right-bold" />
    </button>
    <div ref="track" class="px-progress" :class="{ 'range-progress': compact }">
      <template v-if="compact">
        <input :aria-label="timeline ? '语句位置' : '步骤位置'" :aria-valuetext="String(demo ? step + 1 : step)" type="range" min="0" :max="total" :value="step" @input="emit('jump', Number(($event.target as HTMLInputElement).value))">
        <output>{{ demo ? step + 1 : step }}/{{ demo ? total + 1 : total }}</output>
      </template>
      <template v-else>
        <button
          v-for="n in total + 1" :key="n" :aria-label="`第 ${demo ? n : n - 1} 步`"
          :aria-current="step === n - 1 ? 'step' : undefined" :class="{ done: n - 1 < step }" @click="emit('jump', n - 1)"
        >
          <span>{{ demo ? n : n - 1 }}</span>
        </button>
      </template>
    </div>
    <button data-do="loop" :aria-pressed="loop" title="循环播放" aria-label="循环播放" @click="emit('cycle')">
      <i class="i-ph-repeat-bold" />
    </button>
    <button data-do="speed" title="切换速度" aria-label="播放速度" @click="emit('speed')">
      {{ (rate ?? 1).toFixed(1) }}&times;
    </button>
  </div>
</template>

<style scoped>
.px-info { position: relative; overflow-y: auto; scrollbar-width: thin; }
.px-info:has([data-collapse]) { padding-right: 42px; display: flex; flex-direction: column; gap: 3px; padding-block: 6px; justify-content: safe center; }
.px-info:has([data-collapse]) strong { font-size: 15px; }
.px-screen .px-info.more { padding-right: 48px; }
.px-info.more:has([data-collapse]) { padding-right: 86px; }
.px-info.more span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.px-info.more [data-explain] { right: 4px; padding-inline: 6px; color: var(--tone); font-size: 12px; }
.px-info.more:has([data-collapse]) [data-explain] { right: 40px; }
@media (max-height: 700px) {
  .px-info.more span { -webkit-line-clamp: 1; }
  .px-info.more:has([data-collapse]) span { -webkit-line-clamp: 2; }
}
.px-info.folded strong { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.range-progress { gap: 5px; font: 12px var(--mono); }
.range-progress output { flex: none; font-variant-numeric: tabular-nums; }
.px-screen .range-progress input { width: 0; flex: 1; min-width: 0; padding: 0; accent-color: var(--tone); }
.px-info button { position: absolute; top: 4px; right: 0; }
.px-progress { min-width: 0; overflow-x: auto; scrollbar-width: thin; padding-block: 2px; }
</style>
