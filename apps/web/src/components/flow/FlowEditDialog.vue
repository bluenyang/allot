<script setup lang="ts">
// 분배 고치기 (spec 022 R-4, the design's "{name} 고치기" with 적용 범위): one target of the pay split, its amount and where
// the change goes — 이 달만 (a month adjustment of that month, `month-adjusts`, with its reason, as AdjustDialog), 이 구간
// (the amount of that month's phase, every other field of the phase as it was; the month's adjustment, which would hide
// it, goes), 새 구간 (the phase editor opens on a new phase from the next month, filled with this phase's amounts and the
// new one, everything still editable there). The date is the split's day (settings), shown only. The left over before →
// after for 이 달만 / 이 구간 (adjustPreview). Saved at once: the note says from when it counts. A target whose amount is
// not a phase amount (나가는 만큼, a Savings / Investment total split by amount) has no 이 구간 / 새 구간, as AdjustDialog.
// State and save: features/flow/dialogs/useFlowEdit.ts.
import { ymLabel } from '@allot/core/calc'

import { useFlowEdit } from '../../features/flow/dialogs/useFlowEdit'
import { t, type MessageKey } from '../../i18n'
import { wonText } from '../../lib/format'
import Button from '../ui/Button.vue'
import ChoiceCards from '../ui/ChoiceCards.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Icon from '../ui/Icon.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import ResultBox from '../ui/ResultBox.vue'
import TextArea from '../ui/TextArea.vue'

const props = defineProps<{
  ym: string
  /** the take-home the screen shows */ pay: number
  targetId?: string | null
}>()
const emit = defineEmits<{
  close: []
  newPhase: [draft: { from: string; amounts: Record<string, number> }]
  editTarget: [id: string]
}>()

const {
  options,
  tid,
  target,
  existing,
  start,
  scope,
  draft,
  reason,
  scopes,
  preview,
  signed,
  restName,
  day,
  when,
  title,
  error,
  busy,
  save,
} = useFlowEdit(props, emit)
</script>

<template>
  <Dialog
    :title="title"
    :hint="t('mf.edit.hint', { ym: ymLabel(ym) })"
    @close="emit('close')"
  >
    <template v-if="target">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('mf.edit.target')"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="tid"
          :options="options"
          :title="t('mf.edit.target')"
          full
          :labelledby="lid"
          data-testid="fe-target"
        />
      </Field>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="
            start.total
              ? t('budget.adjust.amountTotal', {
                  cat: t(`budget.${target.kind as 'saving' | 'invest'}.cat` as MessageKey),
                })
              : t('budget.adjust.amount')
          "
          req
          :hint="
            existing
              ? t('budget.adjust.nowAdjusted', {
                  ym: ymLabel(ym),
                  amount: wonText(existing.amount),
                })
              : t('mf.edit.base', { amount: wonText(start.base) })
          "
        >
          <MoneyInput
            :id="id"
            v-model="draft"
            data-testid="fe-amount"
          />
        </Field>
        <Field
          class="gap-2!"
          :label="t('mf.edit.date')"
          as-button
          :hint="t('mf.edit.dateHint')"
        >
          <ReadValue><span class="tabular-nums">{{ t('mf.edit.dateV', { day }) }}</span></ReadValue>
        </Field>
      </div>
      <div
        data-testid="field"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="fe-scope-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('mf.edit.scope') }}</span
        >
        <ChoiceCards
          v-model="scope"
          :items="scopes"
          labelledby="fe-scope-l"
          :cols="3"
          data-testid="fe-scope"
        />
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id, hid }"
        :label="t('budget.adjust.reason')"
        opt
        :hint="scope !== 'month' ? t('fd.adjust.reasonOff') : undefined"
      >
        <TextArea
          :id="id"
          v-model="reason"
          :placeholder="t('budget.adjust.reasonPh')"
          :describedby="hid"
          :disabled="scope !== 'month'"
          data-testid="fe-reason"
        />
      </Field>
      <ResultBox
        v-if="preview"
        :label="restName"
        :value="`${signed(preview.before)} → ${signed(preview.after)}`"
        :color="preview.after < 0 ? 'text-warn-ink' : undefined"
        :hint="preview.after < 0 ? t('budget.total.short') : undefined"
        data-testid="fe-preview"
      />
      <div
        class="flex items-start gap-2.5 rounded-[10px] bg-soft p-3 text-13 leading-[1.5] text-ink-3"
        role="note"
        data-testid="fe-when"
      >
        <Icon
          class="mt-0.25 text-ink-3"
          name="clock"
          :size="16"
        /><span>{{ when }}</span>
      </div>
    </template>
    <Note v-else>{{ t('mf.edit.none') }}</Note>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <Button
        v-if="target"
        sm
        kind="ghost"
        icon="pencil"
        data-testid="fe-edit-target"
        @click="emit('editTarget', target.id)"
        >{{ t('mf.edit.editTarget') }}</Button
      >
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="target"
        sm
        kind="pri"
        :disabled="busy"
        data-testid="fe-save"
        @click="save"
        >{{ scope === 'new' ? t('common.next') : t('common.save') }}</Button
      >
    </template>
  </Dialog>
</template>
