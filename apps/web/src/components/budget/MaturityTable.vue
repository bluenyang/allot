<script setup lang="ts">
// 만기 일정 (spec 013 S-15; spec 022 R-4 in the kit's table): the Savings items whose term reads "N개월" or "YYYY-MM까지"
// and that have a `from` month (`maturityOf`), by maturity month: 받을 돈 (before tax, no interest) = the projected
// balance before the maturity month when the item has a balance record, else what the plan sends it until then
// (`maturityAmount`); 만기 후 = the account's `afterMaturity` (its "정해 두기" / 고치기 opens the item editor's second
// step). Items without a readable term are not listed; the line under the table names them.
import { ymLabel } from '@allot/core/calc'
import type { Account } from '@allot/core/data/types'

import { useMaturity } from '../../features/budget/useMaturity'
import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import Button from '../ui/Button.vue'
import DataTable from '../ui/DataTable.vue'
import EmptyState from '../ui/EmptyState.vue'
import HelpButton from '../ui/HelpButton.vue'
import Pill from '../ui/Pill.vue'

const props = defineProps<{
  items: Account[]
  /** this month (past / this month marks) */ now: string
}>()
const emit = defineEmits<{ edit: [id: string] }>()

const { unread, rows, columns } = useMaturity(props)
</script>

<template>
  <section
    data-scard
    class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="maturity-table"
  >
    <div
      data-testid="sch"
      data-sch
      class="group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('budget.maturity.title')
        }}<HelpButton :text="`${t('budget.maturity.hint')}\n${t('budget.maturity.rule')}`" />
      </h2>
    </div>
    <DataTable
      v-if="rows.length"
      :columns="columns"
      :rows="rows"
      row-key="id"
    >
      <template #cell="{ row, col }">
        <span
          v-if="col === 'ym'"
          :data-testid="`maturity-${row.id}`"
          class="whitespace-nowrap"
        >
          <span class="tabular-nums">{{ ymLabel(row.ym) }}</span>
          <Pill
            v-if="row.state === 'past'"
            tone="none"
            class="ml-2!"
            >{{ t('budget.maturity.past') }}</Pill
          >
          <Pill
            v-else-if="row.state === 'now'"
            tone="warn"
            class="ml-2!"
            >{{ t('budget.maturity.thisMonth') }}</Pill
          >
        </span>
        <span v-else-if="col === 'name'"
          ><b>{{ row.name }}</b
          ><Pill
            v-if="row.stopped"
            tone="none"
            class="ml-2!"
            >{{ t('budget.maturity.stopped') }}</Pill
          ></span
        >
        <span
          v-else-if="col === 'amount'"
          class="flex flex-col items-end gap-0.5"
        >
          <b class="tabular-nums">{{ fmtMoney(row.amount) }}</b>
          <small class="text-12 text-ink-3">{{
            row.projected
              ? t('budget.maturity.projected')
              : t('budget.maturity.planned', { n: row.months })
          }}</small>
        </span>
        <span
          v-else
          class="inline-flex flex-wrap items-center gap-2"
        >
          <span :class="row.after ? undefined : 'text-ink-3'">{{
            row.after || t('budget.maturity.afterNone')
          }}</span>
          <Button
            sm
            kind="ghost"
            icon="pencil"
            :aria-label="t('budget.maturity.afterEdit', { name: row.name })"
            @click="emit('edit', row.id)"
            >{{ row.after ? t('common.edit') : t('budget.maturity.afterSet') }}</Button
          >
        </span>
      </template>
    </DataTable>
    <EmptyState
      v-else
      :title="t('budget.maturity.empty')"
    />
    <p
      v-if="unread.length"
      class="m-0 text-12 text-ink-3"
    >
      {{ t('budget.maturity.unread', { n: unread.length, names: unread.join(', ') }) }}
    </p>
  </section>
</template>
