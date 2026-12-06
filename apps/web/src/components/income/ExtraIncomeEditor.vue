<script setup lang="ts">
import type { IncomeExtra } from '@allot/core/data/types'
// 기타 수입 (spec 014 S-4; 0.1.10 rebuild in the kit's large dialog): money that came in once — the day it came in, a
// name, the amount and a memo (optional). It counts in the month of its day. useEditor; the API decides what is valid.
// Delete asks first.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DateField from '../ui/DateField.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: IncomeExtra | null
  /** the day a new one starts on */ date: string
  today: string
}>()
const emit = defineEmits<{ close: [] }>()

const blank = (): IncomeExtra => ({
  id: '',
  date: props.date,
  name: '',
  amount: null as unknown as number,
  note: '',
})
function validate(x: IncomeExtra) {
  if (!x.date) return t('income.extra.needDate')
  if (!x.name.trim()) return t('income.needName')
  if (typeof x.amount !== 'number') return t('income.needAmount')
  return null
}
const ed = useEditor('incomeExtras', blank, validate)
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value) edit.value.note ??= ''
watch(edit, (v) => {
  if (!v) emit('close')
})
const title = props.initial ? t('income.extra.editTitle') : t('income.extra.addTitle')
const amount = computed({
  get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
  set: (v: number | null) => {
    edit.value!.amount = v as number
  },
})
const note = computed({
  get: () => edit.value!.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})
const asking = ref(false)
async function remove() {
  asking.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('income.extra.desc')"
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('income.extra.date')"
      req
      as-button
      ><DateField
        :id="id"
        v-model="edit.date"
        :labelledby="lid"
        :today="today"
        data-testid="ex-date"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('income.extra.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :placeholder="t('income.extra.namePh')"
        data-testid="ex-name"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('income.extra.amount')"
      req
      ><MoneyInput
        :id="id"
        v-model="amount"
        data-testid="ex-amount"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('income.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        :placeholder="t('income.notePh')"
        data-testid="ex-note"
    /></Field>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <Button
        v-if="edit.id"
        sm
        kind="bad"
        icon="trash"
        @click="asking = true"
        >{{ t('common.delete') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{ t('income.foot') }}</span>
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
  <Dialog
    v-if="asking && edit"
    :title="
      props.initial?.name.trim()
        ? t('common.deleteAsk', { name: props.initial.name.trim() })
        : t('common.deleteAskPlain')
    "
    :width="480"
    @close="asking = false"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="asking = false"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="ed.busy.value"
        @click="remove"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
