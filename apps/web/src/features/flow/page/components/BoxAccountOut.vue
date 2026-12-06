<script setup lang="ts">
import type { MfAccount, MfIncome, MfOutgo } from '@allot/core/money-flow'

import IconButton from '../../../../components/ui/IconButton.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { useFlow } from '../flowKey'

defineProps<{
  pickedAccount: MfAccount
}>()
const {
  f,
  targetOf,
  transferOf,
  titleOf,
  lineName,
  lineSub,
  select,
  changing,
  editTarget,
  editTransfer,
  actualOut,
} = useFlow()
</script>

<template>
  <PanelSection
    :title="t('flow.outgoing')"
    data-testid="acc-out"
  >
    <template #right><b class="tabular-nums">{{ fmtMoney(pickedAccount.outSum) }}</b></template>
    <div
      v-for="l in pickedAccount.out"
      :key="l.key"
      class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
      data-testid="out-line"
      :data-kind="l.kind"
    >
      <PanelRow
        plain
        :name="lineName(l, 'out')"
        :sub="lineSub(l, 'out')"
        :dot="mark(l.kind === 'outgo' ? 'spend' : l.kind === 'pool' ? 'in' : 'out')"
        :amount="fmtMoney(l.amount)"
      />
      <template v-if="l.kind === 'transfer'">
        <IconButton
          icon="pencil"
          sm
          :label="t('flow.editOf', { name: transferOf(l.transferId)?.name ?? '' })"
          @click="editTransfer(l.transferId)"
        />
        <IconButton
          icon="swap"
          sm
          :label="t('flow.change.title', { name: transferOf(l.transferId)?.name ?? '' })"
          @click="changing = { kind: 'transfer', id: l.transferId! }"
        />
      </template>
      <IconButton
        v-else-if="(l.kind === 'target' || l.kind === 'group') && l.kept"
        icon="pencil"
        sm
        :label="t('flow.editOf', { name: targetOf(l.targetId)?.name ?? '' })"
        @click="editTarget(l.targetId)"
      />
      <IconButton
        v-else-if="l.peer"
        icon="chev-r"
        sm
        :label="t('flow.see')"
        @click="select(l.peer)"
      />
    </div>
    <span
      v-if="!pickedAccount.out.length"
      class="text-12 text-ink-3"
      >{{ t('flow.none') }}</span
    >
  </PanelSection>

  <PanelSection
    :title="pickedAccount.pay ? t('flow.kRest') : t('flow.leftHere')"
    data-testid="acc-left"
  >
    <b
      :class="pickedAccount.left < 0 ? 'text-warn-ink' : 'text-rest-ink'"
      class="tabular-nums"
      data-testid="left-here"
      >{{ fmtMoney(pickedAccount.left) }}</b
    >
    <span
      v-if="pickedAccount.pay"
      class="text-12 text-ink-3"
      >{{
        f.rest.to ? t('mf.restTo', { name: titleOf(f.rest.to) }) : t('payroll.leftoverNote')
      }}</span
    >
    <span
      v-if="pickedAccount.in.some((l) => l.apart)"
      class="text-12 text-ink-3"
      >{{ t('mf.apartNote') }}</span
    >
    <span
      v-if="actualOut"
      class="text-12 text-ink-3 tabular-nums"
      data-testid="left-actual"
      >{{
        t(actualOut > 0 ? 'flow.leftActualMore' : 'flow.leftActualLess', {
          amount: fmtMoney(Math.abs(actualOut)),
        })
      }}</span
    >
  </PanelSection>
</template>
