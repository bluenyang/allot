<script setup lang="ts">
import { adjustable } from '@allot/core/budget-page'
import { modeOf, sendKind } from '@allot/core/calc'
import type { MfAccount, MfIncome, MfOutgo } from '@allot/core/money-flow'

import Button from '../../../../components/ui/Button.vue'
import IconButton from '../../../../components/ui/IconButton.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import { ink, mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { useFlow } from '../flowKey'
import { KIND_PATH, labelOf } from '../useFlowNames'

defineProps<{
  pickedAccount: MfAccount
}>()
const {
  targetOf,
  transferOf,
  lineName,
  lineSub,
  select,
  adjusting,
  changing,
  editTarget,
  editTransfer,
  viewCalc,
} = useFlow()
</script>

<template>
  <PanelSection
    :title="t('flow.received')"
    data-testid="acc-in"
  >
    <template #right
      ><span class="text-12 text-ink-3">{{ t(`mf.kind.${pickedAccount.kind}`) }}</span></template
    >
    <b
      data-testid="big"
      class="text-income-ink tabular-nums"
      >{{ fmtMoney(pickedAccount.inSum) }}</b
    >
    <div
      v-for="l in pickedAccount.in"
      :key="l.key"
      class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
      data-testid="in-line"
      :data-kind="l.kind"
    >
      <PanelRow
        plain
        :name="lineName(l, 'in')"
        :sub="lineSub(l, 'in')"
        :dot="
          mark(l.kind === 'income' || l.kind === 'pool' ? 'in' : l.kind === 'rest' ? 'rest' : 'out')
        "
        :amount="fmtMoney(l.amount)"
      />
      <!-- a target's line, and the 여유 전부 target's (rest): its pencil opens the target (spec 019 S-32) -->
      <template
        v-if="
          (l.kind === 'target' || l.kind === 'group' || l.kind === 'rest') && targetOf(l.targetId)
        "
      >
        <IconButton
          icon="pencil"
          sm
          :label="t('flow.editOf', { name: targetOf(l.targetId)!.name })"
          @click="editTarget(l.targetId)"
        />
      </template>
      <IconButton
        v-else-if="l.kind === 'transfer'"
        icon="pencil"
        sm
        :label="t('flow.editOf', { name: transferOf(l.transferId)?.name ?? '' })"
        @click="editTransfer(l.transferId)"
      />
      <IconButton
        v-else-if="l.peer && !l.peer.startsWith('in:') && l.peer !== pickedAccount.id"
        icon="chev-r"
        sm
        :label="t('flow.see')"
        @click="select(l.peer)"
      />
      <IconButton
        v-else-if="l.peer?.startsWith('in:')"
        icon="chev-r"
        sm
        :label="t('flow.see')"
        @click="select(l.peer)"
      />
    </div>
    <!-- what can be done to each target that sends here -->
    <template
      v-for="l in pickedAccount.in.filter(
        (x) => (x.kind === 'target' || x.kind === 'group') && targetOf(x.targetId),
      )"
      :key="`act-${l.key}`"
    >
      <div
        class="flex flex-wrap items-center gap-2"
        :data-target="l.targetId"
      >
        <span class="[flex:1_1_100%] text-12 text-ink-3">{{ targetOf(l.targetId)!.name }}</span>
        <Button
          v-if="adjustable(targetOf(l.targetId)!.kind)"
          sm
          @click="adjusting = targetOf(l.targetId)!"
          >{{ t('flow.adjust') }}</Button
        >
        <Button
          v-if="['saving', 'invest'].includes(targetOf(l.targetId)!.kind)"
          sm
          @click="viewCalc(targetOf(l.targetId), l.amount)"
          >{{ t('flow.calc') }}</Button
        >
        <Button
          v-if="sendKind(targetOf(l.targetId)!) && modeOf(targetOf(l.targetId)!) === 'amount'"
          sm
          icon="swap"
          data-testid="change-from"
          @click="changing = { kind: 'target', id: l.targetId! }"
          >{{ t('flow.change.btn') }}</Button
        >
        <OpenLink
          v-if="KIND_PATH[targetOf(l.targetId)!.kind]"
          :to="KIND_PATH[targetOf(l.targetId)!.kind]!"
          :name="labelOf(targetOf(l.targetId)!.kind)"
        />
      </div>
    </template>
    <span
      v-if="!pickedAccount.in.length"
      class="text-12 text-ink-3"
      data-testid="own-hint"
      >{{ t('flow.acc.own') }}</span
    >
  </PanelSection>
</template>
