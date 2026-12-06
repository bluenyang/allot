<script setup lang="ts">
import { pctOf } from '@allot/core/budget-page'
import { ymLabel } from '@allot/core/calc'
import type { AllocationTarget } from '@allot/core/data/types'

import { useAdjust } from '../../features/flow/dialogs/useAdjust'
// 조정 (spec 013 S-14; 0.1.10 rebuild in the kit's large dialog, a port of BudgetAdjustEditor without its `total` mode):
// one target of the pay split in one month. "이번 달만" writes a month adjustment of that month and target (one row,
// `month-adjusts`) with its reason; "이 구간 끝까지" writes the amount of that month's phase with every other field of the
// phase as it was (not offered for a Savings / Investment total in the amount split, nor without a phase that month:
// `phaseScope`), and takes away the month's adjustment, which would hide the new amount. "조정 되돌리기" deletes the
// month's adjustment. The remainder before → after (and each Savings / Investment item's new amount) is worked out on a
// copy of the state (`adjustPreview`). An emptied amount field means 0; anything else goes to the API as typed.
// State and actions: features/flow/dialogs/useAdjust.ts.
import { t } from '../../i18n'
import { wonText } from '../../lib/format'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import ResultBox from '../ui/ResultBox.vue'
import Seg from '../ui/Seg.vue'
import SumLine from '../ui/SumLine.vue'
import TextArea from '../ui/TextArea.vue'

const props = defineProps<{
  target: AllocationTarget
  ym: string
  /** the take-home the screen shows */ pay: number
}>()
const emit = defineEmits<{ close: [] }>()

const {
  existing,
  start,
  group,
  cat,
  draft,
  value,
  preview,
  QUICK,
  quickLabel,
  bump,
  scope,
  scopes,
  scopeHint,
  onlyMonth,
  kindLabel,
  amountSplit,
  itemRows,
  itemSum,
  restName,
  signed,
  title,
  desc,
  reason,
  error,
  busy,
  save,
  revert,
} = useAdjust(props, () => emit('close'))
</script>

<template>
  <Dialog
    :title="title"
    :hint="desc"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      :label="start.total ? t('budget.adjust.baseTotal', { cat }) : t('budget.adjust.base')"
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
        ><span class="grow">{{ kindLabel }}</span
        ><b class="tabular-nums">{{ wonText(start.base) }}</b></ReadValue
      >
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="start.total ? t('budget.adjust.amountTotal', { cat }) : t('budget.adjust.amount')"
      req
    >
      <MoneyInput
        :id="id"
        v-model="draft"
        data-testid="ad-amount"
      />
      <!-- spec 019 S-23 (review rc2-r5 F-1): what it also sends is beside its own amount, not in it -->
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
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="d in QUICK"
          :key="d"
          type="button"
          class="inline-flex h-9.5 items-center gap-1.5 rounded-[16px] border border-line-2 bg-card px-3.5 py-0 text-14 font-medium text-label hover:border-brand hover:text-brand"
          @click="bump(d)"
        >
          {{ quickLabel(d) }}
        </button>
      </div>
    </Field>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="ad-scope-l"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('budget.adjust.scope') }}</span
      >
      <Seg
        class="flex! w-full!"
        v-model="scope"
        :items="scopes"
        labelledby="ad-scope-l"
        data-testid="ad-scope"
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
        }}</span
      >
    </div>
    <!-- the reason is kept with the month's adjustment only: always shown, off for the phase scope -->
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
        data-testid="ad-reason"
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
        data-testid="ad-revert"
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
      <span class="grow text-13 text-ink-3">{{ t('budget.editor.saveHint') }}</span>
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
        @click="save"
        >{{ t('budget.adjust.apply') }}</Button
      >
    </template>
  </Dialog>
</template>
