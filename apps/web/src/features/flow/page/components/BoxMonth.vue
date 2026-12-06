<script setup lang="ts">
import { ymLabel } from '@allot/core/calc'

import Button from '../../../../components/ui/Button.vue'
import IconButton from '../../../../components/ui/IconButton.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import TodoBox from '../../../../components/ui/TodoBox.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtDate, fmtMoney } from '../../../../lib/display'
import { dateLabel } from '../../../../lib/flow-look'
import { useFlow } from '../flowKey'
import { labelOf } from '../useFlowNames'

const {
  f,
  fig,
  payName,
  unlinked,
  transferOf,
  accTitle,
  titleOf,
  phaseRows,
  select,
  phaseEdit,
  pickFor,
  editTarget,
  editTransfer,
  absent,
  transfersThisMonth,
  payTargets,
} = useFlow()
</script>

<template>
  <PanelSection :title="t('flow.todo')">
    <span
      v-if="!unlinked.length && fig.rest >= 0"
      class="text-12 text-ink-3"
      >{{ t('flow.noTodo') }}</span
    >
    <TodoBox
      v-for="x in unlinked"
      :key="x.id"
      data-testid="todo-unlinked"
      :title="x.name"
      :reason="t('flow.unlinkedText')"
    >
      <Button
        sm
        @click="pickFor = x.id"
        >{{ t('flow.pickAccount') }}</Button
      >
    </TodoBox>
    <TodoBox
      v-if="fig.rest < 0"
      data-testid="todo-short"
      :title="t('flow.shortTitle')"
      :reason="
        t(fig.left < 0 ? 'flow.shortTargets' : 'flow.shortText', {
          amount: fmtMoney(-fig.rest),
        })
      "
    >
      <Button
        sm
        @click="select(f.pay)"
        >{{ t('flow.see') }}</Button
      >
    </TodoBox>
  </PanelSection>
  <PanelSection :title="t('flow.schedule')">
    <PanelRow
      plain
      :name="t('flow.schedPay', { from: payName, n: payTargets.length })"
      :sub="fmtDate(f.transferDate)"
      :dot="mark('out')"
      :amount="fmtMoney(payTargets.reduce((a, l) => a + l.amount, 0))"
    />
    <div
      v-for="x in transfersThisMonth"
      :key="x.l.key"
      class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
      data-testid="sched-transfer"
    >
      <PanelRow
        plain
        :name="transferOf(x.l.transferId)?.name ?? '—'"
        :sub="`${accTitle(x.from)} → ${titleOf(x.l.peer)} · ${dateLabel(x.l.date, f.period)}`"
        :dot="mark('out')"
        :amount="fmtMoney(x.l.amount)"
      />
      <IconButton
        icon="pencil"
        sm
        :label="t('flow.editOf', { name: transferOf(x.l.transferId)?.name ?? '' })"
        @click="editTransfer(x.l.transferId)"
      />
    </div>
    <span
      v-if="!transfersThisMonth.length"
      class="text-12 text-ink-3"
      >{{ t('flow.schedNone') }}</span
    >
  </PanelSection>
  <PanelSection :title="t('flow.phases')">
    <template #right
      ><Button
        sm
        icon="plus"
        data-testid="add-phase"
        @click="phaseEdit = { initial: null }"
        >{{ t('flow.addPhase') }}</Button
      ></template
    >
    <span
      v-if="!phaseRows.length"
      class="text-12 text-ink-3"
      >{{ t('flow.noPhase') }}</span
    >
    <div
      v-for="r in phaseRows"
      :key="r.p.id"
      class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
      data-testid="phase-row"
      :data-phase="r.p.name"
    >
      <PanelRow
        plain
        :name="`${t('payroll.phaseNo', { n: r.no })} ${r.p.name}${r.now ? ` · ${t('flow.now')}` : ''}`"
        :sub="
          [`${ymLabel(r.p.from)} ~ ${r.p.to ? ymLabel(r.p.to) : t('flow.ongoing')}`, r.p.note]
            .filter(Boolean)
            .join(' · ')
        "
        :dot="r.now ? 'bg-brand' : 'bg-neutral'"
        amount=""
      />
      <IconButton
        icon="chev-r"
        sm
        :label="t('flow.see')"
        @click="select(`ph:${r.p.id}`)"
      />
      <IconButton
        icon="pencil"
        sm
        :label="t('payroll.editPhaseOf', { name: r.p.name })"
        @click="phaseEdit = { initial: r.p }"
      />
    </div>
  </PanelSection>
  <PanelSection
    v-if="absent.length"
    :title="t('flow.absent.title', { n: absent.length })"
    :help="t('flow.absent.hint')"
    data-testid="absent"
  >
    <div
      v-for="n in absent"
      :key="n.id"
      class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
      data-testid="absent-row"
      :data-name="n.name"
    >
      <PanelRow
        plain
        :name="n.name ?? ''"
        :sub="n.targetKind ? labelOf(n.targetKind) : ''"
        dot="bg-neutral"
        :amount="fmtMoney(0)"
      />
      <IconButton
        icon="pencil"
        sm
        :label="t('flow.absent.edit', { name: n.name ?? '' })"
        @click="editTarget(n.targetId)"
      />
    </div>
  </PanelSection>
</template>
