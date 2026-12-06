<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import LedgerRow from '../../../components/ui/LedgerRow.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { store } from '../../../lib/store'
import { useEventsPage } from '../context'
import { debtSub } from '../useTimelineModel'

const { ed } = useEventsPage()
const { debtEd } = ed
</script>

<template>
  <section
    data-evday
    data-scard
    class="scard group/evday group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="events-debts"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">{{ t('timeline.tabDebt') }}</h2>
      <Button
        sm
        icon="plus"
        data-testid="debt-add"
        @click="debtEd = null"
        >{{ t('timeline.addDebt') }}</Button
      >
    </div>
    <LedgerRow
      v-for="d in store.debts"
      :key="d.id"
      :name="d.name"
      :sub="debtSub(d) || undefined"
      :amount="fmtMoney(d.principal)"
      tone="ink"
      pick
      :label="t('common.editLabel', { name: d.name })"
      @pick="debtEd = d"
    />
    <EmptyState
      v-if="!store.debts.length"
      :title="t('timeline.noDebts')"
    />
  </section>
</template>
