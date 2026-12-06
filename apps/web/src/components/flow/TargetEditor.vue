<script setup lang="ts">
import type { AllocationTarget } from '@allot/core/data/types'

import DeleteAskDialog from '../../features/flow/dialogs/components/DeleteAskDialog.vue'
import TargetStepMore from '../../features/flow/dialogs/components/TargetStepMore.vue'
import { useTargetEditor } from '../../features/flow/dialogs/useTargetEditor'
// 분배 대상 추가·수정 (spec 019 S-19, S-25, S-26, S-30, S-34, rc2-7b, rc2-10 item 11; 0.1.10 rebuild in the kit's large
// dialog, a port of the old 돈의 흐름 target editor): name*, icon (the default of its label when none), the label
// (생활·구독·저축·투자·기타; 생활·구독 marked "(이미 있음)" when another target has it, still choosable: the server answers),
// the account* (the pay account and "연결 안 함" listed but not choosable, each saying why), how the amount is found
// (고정 / 나가는 만큼 / 여유 전부, for the labels that have a mode; 저축·투자 read their items' sum), the hint under it held
// at a fixed height, the memo, and the months it sends in (empty = no bound, null). Saved through useEditor; the API
// decides what is valid and its message is shown. A start month before this month is said in the foot, never refused.
// State: features/flow/dialogs/useTargetEditor.ts.
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconPicker from '../ui/IconPicker.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import Seg from '../ui/Seg.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: AllocationTarget | null
  /** a new target's account (the account card it was added from) */ accountId?: string | null
  ym: string
}>()
const emit = defineEmits<{ close: [] }>()

const {
  ed,
  edit,
  isNew,
  title,
  now,
  iconDef,
  icon,
  labelOpts,
  label,
  account,
  accountOpts,
  accountOff,
  MODES,
  hasMode,
  mode,
  takenBy,
  step,
  steps,
  next,
  modeHelp,
  modeLine,
  modeHint,
  groupSum,
  note,
  from,
  stop,
  showMonths,
  pastWarn,
  askDel,
  confirmDelete,
} = useTargetEditor(props, emit)
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('payroll.targetDesc')"
    :steps="steps"
    :step="step"
    @close="ed.close"
  >
    <template v-if="step === 1">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('payroll.name')"
        req
        ><TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          data-testid="tg-name"
      /></Field>
      <Field
        class="gap-2!"
        :label="t('kit.icon')"
        as-button
        ><IconPicker
          v-model="icon"
          :def="iconDef"
          can-def
          @def="edit.icon = null"
      /></Field>
      <!-- S-25, S-26: the label and the account, two to a row on a PC -->
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="t('flow.labelLabel')"
          as-button
        >
          <Dropdown
            :id="id"
            v-model="label"
            :options="labelOpts"
            :title="t('flow.labelLabel')"
            full
            :labelledby="lid"
            data-testid="target-label"
          />
        </Field>
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="t('payroll.colAccount')"
          req
          as-button
        >
          <Dropdown
            :id="id"
            v-model="account"
            :options="accountOpts"
            :off="accountOff"
            :title="t('payroll.colAccount')"
            full
            :labelledby="lid"
            data-testid="target-account"
          />
        </Field>
      </div>
      <!-- the mode row is always there (저축·투자: their items' sum, read only), and its hint keeps one height, so nothing
         under it moves when the label or the mode changes -->
      <div
        data-testid="field"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="tg-mode-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('flow.modeLabel') }}<HelpButton :text="modeHelp"
        /></span>
        <Seg
          class="flex! w-full!"
          v-if="hasMode"
          v-model="mode"
          :items="MODES"
          labelledby="tg-mode-l"
          data-testid="target-mode"
        />
        <ReadValue v-else>{{ groupSum }}</ReadValue>
        <span
          :class="takenBy ? 'text-warn-ink' : undefined"
          class="m-0 min-h-[1.45em] text-13 leading-[1.45] text-ink-3"
          data-testid="mode-hint"
          :aria-description="modeHint"
          >{{ modeLine }}</span
        >
      </div>
    </template>
    <TargetStepMore
      v-else
      v-model:note="note"
      v-model:from="from"
      v-model:stop="stop"
      :now="now"
      :show-months="showMonths"
      :is-new="isNew"
      @delete="askDel = true"
    />
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step = 1"
        >{{ t('common.back') }}</Button
      >
      <span
        :class="pastWarn ? 'text-warn-ink' : undefined"
        class="grow text-13 text-ink-3"
        data-testid="tg-past"
        >{{ pastWarn || t('common.stepOf', { n: step, total: 2 }) }}</span
      >
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 2"
        sm
        kind="pri"
        icon-end="chev-r"
        data-testid="tg-next"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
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
