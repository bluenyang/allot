<script setup lang="ts">
import ChangeTable from '../../../components/ui/ChangeTable.vue'
import { t } from '../../../i18n'
import { useHistoryPage } from '../context'
import type { ChangeSet } from '../types'

defineProps<{ set: ChangeSet }>()
const { text } = useHistoryPage()
const { head, title, detailRows } = text
</script>

<template>
  <div class="flex flex-col gap-2.5 pt-0 pr-5 pb-3.5 pl-40.5 max-[760px]:p-0">
    <template
      v-for="c in set.changes"
      :key="c.id"
    >
      <b
        class="text-13"
        v-if="set.changes.length > 1"
        >{{ title(c) }}</b
      >
      <ChangeTable
        :head="head"
        :rows="detailRows(c)"
        :label="title(c)"
      />
    </template>
    <span
      v-if="set.revertOf"
      class="text-12 text-ink-3"
      >{{ t('history.revertNote') }}</span
    >
  </div>
</template>
