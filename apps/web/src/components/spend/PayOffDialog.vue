<script setup lang="ts">
import { payOffEarly, ymd } from '@allot/core/calc'
import type { Spending } from '@allot/core/data/types'
// 중도 완납 (spec 011 S-6; spec 022 R-5: the kit's dialog, the same fields): pick the payoff date (today) and the amount
// (the sum of the rounds left, which can be lowered when the rest of the fee is waived). Every round left is merged into
// one new round (`payOffEarly`); the merged ones stay in the list. Saved as the whole spending.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { localToday } from '../../lib/now'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DateField from '../ui/DateField.vue'
import Dialog from '../ui/Dialog.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{ spending: Spending }>()
const emit = defineEmits<{ close: [] }>()

const DATE = /^\d{4}-\d{2}-\d{2}$/
const today = ymd(localToday())
const left = props.spending.rounds.filter((r) => r.state === 'left')
const sum = left.reduce((a, r) => a + r.amount, 0)
const date = ref(today)
const amount = ref<number | null>(sum)

const {
  item: edit,
  error,
  busy,
  open,
  close,
  save,
} = useEditor(
  'spendings',
  () => props.spending,
  (x) => {
    if (!DATE.test(date.value)) return t('spending.inst.pay2.needDate')
    if (typeof amount.value !== 'number' || !Number.isInteger(amount.value) || amount.value < 0)
      return t('spending.inst.pay2.needAmount')
    x.rounds = payOffEarly(props.spending.rounds, date.value, amount.value) // from the saved rounds, so a retry after a refusal does not merge twice
    return null
  },
)
open(props.spending)
watch(edit, (v) => {
  if (!v) emit('close')
})
const title = t('spending.inst.pay2.title', { name: props.spending.name })
const tip = computed(() =>
  t('spending.inst.pay2.amountTip', { n: left.length, sum: fmtMoney(sum) }),
)
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :width="480"
    @close="close"
  >
    <Note>{{ t('spending.inst.pay2.note', { n: left.length }) }}</Note>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="po-date-l"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('spending.inst.pay2.date') }}</span
      >
      <DateField
        id="po-date"
        v-model="date"
        labelledby="po-date-l"
        :today="today"
      />
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <label
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        for="po-amt"
        >{{ t('spending.inst.pay2.amount') }} <HelpButton :text="tip"
      /></label>
      <MoneyInput
        id="po-amt"
        v-model="amount"
        prefix=""
      />
    </div>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ t('spending.inst.pay2.hint') }}</span>
      <Button
        sm
        kind="ghost"
        @click="close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="save"
        >{{ t('spending.inst.pay2.save') }}</Button
      >
    </template>
  </Dialog>
</template>
