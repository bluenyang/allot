<script setup lang="ts">
import { ymd } from '@allot/core/calc'
import type { Spending, SpendingRound } from '@allot/core/data/types'
// 회차 수정 (spec 011 S-4, S-6; spec 022 R-5: the kit's dialog, the same fields): one round of an installment or split
// spending — billing date, amount, state. A round is part of its spending, so saving it is saving the whole spending (the
// rounds travel in the body). A changed date or amount marks the round `edited` (it is never worked out again, S-4); the
// state alone does not (냄 is the user's own mark). Whatever the server refuses is shown under the form.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { monthLong } from '../../lib/format'
import { roundYmOf } from '../../lib/month'
import { localToday } from '../../lib/now'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DateField from '../ui/DateField.vue'
import Dialog from '../ui/Dialog.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import ResultBox from '../ui/ResultBox.vue'
import Seg from '../ui/Seg.vue'

const props = defineProps<{ spending: Spending; no: number }>()
const emit = defineEmits<{ close: [] }>()

const DATE = /^\d{4}-\d{2}-\d{2}$/
const today = ymd(localToday())
const before = props.spending.rounds.find((r) => r.no === props.no)
const date = ref(before?.date ?? '')
const amount = ref<number | null>(before?.amount ?? null)
const state = ref<'left' | 'paid'>(before?.state === 'paid' ? 'paid' : 'left')
const round = (x: Spending) => x.rounds.find((r) => r.no === props.no) as SpendingRound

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
    if (!DATE.test(date.value)) return t('spending.inst.round.needDate')
    if (typeof amount.value !== 'number' || !Number.isInteger(amount.value) || amount.value < 0)
      return t('spending.inst.round.needAmount')
    const r = round(x)
    r.edited = !!before?.edited || before?.date !== date.value || before?.amount !== amount.value
    r.date = date.value
    r.amount = amount.value
    r.state = state.value
    return null
  },
)
open(props.spending)
watch(edit, (v) => {
  if (!v) emit('close')
})

const label =
  props.no <= props.spending.count
    ? t('spending.inst.roundOfLong', { no: props.no, n: props.spending.count })
    : t('spending.inst.payoffRound')
const title = t('spending.inst.round.title', { name: props.spending.name, label })
const opts = computed(() => [
  { id: 'left' as const, label: t('spending.inst.round.left') },
  { id: 'paid' as const, label: t('spending.inst.round.paid') },
])
// where the round is counted (card and salary off the remainder, the subscription account onto the transfer), in the
// month that counts it: a card bill with the pay before it, any other round by its date (spec 018 S-5)
const where = computed(() => {
  if (!DATE.test(date.value)) return t('spending.inst.round.whereNone')
  const ym = roundYmOf(props.spending, { date: date.value })
  const month = monthLong(Number(ym.slice(5, 7)))
  const year = ym.slice(0, 4)
  if (props.spending.cancelled && state.value === 'left') return t('spending.inst.round.whereNone')
  return t(
    props.spending.payBy === 'subs'
      ? 'spending.inst.round.whereSubs'
      : 'spending.inst.round.whereRem',
    { year, month },
  )
})
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :width="520"
    @close="close"
  >
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="rd-date-l"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('spending.inst.round.date') }}</span
      >
      <DateField
        id="rd-date"
        v-model="date"
        labelledby="rd-date-l"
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
        for="rd-amt"
        >{{ t('spending.inst.round.amount') }}
        <HelpButton :text="t('spending.inst.round.amountTip')"
      /></label>
      <MoneyInput
        id="rd-amt"
        v-model="amount"
        prefix=""
      />
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="rd-st"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('spending.inst.round.state') }} <HelpButton :text="t('spending.inst.round.stateTip')"
      /></span>
      <Seg
        class="flex! w-full!"
        v-model="state"
        :items="opts"
        labelledby="rd-st"
      />
    </div>
    <ResultBox
      :label="t('spending.inst.round.where')"
      :value="where"
    />
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ t('spending.inst.round.hint') }}</span>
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
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
</template>
