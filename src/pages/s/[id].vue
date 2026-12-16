<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Workbench from '~/components/Workbench.vue'
import { getScene, scenes } from '~/scenes'

const route = useRoute()
const lesson = computed(() => getScene(String(route.params.id)) ?? scenes[0])
</script>

<template>
  <Workbench :lesson="lesson" />
</template>
