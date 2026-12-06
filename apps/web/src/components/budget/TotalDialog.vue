<script setup lang="ts">
import { pctOf } from '@allot/core/budget-page'
import { ymLabel } from '@allot/core/calc'
import type { AllocationTarget } from '@allot/core/data/types'

// 총액 수정 (spec 013 S-3, S-14; spec 022 R-4 in the kit's large dialog — a port of BudgetAdjustEditor's `total` mode): the
// Savings / Investment target in one month. "이번 달만" writes that month's adjustment (one row, `month-adjusts`) with its
// reason; "구간 N 끝까지" writes the amount of that month's phase with every other field of the phase as it was (offered
// only with a phase and in the ratio split: `phaseScope`), first when offered and no adjustment exists, and takes away the
// month's adjustment, which would hide the new amount. "조정 되돌리기" deletes the month's adjustment. The remainder
// before → after and each item's new amount are worked out on a copy of the state (`adjustPreview`). An emptied amount
// means 0; anything else goes to the API as typed and its message is shown.
import { useTotalForm } from '../../features/budget/useTotalForm'
import { t } from '../../i18n'
import { wonText } from '../../lib/format'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import ReadValue from '../ui/ReadValue.vue'
import ResultBox from '../ui/ResultBox.vue'
import Seg from '../ui/Seg.vue'
import SumLine from '../ui/SumLine.vue'
import TextArea from '../ui/TextArea.vue'

const props = defineProps<{ target: AllocationTarget; ym: string }>()
const emit = defineEmits<{ close: [] }>()

const {
  existing,
  start,
  baseLine,
  draft,
  preview,
  value,
  cat,
  scope,
  scopes,
  scopeHint,
  onlyMonth,
  reason,
  restName,
  signed,
  itemRows,
  amountSplit,
  group,
  itemSum,
  busy,
  error,
  revert,
  save,
} = useTotalForm(props, emit)
</script>

<template>
  <Dialog
    :title="t('budget.total.title', { cat })"
    :hint="t('budget.total.desc', { cat })"
    data-testid="total-dialog"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      :label="t('budget.total.now')"
      as-button
      :hint="
        existing
          ? t('budget.adjust.nowAdjusted', {
              ym: ymLabel(props.ym),
              amount: wonText(existing.amount),
            })
          : undefined
      "
    >
      <ReadValue
        ><span class="grow">{{ baseLine }}</span
        ><b class="tabular-nums">{{ wonText(start.base) }}</b></ReadValue
      >
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('budget.total.value')"
      req
    >
      <MoneyInput
        :id="id"
        v-model="draft"
        data-testid="total-amount"
      />
      <span
        v-if="preview.parts"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        data-testid="adjust-along"
        >{{
          t('budget.adjust.alongLine', {
            parts: wonText(preview.parts),
            total: wonText(value + (preview.parts ?? 0)),
          })
        }}</span
      >
      <span
        v-if="start.total"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('budget.adjust.totalHint', { cat }) }}</span
      >
    </Field>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="tt-scope-l"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('budget.total.scope') }}</span
      >
      <Seg
        class="flex! w-full!"
        v-model="scope"
        :items="scopes"
        labelledby="tt-scope-l"
        data-testid="total-scope"
      />
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ scopeHint }}</span>
      <span
        v-if="onlyMonth"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{
          t(
            onlyMonth === 'amountSplit'
              ? 'budget.adjust.onlyMonthAmount'
              : 'budget.adjust.onlyMonthNoPhase',
          )
        }}
        <OpenLink
          v-if="onlyMonth === 'noPhase'"
          to="/flow"
          :name="t('mf.title')"
          @click="emit('close')"
      /></span>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id, hid }"
      :label="t('budget.adjust.reason')"
      opt
      :hint="scope === 'phase' ? t('fd.adjust.reasonOff') : undefined"
    >
      <TextArea
        :id="id"
        v-model="reason"
        :placeholder="t('budget.adjust.reasonPh')"
        :describedby="hid"
        :disabled="scope === 'phase'"
        data-testid="total-reason"
      />
    </Field>
    <div
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="adjust-preview"
    >
      <ResultBox
        :label="restName"
        :value="`${signed(preview.before)} → ${signed(preview.after)}`"
        :color="preview.after < 0 ? 'text-warn-ink' : undefined"
        :hint="preview.after < 0 ? t('budget.total.short') : undefined"
      />
      <template v-if="itemRows.length">
        <span
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t(amountSplit ? 'budget.total.amountSpread' : 'budget.total.redo') }}</span
        >
        <SumLine
          v-for="r in itemRows"
          :key="r.account.id"
          :name="r.account.name"
          :sub="amountSplit ? undefined : `${pctOf(r.account.ratio ?? 0)}%`"
          :value="wonText(r.amount)"
        />
        <SumLine
          :name="t('budget.adjust.itemsSum', { cat })"
          :value="wonText(itemSum)"
        />
      </template>
      <span
        v-else-if="group && amountSplit"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('budget.total.amountKeep', { cat }) }}</span
      >
    </div>
    <DangerBox
      v-if="existing"
      :title="t('budget.adjust.revert')"
      :text="t('budget.adjust.revertText', { amount: wonText(start.base) })"
    >
      <Button
        sm
        kind="bad"
        icon="undo"
        :disabled="busy"
        data-testid="total-revert"
        @click="revert"
        >{{ t('budget.adjust.revert') }}</Button
      >
    </DangerBox>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ t('budget.v.saveNow') }}</span>
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        data-testid="total-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
</template>
