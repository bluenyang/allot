<script setup lang="ts">
import type { IncomeItem } from '@allot/core/data/types'
// 정기 수입 추가·수정 (spec 014 S-2; 0.1.10 rebuild in the kit's large dialog): name, cycle 매달/해마다, for a yearly
// income its month (1–12), the day (1–31), the expected amount, the account it goes to (optional) and a memo
// (optional). useEditor; the API decides what is valid and its message is shown. Delete asks first and says that the
// amounts received for the income go with it (the server deletes them and an undo brings them back).
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: IncomeItem | null
  /** the month a new yearly income starts on (the month shown) */ month: number
}>()
const emit = defineEmits<{ close: [] }>()

const blank = (): IncomeItem => ({
  id: '',
  name: '',
  cycle: 'monthly',
  month: null,
  day: 25,
  amount: null as unknown as number,
  accountId: null,
  note: '',
})
function validate(x: IncomeItem) {
  if (!x.name.trim()) return t('income.needName')
  if (typeof x.amount !== 'number') return t('income.needAmount')
  return null
}
const ed = useEditor('incomes', blank, validate)
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value) edit.value.note ??= ''
watch(edit, (v) => {
  if (!v) emit('close')
})
const isNew = !props.initial
const title = props.initial
  ? t('income.editor.editTitle', { name: props.initial.name })
  : t('income.editor.addTitle')

type Cycle = IncomeItem['cycle']
const CYCLES = computed(() => [
  { id: 'monthly' as Cycle, label: t('income.editor.monthly') },
  { id: 'yearly' as Cycle, label: t('income.editor.yearly') },
])
/** A monthly income has no month; a yearly one keeps the month it had, else the month shown. */
const cycle = computed<Cycle>({
  get: () => edit.value!.cycle,
  set: (c) => {
    const x = edit.value!
    x.cycle = c
    x.month = c === 'yearly' ? (x.month ?? props.initial?.month ?? props.month) : null
  },
})
const amount = computed({
  get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
  set: (v: number | null) => {
    edit.value!.amount = v as number
  },
})
// the drawn select takes string keys: the day and the month as their numbers' text (the stored value is always listed)
const dayOpts = computed(() =>
  Array.from(
    { length: 31 },
    (_, i) => [String(i + 1), t('income.editor.dayOf', { n: i + 1 })] as const,
  ),
)
const monthOpts = computed(() =>
  Array.from(
    { length: 12 },
    (_, i) => [String(i + 1), t('income.editor.monthOf', { n: i + 1 })] as const,
  ),
)
const day = computed({
  get: () => String(edit.value!.day),
  set: (v: string) => {
    edit.value!.day = Number(v)
  },
})
const month = computed({
  get: () => String(edit.value!.month ?? props.month),
  set: (v: string) => {
    edit.value!.month = Number(v)
  },
})
// '' is "none" (null)
const account = computed({
  get: () => edit.value?.accountId ?? '',
  set: (v: string) => {
    edit.value!.accountId = v || null
  },
})
const accountOpts = computed(() => [
  ['', t('income.editor.accountNone')] as const,
  ...store.accounts.map((a) => [a.id, a.name] as const),
])
const note = computed({
  get: () => edit.value!.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})

// ---------- delete ----------
const askDel = ref(false)
const receipts = computed(() =>
  props.initial ? store.incomeReceipts.filter((r) => r.itemId === props.initial!.id).length : 0,
)
async function confirmDelete() {
  askDel.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="isNew ? t('income.editor.addDesc') : undefined"
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('income.editor.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :placeholder="t('income.editor.namePh')"
        data-testid="inc-name"
    /></Field>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        id="inc-cycle-l"
        >{{ t('income.editor.cycle') }} <HelpButton :text="t('income.editor.cycleTip')"
      /></span>
      <Seg
        class="flex! w-full!"
        v-model="cycle"
        :items="CYCLES"
        labelledby="inc-cycle-l"
      />
    </div>
    <!-- the day first: choosing 해마다 adds the month beside it; the pair stays two columns on a phone too (.g2.keep) and
         the day's hint runs under both, so neither the day nor anything under it (the amount, the save button) moves -->
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <div
        class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))]"
      >
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="t('income.editor.day')"
          as-button
        >
          <Dropdown
            :id="id"
            v-model="day"
            :options="dayOpts"
            :title="t('income.editor.day')"
            full
            :labelledby="lid"
            data-testid="inc-day"
          />
        </Field>
        <Field
          class="gap-2!"
          v-if="edit.cycle === 'yearly'"
          v-slot="{ id, lid }"
          :label="t('income.editor.month')"
          as-button
        >
          <Dropdown
            :id="id"
            v-model="month"
            :options="monthOpts"
            :title="t('income.editor.month')"
            full
            :labelledby="lid"
            data-testid="inc-month"
          />
        </Field>
      </div>
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('income.editor.dayHint') }}</span>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('income.editor.amount')"
      req
      ><MoneyInput
        :id="id"
        v-model="amount"
        data-testid="inc-amount"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('income.editor.account')"
      opt
      as-button
    >
      <Dropdown
        :id="id"
        v-model="account"
        :options="accountOpts"
        :title="t('income.editor.account')"
        full
        :labelledby="lid"
        data-testid="inc-account"
      />
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('income.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        :placeholder="t('income.notePh')"
        data-testid="inc-note"
    /></Field>
    <DangerBox
      v-if="!isNew"
      :title="t('income.editor.deleteHead')"
      :text="t('income.editor.deleteText')"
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
    v-if="askDel && edit && props.initial"
    :title="t('income.editor.deleteTitle', { name: props.initial.name })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{
      receipts ? t('income.editor.deleteBody', { n: receipts }) : t('income.editor.deleteBodyNone')
    }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('income.editor.keep') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="ed.busy.value"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
