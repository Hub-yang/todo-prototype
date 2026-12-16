<script setup lang="ts">
import { computed, ref } from 'vue'
import { vFollowActive } from './followActive'

const props = defineProps<{
  steps?: number[]
  code: string
  highlight?: [number, number]
  choices?: string[]
  selected?: number
}>()
const emit = defineEmits<{ choose: [index: number], seek: [line: number] }>()
const collapsed = ref(false)
const tokens = computed(() => props.code.split('\n').map(line =>
  line.split(/(\/\/.*|'[^']*'|"[^"]*"|\b(?:function|class|const|this|let|new|extends|return|true|false|null|undefined|instanceof|\d+)\b|=>|\b\w+(?=\())/g)
    .filter(Boolean)
    .map(text => ({
      text,
      tag: /^[\d'"]/.test(text) ? 'u' : /^(?:function|class|const|this|let|new|extends|return|true|false|null|undefined|instanceof|=>)$/.test(text) ? 'b' : /^\w+$/.test(text) ? 'em' : 'span',
    }))))
</script>

<template>
  <section v-follow-active class="deck">
    <button class="file" data-collapse :aria-expanded="!collapsed" aria-label="示例代码" @click="collapsed = !collapsed">
      <i class="fold" :class="collapsed ? 'i-ph-caret-right-bold' : 'i-ph-caret-down-bold'" />
      <i class="i-ph-code-bold" />示例代码
    </button>
    <template v-if="!collapsed">
      <div class="snippet">
        <div v-for="(line, i) in tokens" :key="i" :data-line="i + 1" :role="steps?.includes(i + 1) ? 'button' : undefined" :tabindex="steps?.includes(i + 1) ? 0 : undefined" :data-active="!!highlight && i + 1 >= highlight[0] && i + 1 <= highlight[1]" @click="emit('seek', i + 1)" @keydown.enter="emit('seek', i + 1)" @keydown.space.prevent="emit('seek', i + 1)">
          <component :is="part.tag" v-for="(part, j) in line" :key="j">
            {{ part.text }}
          </component>
        </div>
      </div>
      <div v-if="choices" class="pick">
        <button v-for="(text, i) in choices" :key="text" :aria-pressed="i === selected" @click="emit('choose', i)">
          <em>{{ text }}</em>
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.file .fold { order: 1; margin-left: auto; color: var(--dim); font-size: 13px; }
.file i:last-child { margin-left: 0; color: var(--tone); font-size: 16px; transform: none; }
.snippet { overflow-x: auto; scrollbar-width: thin; }
[data-active=true] { background: var(--soft); box-shadow: inset 2px 0 var(--tone); border-radius: 5px; }
</style>
