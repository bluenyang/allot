<script setup lang="ts">
import { toRefs } from 'vue'

import HelpButton from '../../../components/ui/HelpButton.vue'
import RatioBar from '../../../components/ui/RatioBar.vue'
import StatTile from '../../../components/ui/StatTile.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { diffInk, signed } from '../format'
import type { IncomeCtx } from '../useIncomePage'

const props = defineProps<{ ctx: IncomeCtx }>()
const { phone, monthName, income, fig, diffNote, bar, incTrend, receivedNote } = toRefs(props.ctx)
</script>

<template>
  <!-- the three numbers and the bar (a phone: one card) -->
  <section
    v-if="phone"
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="income-summary"
    :aria-label="t('income.summaryLabel', { month: monthName })"
  >
    <div
      data-testid="isum"
      class="grid grid-cols-[repeat(3,_minmax(0,_1fr))] gap-2"
    >
      <span
        class="flex min-w-0 flex-col gap-0.75"
        data-kpi="expected"
        ><small class="text-12 font-semibold text-ink-3">{{ t('income.expectedShort') }}</small
        ><b class="text-15 font-bold whitespace-nowrap tabular-nums">{{
          fmtMoney(income.expected)
        }}</b></span
      >
      <span
        class="flex min-w-0 flex-col gap-0.75"
        data-kpi="received"
        ><small class="text-12 font-semibold text-ink-3">{{ t('income.received') }}</small
        ><b class="text-15 font-bold whitespace-nowrap text-income-ink tabular-nums">{{
          fmtMoney(income.total)
        }}</b></span
      >
      <span
        class="flex min-w-0 flex-col gap-0.75"
        data-kpi="diff"
        ><small class="text-12 font-semibold text-ink-3">{{ t('income.diffToLeft') }}</small
        ><b
          :class="diffInk(income.diff)"
          class="text-15 font-bold whitespace-nowrap tabular-nums"
          >{{ signed(income.diff) }}</b
        ></span
      >
    </div>
    <span class="text-12 text-ink-3 tabular-nums">{{ diffNote }}</span>
    <RatioBar
      v-if="fig.got + fig.est > 0"
      :parts="bar"
      :label="t('income.barLabel', { month: monthName })"
    />
  </section>
  <template v-else>
    <section
      class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5"
      data-testid="income-summary"
      :aria-label="t('income.summaryLabel', { month: monthName })"
    >
      <StatTile
        data-kpi="expected"
        tone="in"
        :label="t('income.expected', { month: monthName })"
        :value="fmtMoney(income.expected)"
        :sub="t('income.regularN', { n: fig.regular })"
        :trend="incTrend('expected')"
      />
      <StatTile
        data-kpi="received"
        tone="in"
        :label="t('income.received')"
        :value="fmtMoney(income.total)"
        :sub="receivedNote"
        :trend="incTrend('total')"
      />
      <StatTile
        data-kpi="diff"
        :tone="income.diff < 0 ? 'warn' : 'rest'"
        :label="t('income.diffToLeft')"
        :value="signed(income.diff)"
        :sub="diffNote"
        :link="{ label: t('income.seeLeftShort'), to: '/' }"
        :trend="incTrend('diff')"
      />
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="income-bar"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ t('income.barTitle') }}<HelpButton :text="t('income.barHelp')" />
        </h2>
        <span class="text-12 text-ink-3 tabular-nums">{{
          t('income.barBase', { amount: fmtMoney(income.expected) })
        }}</span>
      </div>
      <RatioBar
        v-if="fig.got + fig.est > 0"
        :parts="bar"
        :label="t('income.barLabel', { month: monthName })"
      />
      <span
        v-else
        class="text-12 text-ink-3"
        >{{ t('income.barNone') }}</span
      >
    </section>
  </template>
</template>
