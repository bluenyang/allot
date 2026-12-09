<script setup lang="ts">
import SendTransferFields from '../../features/flow/dialogs/components/SendTransferFields.vue'
import { useSend } from '../../features/flow/dialogs/useSend'
// 새로 보내기 (spec 019 S-15; 0.1.10 rebuild in the kit's large dialog): money sent every month from an account of 자금 흐름.
// From the pay account ('pay': 급여 통장, or the account the salary comes into) it is an allocation target: a fixed target
// to the account it goes to, in the mode 고정 금액 (its amount goes into the phase of the month looked at, in one change set
// with the target: `newTargetOps` + `saveBatch`) or 나가는 만큼 (S-15: what leaves that account). From any other account it
// is a regular transfer (spec 019 S-8: amount, day and its weekend rule, start and stop month). The API decides what is
// valid; the checks here only say what is missing before a request (as before). A past start month is said in the foot.
// State and save: features/flow/dialogs/useSend.ts.
import { t } from '../../i18n'
import { store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ fromId: string; ym: string; payName: string }>()
const emit = defineEmits<{ close: [] }>()

const {
  now,
  from,
  to,
  name,
  how,
  amount,
  day,
  fromYm,
  stop,
  shift,
  note,
  error,
  busy,
  isPay,
  fromOpts,
  toOpts,
  phase,
  phaseLabel,
  HOWS,
  SHIFTS,
  dayOpts,
  pastWarn,
  save,
} = useSend(props, emit)
</script>

<template>
  <Dialog
    :title="t('flow.send.title')"
    :hint="t('flow.send.desc')"
    :width="680"
    data-testid="send-dialog"
    @close="emit('close')"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('flow.send.from')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="from"
          :options="fromOpts"
          :title="t('flow.send.from')"
          full
          :labelledby="lid"
          data-testid="tr-from"
        />
      </Field>
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('flow.send.to')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="to"
          :options="toOpts"
          :title="t('flow.send.to')"
          full
          :labelledby="lid"
          data-testid="tr-to"
        />
      </Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('flow.send.name')"
      req
      ><TextInput
        :id="id"
        v-model="name"
        autocomplete="off"
        :maxlength="60"
        :placeholder="t('flow.send.namePh')"
        data-testid="tr-name"
    /></Field>
    <template v-if="isPay">
      <div
        data-testid="field"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sd-how-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('flow.send.how')
          }}<HelpButton
            v-if="how !== 'amount'"
            :text="t('flow.send.outgoHint')"
        /></span>
        <Seg
          class="flex! w-full!"
          v-model="how"
          :items="HOWS"
          labelledby="sd-how-l"
          data-testid="send-how"
        />
      </div>
      <Field
        class="gap-2!"
        v-if="how === 'amount' && phase"
        v-slot="{ id }"
        :label="t('transfers.amount')"
        :hint="t('flow.send.fixedHint', { phase: phaseLabel })"
      >
        <MoneyInput
          :id="id"
          v-model="amount"
          data-testid="tr-amount"
        />
      </Field>
      <Note
        v-else-if="how === 'amount'"
        data-testid="send-no-phase"
        >{{ t('flow.send.noPhaseHint') }}</Note
      >
      <span class="text-13 text-ink-3">{{
        t('flow.send.payDay', { n: store.settings.transferDay })
      }}</span>
    </template>
    <SendTransferFields
      v-else
      v-model:amount="amount"
      v-model:day="day"
      v-model:shift="shift"
      v-model:from-ym="fromYm"
      v-model:stop="stop"
      :now="now"
      :day-opts="dayOpts"
      :shifts="SHIFTS"
    />
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('transfers.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        data-testid="tr-note"
    /></Field>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span
        class="min-w-0 grow text-13 font-semibold text-ink-3 text-warn-ink!"
        role="status"
        data-testid="past-warn"
        >{{ pastWarn }}</span
      >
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
        >{{ t('flow.send.add') }}</Button
      >
    </template>
  </Dialog>
</template>
