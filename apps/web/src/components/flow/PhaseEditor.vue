<script setup lang="ts">
import { ymLabel } from '@allot/core/calc'
import type { Phase } from '@allot/core/data/types'

import DeleteAskDialog from '../../features/flow/dialogs/components/DeleteAskDialog.vue'
import PhaseAmounts from '../../features/flow/dialogs/components/PhaseAmounts.vue'
import { usePhaseEditor } from '../../features/flow/dialogs/usePhaseEditor'
// 구간 추가·수정 (spec 010–019, S-17; 0.1.10 rebuild in the kit's large dialog, a port of the old 돈의 흐름 phase editor):
// name*, memo, the start month, the end month (empty = no end, null), the amounts of the targets shown — a 고정 target of
// a sending label and the Savings / Investment total split by ratio — two to a row (an emptied field means 0, as the
// number field did), '+ 이 구간에 넣기 · n' with the other targets as chips (each still takes and keeps its amount the same
// way once shown), the Savings / Investment targets split by amount (their items' sum) with a link to their menu, and a
// preview of the first month's bar with only this phase. The stored phase `label` is never shown and is sent back as it
// was; the phase number is automatic. Saved through useEditor; the API decides what is valid and its message is shown.
// State: features/flow/dialogs/usePhaseEditor.ts; the amounts: features/flow/dialogs/components/PhaseAmounts.vue.
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MonthPicker from '../ui/MonthPicker.vue'
import Note from '../ui/Note.vue'
import RatioBar from '../ui/RatioBar.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: Phase | null
  /** the month looked at: a new phase starts on it */
  ym: string
  /** a new phase filled in ahead (자금 흐름's 고치기 › 새 구간, spec 022 R-4): its start and amounts, still all editable */
  draft?: { from: string; amounts: Record<string, number> }
}>()
const emit = defineEmits<{ close: [] }>()

const {
  ed,
  edit,
  isNew,
  title,
  now,
  note,
  to,
  amountTargets,
  itemSumTargets,
  amountOf,
  setAmount,
  addOpen,
  shown,
  hidden,
  showTarget,
  menuOf,
  preview,
  askDel,
  confirmDelete,
} = usePhaseEditor(props, emit)
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :placeholder="t('payroll.phaseNamePh')"
        data-testid="ph-name"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        data-testid="ph-note"
    /></Field>
    <div
      class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))]"
    >
      <Field
        class="gap-2!"
        :label="t('payroll.startMonth')"
        req
        as-button
        ><MonthPicker
          v-model="edit.from"
          :now="now"
          field
          clearable
          :group="t('payroll.startMonth')"
          data-testid="ph-from"
      /></Field>
      <Field
        class="gap-2!"
        :label="t('payroll.endMonth')"
        as-button
        ><MonthPicker
          v-model="to"
          :now="now"
          field
          clearable
          :placeholder="t('common.noMonth')"
          :group="t('payroll.endMonth')"
          data-testid="ph-to"
      /></Field>
    </div>
    <PhaseAmounts
      v-if="amountTargets.length || itemSumTargets.length"
      v-model:add-open="addOpen"
      :shown="shown"
      :hidden="hidden"
      :item-sum-targets="itemSumTargets"
      :amount-of="amountOf"
      :menu-of="menuOf"
      @set-amount="setAmount"
      @show="showTarget"
    />
    <div
      v-if="preview"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="phase-preview"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('payroll.phasePreview', { ym: ymLabel(preview.ym) }) }}</span
      >
      <RatioBar
        :parts="preview.parts"
        :label="t('payroll.phasePreview', { ym: ymLabel(preview.ym) })"
      />
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ preview.line }}</span>
    </div>
    <DangerBox
      v-if="!isNew"
      :title="t('fd.phase.delHead')"
      :text="t('fd.phase.delText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="ed.busy.value"
        @click="ed.save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <DeleteAskDialog
    v-if="askDel && edit && props.initial"
    :name="props.initial.name"
    :keep-label="t('common.cancel')"
    :busy="ed.busy.value"
    @close="askDel = false"
    @confirm="confirmDelete"
  />
</template>
