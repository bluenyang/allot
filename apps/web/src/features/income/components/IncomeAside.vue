<script setup lang="ts">
import { addYm } from '@allot/core/calc'
import { toRefs } from 'vue'

import CapList from '../../../components/ui/CapList.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import KvList from '../../../components/ui/KvList.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import PanelRow from '../../../components/ui/PanelRow.vue'
import { mark } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { accountName, diffInk, mdd, monthNameOf, signed } from '../format'
import type { IncomeCtx } from '../useIncomePage'

const props = defineProps<{ ctx: IncomeCtx }>()
const { monthName, salaryName, salaryKv, left, income, days, tab, openRow, ym, next } = toRefs(
  props.ctx,
)
</script>

<template>
  <aside
    data-paside
    class="flex min-w-0 [flex:0_0_340px] flex-col gap-4"
    :aria-label="t('income.box.title', { month: monthName })"
    data-testid="income-box"
  >
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="income-salary"
    >
      <h2 class="m-0 text-15 font-bold">{{ salaryName }}</h2>
      <KvList :items="salaryKv" />
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ t('income.aside.changeTitle') }}<HelpButton :text="t('income.aside.changeText')" />
        </h2>
        <OpenLink
          to="/"
          :name="t('shell.pages.home')"
        />
      </div>
      <span class="text-12 text-ink-3 tabular-nums"
        >{{ t('income.aside.leftNow') }}
        <b
          :class="left < 0 ? 'text-warn-ink' : 'text-rest-ink'"
          data-testid="box-left"
          >{{ fmtMoney(left) }}</b
        ></span
      >
      <span class="text-12 text-ink-3 tabular-nums"
        >{{ t('income.box.leftTitle') }}
        <b
          :class="diffInk(income.diff)"
          data-testid="box-diff"
          >{{ signed(income.diff) }}</b
        ></span
      >
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <!-- rule 5: the next three days; the link opens the 받은 돈 tab, which lists them all -->
      <CapList
        :rows="days"
        :max="3"
        :key-of="(r) => r.key"
        :title="t('income.box.days')"
        :hint="t('income.box.count', { n: days.length })"
        :more-label="t('income.box.daysAll')"
        @more="tab = 'got'"
      >
        <template #default="{ row: r }"
          ><PanelRow
            :data-income="r.line!.key"
            :name="r.name"
            :sub="`${mdd(r.date)} · ${r.accountId ? accountName(r.accountId) : t('income.box.toLeft')}`"
            :dot="mark('in')"
            :amount="r.mark.main"
            :mark="r.mark"
            @receipt="openRow(r)"
        /></template>
      </CapList>
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ t('income.box.next', { month: monthNameOf(addYm(ym, 1)) })
          }}<HelpButton :text="`${t('income.desc')}\n${t('income.box.foot')}`" />
        </h2>
        <span class="text-12 text-ink-3">{{
          t('income.box.nextHint', { n: next.rows.filter((r) => r.expected > 0).length })
        }}</span>
      </div>
      <b
        class="text-22 font-bold tabular-nums"
        data-testid="box-next"
        >{{ fmtMoney(next.expected) }}</b
      >
    </section>
  </aside>
</template>
