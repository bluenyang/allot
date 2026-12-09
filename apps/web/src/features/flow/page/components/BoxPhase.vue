<script setup lang="ts">
import { ymLabel } from '@allot/core/calc'

import Button from '../../../../components/ui/Button.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { useFlow } from '../flowKey'
import type { FlowBoxData } from '../useFlowBoxData'

defineProps<{
  phaseView: NonNullable<FlowBoxData['phaseView']['value']>
}>()
const { ym, phaseEdit } = useFlow()
</script>

<template>
  <PanelSection :title="t('flow.phaseFrom', { ym: ymLabel(phaseView.p.from) })">
    <template #right
      ><span class="text-12 text-ink-3 tabular-nums"
        >{{ t('payroll.phaseNo', { n: phaseView.no }) }} · {{ ymLabel(phaseView.p.from) }} ~
        {{ phaseView.p.to ? ymLabel(phaseView.p.to) : t('flow.ongoing') }}</span
      ></template
    >
    <div>
      <PanelRow
        v-for="a in phaseView.amounts"
        :key="a.id"
        plain
        :name="a.name"
        :sub="a.was !== null && a.was !== a.now ? t('mf.was', { amount: fmtMoney(a.was) }) : ''"
        dot="bg-neutral"
        :amount="fmtMoney(a.now)"
      />
    </div>
    <span
      v-if="!phaseView.amounts.length"
      class="text-12 text-ink-3"
      >{{ t('mf.phaseNoAmounts') }}</span
    >
  </PanelSection>
  <PanelSection :title="t('flow.phaseRest', { ym: ymLabel(phaseView.start) })">
    <b
      :class="phaseView.fig.rest < 0 ? 'text-warn-ink' : 'text-rest-ink'"
      data-testid="big"
      class="tabular-nums"
      >{{ fmtMoney(phaseView.fig.rest) }}</b
    >
    <span class="text-12 text-ink-3 tabular-nums"
      >{{ t('flow.kLeft', { amount: fmtMoney(phaseView.fig.left) }) }} ·
      {{ t('flow.kSpend', { amount: fmtMoney(-phaseView.fig.out) }) }}</span
    >
    <span
      v-if="phaseView.p.note"
      class="text-12 text-ink-3"
      >{{ phaseView.p.note }}</span
    >
  </PanelSection>
  <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
    <Button
      sm
      icon="pencil"
      @click="phaseEdit = { initial: phaseView.p }"
      >{{ t('flow.edit') }}</Button
    >
    <Button
      sm
      @click="ym = phaseView.start"
      >{{ t('flow.phaseGo', { ym: ymLabel(phaseView.start) }) }}</Button
    >
    <Button
      sm
      icon="plus"
      @click="phaseEdit = { initial: null }"
      >{{ t('flow.addPhase') }}</Button
    >
  </div>
</template>
