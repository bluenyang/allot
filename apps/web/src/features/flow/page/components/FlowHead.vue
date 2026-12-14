<script setup lang="ts">
import Button from '../../../../components/ui/Button.vue'
import Dropdown from '../../../../components/ui/Dropdown.vue'
import MonthPicker from '../../../../components/ui/MonthPicker.vue'
import PageHead from '../../../../components/ui/PageHead.vue'
import PageSub from '../../../../components/ui/PageSub.vue'
import Pill from '../../../../components/ui/Pill.vue'
import StatTile from '../../../../components/ui/StatTile.vue'
import { t } from '../../../../i18n'
import { useFlow } from '../flowKey'

const {
  thisYm,
  ym,
  monthName,
  payTry,
  NO_PHASE,
  phase,
  phaseText,
  period,
  band,
  phaseRows,
  phaseOptions,
  phaseModel,
  phaseNote,
  tiles,
  flowTrend,
  phaseEdit,
  accEdit,
  sendFrom,
  editOpen,
  exportCsv,
} = useFlow()
</script>

<template>
  <PageHead
    :title="t('flow.title')"
    :help="t('mf.headDesc')"
    :csv="{ label: t('mf.csvLabel', { month: monthName }), testid: 'flow-csv' }"
    :add="{ label: t('mf.editSplit'), icon: 'pencil', testid: 'flow-edit' }"
    @csv="exportCsv"
    @add="editOpen = { targetId: null }"
  >
    <template #month
      ><MonthPicker
        v-model="ym"
        :now="thisYm"
        :band="band"
        :group="t('flow.month')"
    /></template>
  </PageHead>
  <!-- the 구간 toolbar (the design's), with what the head had before: the phase pill, the period, + 통장, + 보내기 -->
  <PageSub data-testid="flow-tool">
    <span
      id="flow-seg-l"
      class="text-12 text-ink-3"
      >{{ t('mf.seg') }}</span
    >
    <Dropdown
      v-if="phaseRows.length"
      v-model="phaseModel"
      :options="phaseOptions"
      :title="t('mf.seg')"
      labelledby="flow-seg-l"
      :off="[NO_PHASE]"
      data-testid="flow-seg"
    />
    <Pill
      tone="none"
      :tip="[phaseText, period, phase ? t('mf.phaseTip') : ''].filter(Boolean).join('\n')"
      data-testid="flow-phase"
      >{{ phaseText }}</Pill
    >
    <Pill
      v-if="payTry !== null"
      tone="warn"
      data-testid="pay-temp"
      >{{ t('payroll.payTemp') }}</Pill
    >
    <span class="text-12 text-ink-3 tabular-nums"
      >{{ phaseNote
      }}<template v-if="period">
        · <span data-testid="flow-period">{{ period }}</span></template
      ></span
    >
    <template #actions>
      <Button
        sm
        icon="layers"
        data-testid="add-phase-head"
        @click="phaseEdit = { initial: null }"
        >{{ t('flow.addPhase') }}</Button
      >
      <Button
        sm
        icon="landmark"
        data-testid="add-account"
        @click="accEdit = null"
        >{{ t('flow.addAccountLabel') }}</Button
      >
      <Button
        sm
        icon="send"
        data-testid="add-send"
        @click="sendFrom = 'pay'"
        >{{ t('flow.addSend') }}</Button
      >
    </template>
  </PageSub>
  <section
    class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5"
    data-testid="flow-summary"
    :aria-label="t('mf.summaryLabel', { month: monthName })"
  >
    <StatTile
      v-for="k in tiles"
      :key="k.k"
      :data-kpi="k.k"
      :tone="k.tone"
      :label="k.label"
      :value="k.value"
      :sub="k.sub"
      :warn="k.warn"
      :trend="flowTrend(k.k as 'in' | 'send' | 'rest')"
    />
  </section>
</template>
