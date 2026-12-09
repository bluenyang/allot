<script setup lang="ts">
import { monthPlans } from '@allot/core/budget-page'
import type { Account, BudgetGroup } from '@allot/core/data/types'
// 저축 · 투자 (spec 013 S-1, S-3, S-4, S-14, S-15; spec 022 R-4: the design's 저축 / 투자 boards, BudgetView). The menu's
// items are the bank accounts whose `group` is this menu; `groupAt` gives the month shown (amount split = each item's
// monthly or phase amount; ratio split = the phase's total for the menu's target × the item's ratio, to 1,000). The split
// is a setting (`savingSplit` / `investSplit`) saved the moment it changes, on the strip "월급에서 받는 돈" as on the
// screen before (the app's model: one split per menu, not per item). Without the menu's target the strip offers to
// create it (or, when the items already have targets of their own, says so and links to 자금 흐름). 총액 수정 opens the
// month's total dialog (이번 달만 / 구간 끝까지). Tiles — 저축: 이달 보냄 (the next transfer under it), the month-end
// balance expected (지금 and 1년 뒤 under it), 목표까지, 가까운 목표; 투자: 이달 보냄, 올해 넣은 돈 (planned), 목표 비중과
// 차이 (balance records, `weightsNow`; told only when every item has a record — the app has no 평가금), 연 한도. The aside
// shows the chosen item: 지금 (its last balance record) and the five months from the month shown, dashed, with its goal
// as a line; without a record it says so. Second tab: 저축 만기 일정 (its 만기 후 opens the editor's second step), 투자
// 월별 기록. Every value is the screen before's; only the month is the one shown (view.ym) instead of always this month.
// What the items get (이달 보냄 and its trend, the next month, 올해 넣은 돈, each item's amount, the aside, the CSV) is the
// money flow's figure (`groupSent`, spec 021 R-2, R-5; review PR #81 F-2): what really reaches each item's account. Where
// the flow agrees with the menu's own figure (`groupAt`) nothing changes; where another target sends to an item's account,
// or the menu has no target, the item shows what the flow sends, marked 흐름. The list's summary (sum line, 합계 and its
// status) is the split of the menu target's amount and stays the menu's own (review PR #81 RR-1).
import { computed, ref } from 'vue'

import { useGroupData } from '../../features/budget/useGroupData'
import { useGroupDetail } from '../../features/budget/useGroupDetail'
import { useGroupRows } from '../../features/budget/useGroupRows'
import { useGroupStrip } from '../../features/budget/useGroupStrip'
import { useGroupTiles } from '../../features/budget/useGroupTiles'
import { t } from '../../i18n'
import { store } from '../../lib/store'
import AccountDialog from '../account/AccountDialog.vue'
import Button from '../ui/Button.vue'
import HelpButton from '../ui/HelpButton.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import Seg from '../ui/Seg.vue'
import BudgetView from './BudgetView.vue'
import HistoryTable from './HistoryTable.vue'
import MaturityTable from './MaturityTable.vue'
import TotalDialog from './TotalDialog.vue'

const props = defineProps<{ group: BudgetGroup }>()
const d = useGroupData(props.group)
const { saving, m, v, cat, nowYm, ym, monthName, g, items, target, perItem, ratio, band } = d
const { cells, splitOpts, setSplit, creating, createTarget } = useGroupStrip(d)
const { tiles } = useGroupTiles(d)
const { rows, sumLine, total } = useGroupRows(d)
const { selected, detail, exportCsv } = useGroupDetail(d, rows)

// ---------- editors ----------
/** undefined = closed, null = a new item. */
const editing = ref<Account | null | undefined>(undefined)
const editStep = ref(1)
const openEdit = (id: string, step = 1) => {
  editStep.value = step
  editing.value = store.accounts.find((a) => a.id === id) ?? undefined
}
const openNew = () => {
  editStep.value = 1
  editing.value = null
}
const totalOpen = ref(false)

