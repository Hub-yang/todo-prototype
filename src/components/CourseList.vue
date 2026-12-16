<script setup lang="ts">
import { sceneGroups } from '~/scenes'

defineProps<{ active?: string }>()
defineEmits<{ close: [] }>()
</script>

<template>
  <div v-for="group in sceneGroups" :key="group.id" class="group-list">
    <strong>{{ group.id }}&emsp;{{ group.title }}</strong>
    <RouterLink v-for="s in group.scenes" :key="s.id" :to="`/s/${s.id}`" :aria-current="active === s.id ? 'page' : undefined" @click="$emit('close')">
      <code>{{ s.id }}</code>{{ s.title }}
    </RouterLink>
  </div>
</template>

<style scoped>
.group-list { margin-top: 15px; }
.group-list strong { color: var(--dim); font-size: 12px; }
.px-dialog .group-list a { display: flex; background: transparent; justify-content: start !important; color: var(--text); margin: 2px 0; padding-inline: 10px; font-weight: 500; gap: 14px; }
.px-dialog .group-list a:is(:hover,[aria-current=page]) { background: var(--soft); }
.group-list code { color: var(--tone); }
</style>
