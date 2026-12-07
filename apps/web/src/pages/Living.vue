<script setup lang="ts">
import { monthPlans } from '@allot/core/budget-page'
import type { LivingItem } from '@allot/core/data/types'
// 생활 (spec 013 S-1, S-2, S-4, S-15; spec 022 R-4: no board of its own — the 저축 / 투자 boards' layout, BudgetView). The
// living items; their sum in a month (`livingAt`: an item counts from its `from` month, a phase amount replaces its
// monthly amount) is the value of the pay split's living target. Tiles: the month's living costs (next month's under
// it), the number of items, the buffer of the account the living target is linked to, the next transfer. The strip as
// on the screen before: the target's value, the linked account with its buffer, the transfer day, the split (항목별 금액).
// The list: each item's monthly amount, pay method, share of the month and next month's amount; the total line says what
// the living target sends and what leaves from each outgo card of another account. The aside shows the chosen item's
// amount over six months from the month shown. Second tab: 월별 기록. Month: the one shown (view.ym). The values are
// computed in features/living/useLivingPage.
import { computed, ref } from 'vue'

import BudgetView from '../components/budget/BudgetView.vue'
import HistoryTable from '../components/budget/HistoryTable.vue'
import LivingItemEditor from '../components/budget/LivingItemEditor.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import { useLivingPage } from '../features/living/useLivingPage'
import { t } from '../i18n'
import { fmtMoney } from '../lib/display'
import { store } from '../lib/store'

const {
  v,
  m,
  nowYm,
  ym,
  monthName,
  nextName,
  lv,
  target,
  band,
  cells,
  tiles,
  rows,
  status,
  selected,
  detail,
  exportCsv,
} = useLivingPage()

/** The editor: undefined = closed, null = a new item. */
const editing = ref<LivingItem | null | undefined>(undefined)
const openEdit = (id: string) => {
  editing.value = store.livingItems.find((x) => x.id === id) ?? undefined
}

const tab = ref('list')
const tabs = computed(() => [
  { id: 'list', label: m('tabList'), count: rows.value.length },
  { id: 'history', label: t('budget.tabHistory') },
])
const plans = computed(() => monthPlans(store, 'living', ym.value))
</script>

<template>
  <BudgetView
    v-model:ym="ym"
    v-model:tab="tab"
    v-model:selected="selected"
    data-testid="budget-living"
    :title="m('title')"
    :desc="v('descLiving', { n: store.livingItems.length, day: store.settings.transferDay })"
    :add-label="m('addLabel')"
    :csv-label="v('csvLabel', { month: monthName })"
    :now="nowYm"
    :band="band"
    :tiles="tiles"
    :cells="cells"
    :split-label="t('budget.split')"
    :tabs="tabs"
    :list-title="m('listTitle')"
    :list-hint="v('pickHintLiving')"
    :sum-line="t('budget.sumItems', { n: rows.length, amount: fmtMoney(lv.sum) })"
    :cols="{
      name: m('colName'),
      amount: t('budget.colAmount'),
      acct: v('colMethod'),
      goal: m('colProg'),
      end: v('colNext', { month: nextName }),
    }"
    :rows="rows"
    :end-label="v('colNext', { month: nextName })"
    :total="{ amount: fmtMoney(lv.sum), msg: status.msg, tone: status.tone }"
    :note="m('note')"
    :empty="t('budget.empty', { add: m('addLabel') })"
    :detail="detail"
    @add="editing = null"
    @edit="openEdit"
    @csv="exportCsv"
  >
    <template #split>
      <b class="flex flex-wrap items-center gap-1.5 text-15 text-15! font-bold wrap-anywhere"
        >{{ t('budget.itemsTotal') }}<HelpButton :text="m('splitHint')"
      /></b>
    </template>
    <template #tab>
      <HistoryTable
        :title="t('budget.history.titleLiving')"
        :rows="plans"
        :now="nowYm"
        :cols="[
          t('budget.history.colMonth'),
          t('budget.history.colBudget'),
          t('budget.history.colSpent'),
          t('budget.history.colDiff'),
        ]"
        :note="target ? '' : t('budget.history.noTarget', { cat: m('cat') })"
      />
    </template>
    <LivingItemEditor
      v-if="editing !== undefined"
      :initial="editing"
      @close="editing = undefined"
    />
  </BudgetView>
</template>