// ---------- the second tab (S-15) ----------
const tab = ref('list')
const tabs = computed(() => [
  { id: 'list', label: m('tabList'), count: rows.value.length },
  saving
    ? { id: 'maturity', label: t('budget.tabMaturity') }
    : { id: 'history', label: t('budget.tabHistory') },
])
const plans = computed(() => (saving ? [] : monthPlans(store, 'invest', ym.value)))
</script>

<template>
  <BudgetView
    v-model:ym="ym"
    v-model:tab="tab"
    v-model:selected="selected"
    :data-testid="`budget-${props.group}`"
    :title="m('title')"
    :desc="
      v(saving ? 'descSaving' : 'descInvest', { n: items.length, day: store.settings.transferDay })
    "
    :add-label="m('addLabel')"
    :csv-label="v('csvLabel', { month: monthName })"
    :now="nowYm"
    :band="band"
    :tiles="tiles"
    :cells="cells"
    :split-label="t('budget.split')"
    :tabs="tabs"
    :list-title="m('listTitle')"
    :list-hint="v('pickHint')"
    :sum-line="sumLine"
    :cols="{
      name: m('colName'),
      amount: ratio ? t('budget.colRatioAmount') : t('budget.colAmount'),
      acct: v('colAcct'),
      goal: v(saving ? 'colGoal' : ratio ? 'colWeight' : 'colLimit'),
      end: v('colEnd', { month: monthName }),
    }"
    :rows="rows"
    :end-label="v('colEnd', { month: monthName })"
    :total="total"
    :note="m(ratio ? 'noteRatio' : 'noteAmount')"
    :empty="t('budget.empty', { add: m('addLabel') })"
    :detail="detail"
    @add="openNew"
    @edit="openEdit"
    @action="totalOpen = true"
    @csv="exportCsv"
  >
    <template
      v-if="!target"
      #notice
    >
      <div class="px-4.5 pt-3.5 pb-0">
        <Note
          v-if="perItem.length"
          data-testid="per-item-targets"
        >
          {{ t('budget.perItemNote', { cat, n: perItem.length }) }}
          <OpenLink
            to="/flow"
            :name="t('mf.title')"
            class="ml-2!"
          />
        </Note>
        <Note
          v-else
          warn
          data-testid="no-target"
        >
          {{ t('budget.noTargetNote', { cat }) }}
          <Button
            sm
            kind="pri"
            :disabled="creating || !items.length"
            class="ml-2!"
            @click="createTarget"
            >{{ t('budget.createTarget', { cat }) }}</Button
          >
          <span
            v-if="!items.length"
            class="mt-1.5 block text-12 text-ink-3"
            data-testid="no-target-first"
            >{{ t('budget.createTargetFirst') }}</span
          >
        </Note>
      </div>
    </template>
    <template #split>
      <Seg
        :model-value="g.mode"
        :items="splitOpts"
        :label="t('budget.split')"
        data-testid="budget-split"
        @update:model-value="setSplit"
      />
      <HelpButton :text="m(ratio ? 'ratioHint' : 'amountHint')" />
    </template>
    <template #tab>
      <MaturityTable
        v-if="saving"
        :items="items"
        :now="nowYm"
        @edit="openEdit($event, 2)"
      />
      <HistoryTable
        v-else
        :title="t('budget.history.titleInvest')"
        :rows="plans"
        :now="nowYm"
        :cols="[
          t('budget.history.colMonth'),
          t('budget.history.colPlan'),
          t('budget.history.colSent'),
          t('budget.history.colDiff'),
        ]"
        :note="target ? '' : t('budget.history.noTarget', { cat })"
      />
    </template>
    <AccountDialog
      v-if="editing !== undefined"
      :key="editing?.id ?? 'new'"
      :use="props.group"
      :initial="editing"
      :total="g.total"
      :start-step="editStep"
      @close="editing = undefined"
    />
    <TotalDialog
      v-if="totalOpen && target"
      :target="target"
      :ym="ym"
      @close="totalOpen = false"
    />
  </BudgetView>
</template>
