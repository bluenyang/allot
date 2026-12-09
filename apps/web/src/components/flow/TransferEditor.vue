<script setup lang="ts">
import type { AccountTransfer } from '@allot/core/data/types'

import DeleteAskDialog from '../../features/flow/dialogs/components/DeleteAskDialog.vue'
import TransferSchedule from '../../features/flow/dialogs/components/TransferSchedule.vue'
import { useTransferEditor } from '../../features/flow/dialogs/useTransferEditor'
// 정기 이체 추가·수정 (spec 019 S-8, S-9, S-24, W-7; 0.1.10 rebuild in the kit's large dialog): money moved every month
// from one of the user's accounts to another — name*, icon (none = the receiving account's), the account it leaves and
// the one it goes to, amount, day (1–31; a month without it uses its last day) and its own weekend and holiday rule,
// first month, stop month (empty = no end), memo. useEditor; the API decides what is valid (S-9) and its message is shown;
// the checks here only say what is missing before a request (as before). `fromId` / `toId` pick an account for a new one.
// A transfer whose money moves from a month before this one says so in the foot before saving (never refused).
// State: features/flow/dialogs/useTransferEditor.ts.
import { t } from '../../i18n'
import { store } from '../../lib/store'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import IconPicker from '../ui/IconPicker.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: AccountTransfer | null; fromId?: string; toId?: string }>()
const emit = defineEmits<{ close: [] }>()

const {
  now,
  ed,
  edit,
  isNew,
  title,
  accountOpts,
  dayOpts,
  day,
  SHIFTS,
  shift,
  amount,
  stop,
  fromYm,
  note,
  iconDef,
  icon,
  pastWarn,
  askDel,
  confirmDelete,
} = useTransferEditor(props, emit)
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('transfers.desc')"
    :width="680"
    @close="ed.close"
  >
    <Note
      v-if="store.accounts.length < 2"
      data-testid="tr-no-accounts"
      >{{ t('transfers.noAccounts') }}</Note
    >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('transfers.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :maxlength="60"
        :placeholder="t('transfers.namePh')"
        data-testid="tr-name"
    /></Field>
    <Field
      class="gap-2!"
      :label="t('kit.icon')"
      as-button
    >
      <IconPicker
        v-model="icon"
        :def="iconDef"
        can-def
        :note="t('fa.xfer.iconNote')"
        @def="edit.icon = null"
      />
    </Field>
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('transfers.from')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="edit.fromAccountId"
          :options="accountOpts"
          :title="t('transfers.from')"
          full
          :labelledby="lid"
          data-testid="tr-from"
        />
      </Field>
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('transfers.to')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="edit.toAccountId"
          :options="accountOpts"
          :title="t('transfers.to')"
          full
          :labelledby="lid"
          data-testid="tr-to"
        />
      </Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('transfers.amount')"
      req
      ><MoneyInput
        :id="id"
        v-model="amount"
        data-testid="tr-amount"
    /></Field>
    <TransferSchedule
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
    <DangerBox
      v-if="!isNew"
      :title="t('fa.xfer.deleteHead')"
      :text="t('fa.xfer.deleteText')"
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
      <!-- the past-month line holds its place (empty when there is nothing to say), so the buttons never move -->
      <span
        class="min-w-0 grow text-13 font-semibold text-ink-3 text-warn-ink!"
        role="status"
        data-testid="past-warn"
        >{{ pastWarn }}</span
      >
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
    :keep-label="t('fa.keep')"
    :busy="ed.busy.value"
    @close="askDel = false"
    @confirm="confirmDelete"
  />
</template>
