<script setup lang="ts">
import type { Query } from '../core/lookup'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useExample } from '../composables/useExample'
import { buildExampleLink } from '../composables/useExampleLink'
import { useLab } from '../composables/useExperiment'
import { decodeTrace } from '../core/observation'
import { definitions } from '../examples/catalog'
import raw from '../examples/generated.json'
import StudioDialog from './StudioDialog.vue'
import TraceBoard from './TraceBoard.vue'

const shortTitles: Record<string, string> = {
  '02': '02 new',
  '04': '04 替换原型',
  '05': '05 继承',
  '06': '06 类与 super',
  '08': '08 空原型字典',
}
const variantLabels: Record<string, string> = { '普通构造': '构造', '尝试 new 箭头': '箭头', '接上原型': '原型', '只用 call': 'call' }
const base = location.href
const router = useRouter()
const { item, variant, query, selection, index, changeVariant, syncStep, selectQuery } = useExample()
const records: Record<string, string> = raw
const data = computed(() => decodeTrace(records[`${item.value.id}-${variant.value.id}`]))
function navigate(id: string, close: () => void) {
  close()
  router.push(`/examples/${id}`)
}
const lab = useLab()
const confirming = ref(false)
const pendingQuery = ref<Query>()
function fork(selected?: Query, force = false) {
  pendingQuery.value = selected
  if (!lab)
    return
  confirming.value = !lab.loadCase(
    { source: variant.value.source, record: data.value, query: selected ?? query.value },
    force,
  )
  if (!confirming.value)
    router.push('/lab')
}
</script>

<template>
  <TraceBoard
    :key="item.id + variant.id"
    :title="`${item.id} · ${item.title}`"
    :short-title="shortTitles[item.id]"
    :record="data"
    :source="variant.source"
    :steps="variant.steps"
    :queries="variant.queries"
    :query="query"
    :step="index"
    :pinned="selection.pinned"
    :notice="selection.notice"
    :link="buildExampleLink(selection, base)"
    @step="syncStep"
    @dismiss="selection.notice = undefined"
    @query="selectQuery"
  >
    <template #fork="{ close, activeQuery }">
      <button
        :aria-haspopup="lab?.draft.value && lab.draft.value !== variant.source ? 'dialog' : undefined"
        data-fork
        @click="
          () => {
            close()
            fork(activeQuery)
          }
        "
      >
        <i class="i-ph-code-bold" />在实验中修改
      </button>
    </template>
    <template #dialogs>
      <StudioDialog v-if="confirming" title="替换现有草稿？" @close="confirming = false">
        <button @click="confirming = false">
          保留草稿
        </button>
        <button @click="fork(pendingQuery, true)">
          替换并载入
        </button>
      </StudioDialog>
    </template>
    <template #directory="{ close }">
      <button
        v-for="entry in definitions"
        :key="entry.id"
        class="case-entry"
        :data-example="entry.id"
        :aria-pressed="entry === item"
        @click="navigate(entry.id, close)"
      >
        <b>{{ entry.id }} · {{ entry.title }}</b><small>{{ entry.question }}</small>
      </button>
    </template>
    <template #variant="{ narrow }">
      <select
        v-if="item.variants.length > 1"
        aria-label="对照版本"
        :title="variant.label"
        :value="variant.id"
        @change="changeVariant(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="v in item.variants" :key="v.id" :value="v.id">
          {{ narrow ? variantLabels[v.label] ?? v.label : v.label }}
        </option>
      </select>
    </template>
  </TraceBoard>
</template>
