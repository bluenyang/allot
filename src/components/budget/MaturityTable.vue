<script setup lang="ts">
// 만기 일정 (spec 013 S-15; spec 022 R-4 in the kit's table): the Savings items whose term reads "N개월" or "YYYY-MM까지"
// and that have a `from` month (`maturityOf`), by maturity month: 받을 돈 (before tax, no interest) = the projected
// balance before the maturity month when the item has a balance record, else what the plan sends it until then
// (`maturityAmount`); 만기 후 = the account's `afterMaturity` (its "정해 두기" / 고치기 opens the item editor's second
// step). Items without a readable term are not listed; the line under the table names them.
import { computed } from 'vue'

import type { Account } from '../../data/types'
import { t } from '../../i18n'
import {
  addYm,
  lastBalance,
  maturityAmount,
  maturityOf,
  needsHolidays,
  ymLabel,
} from '../../lib/calc'
import { fmtMoney } from '../../lib/display'
import { offDays } from '../../lib/holidays-lazy'
import { store } from '../../lib/store'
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

const read = computed(() => props.items.map((a) => ({ a, m: maturityOf(a) })))
const unread = computed(() => read.value.filter((x) => !x.m).map((x) => x.a.name))
/** Holidays from the earliest balance record of a listed item to the month after the last maturity (none without a shift). */
const off = computed<ReadonlySet<string>>(() => {
  const listed = read.value.filter((x) => x.m)
  if (!listed.length || !needsHolidays(store.settings, store.schedules)) return new Set()
  let first = `${props.now}-01`
  let last = props.now
  for (const { a, m } of listed) {
    const rec = lastBalance(store.balances, a.id)
    if (rec && rec.date < first) first = rec.date
    if (m!.ym > last) last = m!.ym
  }
  return (
    offDays(store.holidaySets, `${addYm(first.slice(0, 7), -1)}-01`, `${addYm(last, 1)}-01`) ??
    new Set()
  )
})
const rows = computed(() =>
  read.value
    .filter((x) => x.m)
    .map(({ a, m }) => {
      const got = maturityAmount(a, store, off.value, m!)
      return {
        id: a.id,
        name: a.name,
        ym: m!.ym,
        months: m!.months,
        amount: got.amount,
        projected: got.projected,
        state: m!.ym < props.now ? 'past' : m!.ym === props.now ? 'now' : '',
        stopped: !!a.stopFrom,
        after: a.afterMaturity?.trim() ?? '',
      }
    })
    .sort((x, y) => (x.ym < y.ym ? -1 : x.ym > y.ym ? 1 : 0)),
)
const columns = computed(() => [
  { key: 'ym' as const, label: t('budget.maturity.colWhen') },
  { key: 'name' as const, label: t('budget.maturity.colName') },
  { key: 'amount' as const, label: t('budget.maturity.colAmount'), right: true },
  { key: 'after' as const, label: t('budget.maturity.colAfter') },
])
</script>

<template>
  <section
    class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="maturity-table"
  >
    <div class="sch flex flex-wrap items-baseline justify-between gap-2">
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
          style="white-space: nowrap"
        >
          <span class="tabular-nums">{{ ymLabel(row.ym) }}</span>
          <Pill
            v-if="row.state === 'past'"
            tone="none"
            style="margin-left: 8px"
            >{{ t('budget.maturity.past') }}</Pill
          >
          <Pill
            v-else-if="row.state === 'now'"
            tone="warn"
            style="margin-left: 8px"
            >{{ t('budget.maturity.thisMonth') }}</Pill
          >
        </span>
        <span v-else-if="col === 'name'"
          ><b>{{ row.name }}</b
          ><Pill
            v-if="row.stopped"
            tone="none"
            style="margin-left: 8px"
            >{{ t('budget.maturity.stopped') }}</Pill
          ></span
        >
        <span
          v-else-if="col === 'amount'"
          style="display: flex; flex-direction: column; align-items: flex-end; gap: 2px"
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
          style="display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap"
        >
          <span :style="row.after ? undefined : { color: 'var(--ink-3)' }">{{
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
      class="text-12 text-ink-3"
      style="margin: 0"
    >
      {{ t('budget.maturity.unread', { n: unread.length, names: unread.join(', ') }) }}
    </p>
  </section>
</template>
