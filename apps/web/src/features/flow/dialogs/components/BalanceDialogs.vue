<script setup lang="ts">
import type { Balance } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import Button from '../../../../components/ui/Button.vue'
import DangerBox from '../../../../components/ui/DangerBox.vue'
import DateField from '../../../../components/ui/DateField.vue'
import Dialog from '../../../../components/ui/Dialog.vue'
import Field from '../../../../components/ui/Field.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import Note from '../../../../components/ui/Note.vue'
import TextArea from '../../../../components/ui/TextArea.vue'
// The balance record of an account: its own dialog over the sheet (date, balance, money put in at once, memo; added,
// changed and deleted through the API) and the question before a delete. `open(record?)` is called by AccountSheet.
import { t } from '../../../../i18n'
import { useEditor } from '../../../../lib/useEditor'
import DeleteAskDialog from './DeleteAskDialog.vue'

const props = defineProps<{ accountId: string; todayStr: string }>()

const bal = useEditor(
  'balances',
  (): Balance => ({
    id: '',
    accountId: props.accountId,
    date: props.todayStr,
    amount: null as unknown as number,
    note: '',
  }),
  (b) =>
    !/^\d{4}-\d{2}-\d{2}$/.test(b.date)
      ? t('accounts.balance.needDate')
      : typeof b.amount !== 'number' || !Number.isFinite(b.amount)
        ? t('accounts.balance.needAmount')
        : null,
)
const balItem = bal.item
const balAmount = computed({
  get: () => (typeof balItem.value?.amount === 'number' ? balItem.value.amount : null),
  set: (v: number | null) => {
    balItem.value!.amount = v as number
  },
})
// money put in at once that day (review 1 F-12): empty = none; the yearly contribution counts it
const balDeposit = computed({
  get: () => balItem.value?.deposit ?? null,
  set: (v: number | null) => {
    balItem.value!.deposit = v
  },
})
const balNote = computed({
  get: () => balItem.value?.note ?? '',
  set: (v: string) => {
    balItem.value!.note = v
  },
})
const balDate = computed({
  get: () => balItem.value?.date ?? '',
  set: (v: string) => {
    balItem.value!.date = v
  },
})
const askBalDel = ref(false)
async function confirmBalDelete() {
  askBalDel.value = false
  await bal.remove()
}
defineExpose({ open: bal.open })
</script>

<template>
  <Dialog
    v-if="balItem"
    :key="balItem.id || 'new'"
    :title="balItem.id ? t('accounts.balance.editTitle') : t('accounts.balance.addTitle')"
    :hint="t('accounts.balance.desc')"
    @close="bal.close"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('accounts.balance.date')"
        req
        as-button
        ><DateField
          :id="id"
          v-model="balDate"
          :labelledby="lid"
          :today="props.todayStr"
          data-testid="bl-date"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.balance.amount')"
        req
        ><MoneyInput
          :id="id"
          v-model="balAmount"
          data-testid="bl-amount"
      /></Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('accounts.balance.deposit')"
      opt
      :hint="t('accounts.balance.depositHint')"
      ><MoneyInput
        :id="id"
        v-model="balDeposit"
        data-testid="bl-deposit"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('accounts.balance.note')"
      opt
      ><TextArea
        :id="id"
        v-model="balNote"
        data-testid="bl-note"
    /></Field>
    <DangerBox
      v-if="balItem.id"
      :title="t('fa.bal.deleteHead')"
      :text="t('fa.bal.deleteText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="askBalDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="bal.error.value"
      warn
      role="alert"
      >{{ bal.error.value }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="bal.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="bal.busy.value"
        @click="bal.save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
  <DeleteAskDialog
    v-if="askBalDel && balItem"
    :name="balItem.date"
    :keep-label="t('fa.keep')"
    :busy="bal.busy.value"
    @close="askBalDel = false"
    @confirm="confirmBalDelete"
  />
</template>
