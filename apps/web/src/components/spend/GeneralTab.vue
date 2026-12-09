<script setup lang="ts">
import type { Spending } from '@allot/core/data/types'
import { toRef } from 'vue'

import GeneralCards from '../../features/spend/general/components/GeneralCards.vue'
import GeneralSummary from '../../features/spend/general/components/GeneralSummary.vue'
import GeneralTable from '../../features/spend/general/components/GeneralTable.vue'
import { rowActs, type RoundActual } from '../../features/spend/general/rowActs'
import { useGeneralCards } from '../../features/spend/general/useGeneralCards'
import { useGeneralFilters } from '../../features/spend/general/useGeneralFilters'
import { useGeneralRows, type GeneralRow } from '../../features/spend/general/useGeneralRows'
import { t } from '../../i18n'
import Dropdown from '../ui/Dropdown.vue'
import EmptyState from '../ui/EmptyState.vue'
import Seg from '../ui/Seg.vue'
// 일반 tab (spec 011 S-6, S-7; spec 022 R-4: the design's table 날짜 · 이름 · 예상 · 실제 · 상태 · 실제 금액 넣기): the lump-sum
// spendings. Kept from the screen before (R-5): the filters (상태 · 결제 수단 · 분류), every column (분류, 결제일, the foreign
// amount, the month that counts it and where it is taken from, the four states) and the three summary cards (this
// month by where it is taken from, the ones to come by month, by payment method). The design shows the month: a 이 달 /
// 전체 choice keeps the whole list one click away. Everything is worked out from the store through calc.ts (`spendState`,
// `spendingIn`, `roundYmOf`); a row's actual amount is the round's (`markFor`). The rows, filters and cards are built in
// `features/spend/general/`; the table, the phone cards and the summary are components there.

const props = defineProps<{ ym: string }>()
const emit = defineEmits<{
  edit: [s: Spending]
  actual: [of: RoundActual, name: string, when: string]
}>()

const ym = toRef(props, 'ym')
const rows = useGeneralRows()
const { mon, md } = rows
const { scope, status, pay, catSel, scopeOpts, statusOpts, payOpts, catOpts, shown, exportCsv } =
  useGeneralFilters(rows, ym)
const { k1, k2, k3, k1Parts } = useGeneralCards(rows, ym)
defineExpose({ exportCsv })

const on = {
  edit: (s: Spending) => emit('edit', s),
  actual: (of: RoundActual, name: string, when: string) => emit('actual', of, name, when),
}
const acts = (r: GeneralRow) => rowActs(r, on, md)
</script>

<template>
  <div
    class="flex min-w-0 flex-col"
    data-testid="spend-general"
  >
    <div
      data-ltool
      class="group/ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    >
      <Seg
        class="max-w-full! overflow-x-auto!"
        v-model="scope"
        :items="scopeOpts"
        :label="t('spending.d22.scopeLabel')"
      />
      <Seg
        class="max-w-full! overflow-x-auto!"
        v-model="status"
        :items="statusOpts"
        :label="t('spending.gen.byStatus')"
      />
      <Dropdown
        v-model="pay"
        :options="payOpts"
        :title="t('spending.gen.payLabel')"
      />
      <Dropdown
        v-model="catSel"
        :options="catOpts"
        :title="t('spending.gen.catLabel')"
      />
      <span class="grow" />
      <span class="text-12 text-ink-3 tabular-nums">{{
        t('spending.gen.countLine', { n: shown.length })
      }}</span>
    </div>

    <GeneralTable
      v-if="shown.length"
      :shown="shown"
      :acts="acts"
    />

    <GeneralCards
      v-if="shown.length"
      :shown="shown"
      :acts="acts"
    />

    <EmptyState
      v-if="!shown.length"
      :title="t('spending.emptyTitle')"
      :hint="t('spending.emptyGeneral')"
    />

    <GeneralSummary
      :ym="ym"
      :mon="mon"
      :k1="k1"
      :k2="k2"
      :k3="k3"
      :k1-parts="k1Parts"
    />
  </div>
</template>
