<script setup lang="ts">
import type { Query } from '../core/lookup'
import type { Trace } from '../core/observation'
import { onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import ExperimentEditor from '../components/panels/ExperimentEditor.vue'
import StudioDialog from '../components/StudioDialog.vue'
import TraceBoard from '../components/TraceBoard.vue'
import { useLab } from '../composables/useExperiment'
import { decodeTrace } from '../core/observation'
import { definitions } from '../examples/catalog'
import raw from '../examples/generated.json'

const router = useRouter()
const lab = useLab()!
const { draft, status, diagnostic, original, lastSuccess, stale, step } = lab
const empty: Trace = { version: 1, events: [], pool: [], logs: [] }
const blank: Query = { start: '', key: '' }
const confirming = ref(false)
function load(force = false) {
  const v = definitions[3].variants[0]
  const seed = original.value ?? {
    source: v.source,
    record: decodeTrace(raw['04-base']),
    query: v.queries[0],
  }
  confirming.value = !lab.loadCase(seed, force)
}
onBeforeUnmount(lab.leave)
</script>

<template>
  <TraceBoard
    lab
    title="自由实验"
    :record="lastSuccess?.record ?? empty"
    :source="lastSuccess?.source ?? ''"
    :step="step"
    :query="lastSuccess?.query ?? blank"
    :notice="stale ? '旧图 · 上次运行记录' : diagnostic?.message"
    :status="status"
    :allow-export="lab.canExport.value"
    @step="step = $event"
    @custom="
      (q) => {
        if (lastSuccess) lastSuccess = { ...lastSuccess, query: q }
      }
    "
  >
    <template #editor="{ line, column, statement }">
      <ExperimentEditor
        :draft="draft"
        :status="status"
        :line="line"
        :column="column"
        :statement="statement"
        :diagnostic="diagnostic"
        :previous="stale ? lastSuccess?.source : undefined"
        :restore="!!original"
        @edit="lab.edit"
        @run="lab.run"
        @load="load()"
        @stop="lab.stop"
      />
    </template>
    <template #directory="{ close }">
      <button
        @click="
          () => {
            close()
            router.push('/examples/01')
          }
        "
      >
        浏览八个案例
      </button>
      <button
        @click="
          () => {
            close()
            load()
          }
        "
      >
        载入{{ original ? '原示例' : '替换 prototype 示例' }}
      </button>
    </template>
    <template #dialogs>
      <StudioDialog v-if="confirming" title="替换现有草稿？" @close="confirming = false">
        <button @click="confirming = false">
          保留草稿
        </button>
        <button @click="load(true)">
          替换并载入
        </button>
      </StudioDialog>
    </template>
  </TraceBoard>
</template>
