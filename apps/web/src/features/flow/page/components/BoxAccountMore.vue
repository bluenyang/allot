<script setup lang="ts">
import type { MfAccount, MfIncome, MfOutgo } from '@allot/core/money-flow'
import { computed } from 'vue'

import IconButton from '../../../../components/ui/IconButton.vue'
import MiniBars from '../../../../components/ui/MiniBars.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtDate, fmtMoney } from '../../../../lib/display'
import { store } from '../../../../lib/store'
import { useFlow } from '../flowKey'

const props = defineProps<{
  pickedAccount: MfAccount
}>()
const { targetOf, neededName, editOutgo, forecast, nextBills } = useFlow()
/** spec 027 R-2: the next card bill of the account picked */
const bill = computed(() =>
  props.pickedAccount.accountId
    ? (nextBills.value.get(props.pickedAccount.accountId) ?? null)
    : null,
)
</script>

<template>
  <PanelSection
    v-if="pickedAccount.needed"
    :title="t('mf.neededTitle', { name: targetOf(pickedAccount.needed.targetId)?.name ?? '' })"
    :help="t('flow.modeHint.outgo')"
    data-testid="needed"
  >
    <template #right
      ><b class="tabular-nums">{{ fmtMoney(pickedAccount.needed.total) }}</b></template
    >
    <div>
      <PanelRow
        v-for="l in pickedAccount.needed.lines"
        :key="l.key"
        plain
        data-testid="needed-line"
        :data-kind="l.kind"
        :name="neededName(l)"
        :sub="l.kind === 'outgo' ? (l.outgo ? t('mf.need.share') : t('mf.need.noCharge')) : ''"
        :dot="mark(l.kind === 'fx' || l.kind === 'round' ? 'out' : 'spend')"
        :amount="fmtMoney(l.amount)"
      />
    </div>
  </PanelSection>

  <PanelSection
    v-if="pickedAccount.deposits.length"
    :title="t('mf.deposits')"
  >
    <div
      v-for="id in pickedAccount.deposits"
      :key="id"
      class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
    >
      <PanelRow
        plain
        :name="store.outgoCards.find((c) => c.id === id)?.name ?? ''"
        :sub="t('flow.oc.kind.deposit')"
        dot="bg-neutral"
        amount=""
      />
      <IconButton
        icon="pencil"
        sm
        :label="t('flow.oc.edit', { name: store.outgoCards.find((c) => c.id === id)?.name ?? '' })"
        @click="editOutgo(id)"
      />
    </div>
  </PanelSection>

  <PanelSection
    v-if="bill"
    :title="t('flow.nextBill')"
    data-testid="next-bill"
  >
    <template #right
      ><span class="text-12 text-ink-3 tabular-nums">{{ fmtDate(bill.date) }}</span></template
    >
    <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-14">
      <span
        >{{ t('flow.nextBillNeed') }}
        <b
          class="tabular-nums"
          data-need
          >{{ fmtMoney(bill.need) }}</b
        ></span
      >
      <span v-if="bill.recorded"
        >{{ t('flow.nextBillHave') }}
        <b
          class="tabular-nums"
          :class="bill.have < bill.need ? 'text-warn-ink' : undefined"
          data-have
          >{{ fmtMoney(bill.have) }}</b
        ></span
      >
      <span
        v-else
        class="text-12 text-ink-3"
        data-no-record
        >{{ t('flow.nextBillNoRecord') }}</span
      >
    </div>
  </PanelSection>

  <PanelSection
    v-if="forecast"
    :title="t('flow.forecast')"
  >
    <template
      v-if="forecast.last"
      #right
      ><span class="text-12 text-ink-3 tabular-nums">{{
        t('flow.forecastLast', {
          date: fmtDate(forecast.last.date),
          amount: fmtMoney(forecast.last.amount),
        })
      }}</span></template
    >
    <span
      v-if="!forecast.bars.length"
      class="text-12 text-ink-3"
      >{{ t('flow.forecastNone') }}</span
    >
    <MiniBars
      v-else
      :bars="forecast.bars"
      :label="forecast.bars.map((b) => b.tip).join(', ')"
    />
  </PanelSection>
</template>
