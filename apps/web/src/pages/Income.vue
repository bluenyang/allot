<script setup lang="ts">
import { toRefs } from 'vue'

import ExtraIncomeEditor from '../components/income/ExtraIncomeEditor.vue'
import IncomeEditor from '../components/income/IncomeEditor.vue'
import SalaryEditor from '../components/income/SalaryEditor.vue'
import ActualDialog from '../components/ui/ActualDialog.vue'
import Button from '../components/ui/Button.vue'
import MonthPicker from '../components/ui/MonthPicker.vue'
import PageHead from '../components/ui/PageHead.vue'
import PageSub from '../components/ui/PageSub.vue'
import Pill from '../components/ui/Pill.vue'
import Tabs from '../components/ui/Tabs.vue'
import HistoryTab from '../features/income/components/HistoryTab.vue'
import IncomeAside from '../features/income/components/IncomeAside.vue'
import IncomeSummary from '../features/income/components/IncomeSummary.vue'
import LedgerTab from '../features/income/components/LedgerTab.vue'
import ReceiptListDialog from '../features/income/components/ReceiptListDialog.vue'
import RegularTab from '../features/income/components/RegularTab.vue'
import { useIncomePage } from '../features/income/useIncomePage'
import { t } from '../i18n'
// 수입 (spec 014 S-2–S-4, spec 020 R-5; spec 022 R-4: the design canvas's layout). The head: the month, what comes in
// and when, the month picker, CSV and 실제 금액 넣기 (the first line still expected); under it the phase and the period,
// 기타 수입 and 수입 추가. Three numbers (이달 예상, 받은 돈, 차이 → 여유 with a link to 현황), the bar of what is confirmed
// against what is still expected (dashed). Tabs: 받은 돈 — a table across the last six months (incomeLedger: the salary
// on its pay day, that month's regular incomes, the money that came in once), each line with its 예상/확인됨 mark and a
// button (none yet: the actual-amount dialog; some: that month's receipts, where each one is changed or another added —
// several a month add up); 정기 수입 — the salary and the regular incomes with 실제 금액 넣기 and their editors;
// 예상과의 차이 — the last six months as two-sided bars, a month with nothing written dashed. The aside shows only: the
// salary's day, account, split and the average difference; what a changed amount does; the days money comes in;
// next month's expected amount. On a phone: one summary card, segmented tabs, a card per line, dialogs as sheets.
import { expectedOf } from '../lib/actuals'

// the page's state and data are in features/income (useIncomePage); the sections are components over the same object
const ctx = useIncomePage()
const {
  ym,
  month,
  monthName,
  thisYm,
  today,
  headDesc,
  phaseText,
  phaseTip,
  period,
  band,
  tab,
  tabs,
  phone,
  exportCsv,
  writeFirst,
  incEdit,
  salaryOpen,
  extraEdit,
  extraDate,
  act,
  actOf,
  others,
  effectLine,
  actBusy,
  actClosed,
  saveAct,
  clearAct,
} = toRefs(ctx)
</script>

<template>
  <main
    class="income mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="income"
  >
    <PageHead
      :title="t('income.title')"
      :desc="headDesc"
      :csv="{ label: t('income.csvLabel', { month: monthName }), testid: 'income-csv' }"
      :add="{ label: t('income.writeActual'), icon: 'plus', testid: 'income-write' }"
      @csv="exportCsv"
      @add="writeFirst"
    >
      <template #month
        ><MonthPicker
          v-model="ym"
          :now="thisYm"
          :band="band"
          :group="t('income.monthNav')"
      /></template>
    </PageHead>
    <PageSub>
      <Pill
        tone="none"
        :tip="phaseTip"
        data-testid="income-phase"
        >{{ phaseText }}</Pill
      >
      <span
        v-if="period"
        class="text-12 text-ink-3 tabular-nums"
        data-testid="income-period"
        >{{ period }}</span
      >
      <template #actions>
        <Button
          sm
          icon="plus"
          data-testid="income-add-extra"
          @click="extraEdit = null"
          >{{ t('income.addExtra') }}</Button
        >
        <Button
          sm
          icon="plus"
          data-testid="income-add"
          @click="incEdit = null"
          >{{ t('income.add') }}</Button
        >
      </template>
    </PageSub>

    <div
      class="flex flex-wrap items-start gap-5 has-[>[data-fpanel]]:grid has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] has-[>[data-paside]]:grid has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)] max-[1180px]:has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)] max-[760px]:gap-4"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <IncomeSummary :ctx="ctx" />

        <!-- rule 4 (user 2026-12-04): the page's tabs, outside the card, the same on a phone -->
        <Tabs
          v-model="tab"
          :items="tabs"
          :label="t('income.tabsLabel')"
        />
        <section
          :data-scard="phone ? undefined : ''"
          :data-tcard="phone ? undefined : ''"
          :class="
            phone
              ? 'flex flex-col gap-2.5'
              : 'scard group/scard group/tcard flex min-w-0 flex-col gap-0 overflow-visible rounded-card border border-line bg-card p-0'
          "
        >
          <LedgerTab
            v-if="tab === 'got'"
            :ctx="ctx"
          />
          <RegularTab
            v-if="tab === 'regular'"
            :ctx="ctx"
          />
          <HistoryTab
            v-if="tab === 'diff'"
            :ctx="ctx"
          />
        </section>
      </div>

      <!-- the aside: shows only -->
      <IncomeAside :ctx="ctx" />
    </div>

    <IncomeEditor
      v-if="incEdit !== undefined"
      :initial="incEdit"
      :month="month"
      @close="incEdit = undefined"
    />
    <SalaryEditor
      v-if="salaryOpen"
      @close="salaryOpen = false"
    />
    <ExtraIncomeEditor
      v-if="extraEdit !== undefined"
      :initial="extraEdit"
      :date="extraDate"
      :today="today"
      @close="extraEdit = undefined"
    />

    <!-- 실제 금액 넣기 (spec 020 R-3, R-5) -->
    <ActualDialog
      v-if="act"
      :key="act.of.receipt?.id ?? `new-${act.row.ym}-${act.row.itemId}`"
      :name="act.row.name"
      :when="act.row.when"
      :est="expectedOf(act.of)"
      :act="actOf(act.of.receipt)"
      income
      :salary="act.row.itemId === null"
      :others="others"
      :today="today"
      :effect="effectLine"
      :busy="actBusy"
      @close="actClosed"
      @save="saveAct"
      @clear="clearAct"
    />

    <ReceiptListDialog :ctx="ctx" />
  </main>
</template>
