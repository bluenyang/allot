<script setup lang="ts">
import type { MfAccount, MfIncome, MfOutgo } from '@allot/core/money-flow'

import Button from '../../../../components/ui/Button.vue'
import Note from '../../../../components/ui/Note.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import { ink, mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { dateLabel } from '../../../../lib/flow-look'
import { useFlow } from '../flowKey'

defineProps<{
  pickedIncome: MfIncome
}>()
const { f, payName, titleOf, select, outgoEdit } = useFlow()
</script>

<template>
  <PanelSection
    :title="t('flow.inc.used')"
    data-testid="income-box"
  >
    <template #right
      ><OpenLink
        to="/income"
        :name="t('shell.pages.income')"
    /></template>
    <b
      data-testid="big"
      class="text-income-ink tabular-nums"
      >{{ fmtMoney(pickedIncome.amount) }}</b
    >
    <PanelRow
      plain
      :name="t('flow.inc.received')"
      :sub="
        pickedIncome.extra
          ? t('flow.extra')
          : pickedIncome.received !== null
            ? t('mf.incGot', { amount: fmtMoney(pickedIncome.expected ?? 0) })
            : t('mf.incWait')
      "
      :dot="mark('in')"
      :amount="pickedIncome.received !== null ? fmtMoney(pickedIncome.received) : '—'"
    />
    <PanelRow
      plain
      :name="t('flow.inc.account')"
      :sub="dateLabel(pickedIncome.date, f.period)"
      dot="bg-neutral"
      :amount="titleOf(pickedIncome.to)"
    />
    <Note>{{
      pickedIncome.to === f.pay
        ? t('flow.inc.pooled', { pay: payName })
        : t('mf.poolNote', { name: titleOf(pickedIncome.to), pay: payName })
    }}</Note>
  </PanelSection>
  <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
    <Button
      sm
      icon="plus"
      data-testid="add-outgo"
      @click="
        outgoEdit = {
          initial: null,
          source: {
            income: pickedIncome.key.startsWith('x:') ? 'salary' : pickedIncome.key,
          },
        }
      "
      >{{ t('flow.ocEd.add') }}</Button
    >
    <Button
      sm
      icon="swap"
      @click="select(pickedIncome.to)"
      >{{ t('mf.seeOf', { name: titleOf(pickedIncome.to) }) }}</Button
    >
  </div>
</template>
