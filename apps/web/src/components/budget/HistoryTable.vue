<script setup lang="ts">
import type { MonthPlan } from '@allot/core/budget-page'
import { ymLabel } from '@allot/core/calc'
// 월별 기록 (spec 013 S-15; spec 022 R-4 in the kit's table): the last six months and the month shown, newest first —
// the planned amount (the menu target's value that month, `monthPlans`), and the spent / sent amount and the difference
// as "—": they come with statements and transactions. It only draws.
import { computed } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import DataTable from '../ui/DataTable.vue'
import HelpButton from '../ui/HelpButton.vue'
import Note from '../ui/Note.vue'
import Pill from '../ui/Pill.vue'

const props = defineProps<{
  title: string
  /** the column heads: month, planned, spent or sent, difference */
  cols: [string, string, string, string]
  rows: MonthPlan[]
  now: string
  /** a line when the menu has no target in the pay split ('' for none) */
  note?: string
}>()
const list = computed(() =>
  props.rows.map((r) => ({
    ym: r.ym,
    month: ymLabel(r.ym),
    planned: fmtMoney(r.planned),
    spent: '—',
    diff: '—',
    current: r.ym === props.now,
  })),
)
const columns = computed(() => [
  { key: 'month' as const, label: props.cols[0] },
  { key: 'planned' as const, label: props.cols[1], right: true, strong: true },
  { key: 'spent' as const, label: props.cols[2], right: true },
  { key: 'diff' as const, label: props.cols[3], right: true },
])
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="budget-history"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ props.title }}<HelpButton :text="t('budget.history.hint')" />
      </h2>
    </div>
    <Note
      v-if="props.note"
      warn
      >{{ props.note }}</Note
    >
    <DataTable
      :columns="columns"
      :rows="list"
      row-key="ym"
    >
      <template #cell="{ row, col }">
        <template v-if="col === 'month'"
          ><span class="tabular-nums">{{ row.month }}</span
          ><Pill
            v-if="row.current"
            tone="brand"
            class="ml-2!"
            >{{ t('budget.history.thisMonth') }}</Pill
          ></template
        >
        <span v-else-if="col === 'planned'">{{ row.planned }}</span>
        <span
          v-else
          class="text-12 text-ink-3"
          >{{ row[col] }}</span
        >
      </template>
    </DataTable>
  </section>
</template>
