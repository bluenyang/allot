<script setup lang="ts">
import MonthPicker from '../../../components/ui/MonthPicker.vue'
import PageHead from '../../../components/ui/PageHead.vue'
import PageSub from '../../../components/ui/PageSub.vue'
import Pill from '../../../components/ui/Pill.vue'
import TextButton from '../../../components/ui/TextButton.vue'
import { t } from '../../../i18n'
import { vTip } from '../../../lib/tooltip'
import { notReady } from '../../../lib/view'
import { useHomeCtx } from '../useHomeCtx'

const {
  h,
  ym,
  thisYm,
  headDesc,
  monthTitle,
  openAdd,
  band,
  phaseTip,
  phaseText,
  period,
  dates,
  moved,
  md,
  note,
  cardBillsTip,
} = useHomeCtx()
</script>

<template>
  <PageHead
    :title="t('shell.pages.home')"
    :desc="headDesc"
    :csv="{ label: t('dashboard.exportLabel', { month: monthTitle }) }"
    :add="{ label: t('shell.addRecord'), icon: 'plus' }"
    @csv="h.exportCsv"
    @add="openAdd('todo')"
  >
    <template #month
      ><MonthPicker
        v-model="ym"
        :now="thisYm"
        :band="band"
    /></template>
  </PageHead>
  <PageSub>
    <Pill
      :tone="h.basis.value.tone"
      :icon="h.basis.value.icon"
      data-testid="home-basis"
      >{{ h.basis.value.text }}</Pill
    >
    <Pill
      tone="none"
      :tip="phaseTip"
      data-testid="home-phase"
      >{{ phaseText }}</Pill
    >
    <span class="text-12 text-ink-3 tabular-nums">
      <span
        v-if="period"
        data-testid="home-period"
        >{{ period }} ·
      </span>
      {{ t('calendar.kind.pay') }}
      <span v-tip="moved(dates.pay.shifted) || undefined"
        >{{ md(dates.pay.date) }}{{ note(dates.pay) }}</span
      >
      · {{ t('calendar.kind.transfer') }}
      <span v-tip="moved(dates.transfer.shifted) || undefined"
        >{{ md(dates.transfer.date) }}{{ note(dates.transfer) }}</span
      >
      <template v-if="h.cardBills.value.length">
        · {{ t('calendar.kind.billing') }}
        <span
          v-tip="cardBillsTip"
          tabindex="0"
          data-testid="home-card-bill"
          :data-date="h.cardBills.value[0]!.at.date"
          >{{ md(h.cardBills.value[0]!.at.date) }}{{ note(h.cardBills.value[0]!.at) }}</span
        ></template
      >
      · <TextButton @click="notReady('shell.lastSync')">{{ t('shell.lastSync') }} —</TextButton>
    </span>
  </PageSub>
</template>
