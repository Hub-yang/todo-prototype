<script setup lang="ts">
import { ref } from 'vue'
import { vFollowActive } from './followActive'

defineProps<{ items: { title: string, note: string }[], step: number, demo: boolean }>()
const emit = defineEmits<{ jump: [step: number] }>()
const open = ref(true)
</script>

<template>
  <section v-follow-active class="trace">
    <button class="file" :aria-expanded="open" @click="open = !open">
      <i class="i-ph-path-bold" />{{ demo ? '查找路径' : '教学步骤' }}
      <small>{{ step + Number(demo) }} / {{ items.length - Number(!demo) }}</small>
      <i class="i-ph-caret-down-bold" />
    </button>
    <div v-if="open" class="trail">
      <button v-for="(item, i) in items" :key="i" :class="{ done: i < step }" :aria-current="i === step ? 'step' : undefined" @click="emit('jump', i)">
        <span>{{ i + Number(demo) }}</span>
        <b>{{ item.title }}</b>
        <small v-if="item.note">{{ item.note }}</small>
      </button>
    </div>
  </section>
</template>
